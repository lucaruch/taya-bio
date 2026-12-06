import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { localDay } from '../../packages/i18n/index.ts';
import type { Site } from '../../packages/site-config/index.ts';
import { availabilityQuery, createBooking, rescheduleBooking, type BookingInput, type Receipt, type Reservation, type Slot } from '../../packages/taya-sdk/contract.ts';

const minute = 60000;
const cutoff = 24*60*minute;
const digest = (text:string) => createHash('sha256').update(text).digest();
const safeEqual = (left:string,right:string) => timingSafeEqual(digest(left),digest(right));
const compare = (a:Slot,b:Slot) => a.startsAt < b.endsAt && a.endsAt > b.startsAt;
const terminal = '/api/public/v1/sites/';
const isLocal = (host: string | undefined) => !!host && /^(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host);

function zoned(day:string,hour:number,zone:string) {
  const guess = Date.parse(day+'T00:00:00Z') + hour*60*minute;
  const offset = new Intl.DateTimeFormat('en',{timeZone:zone,timeZoneName:'longOffset'}).formatToParts(new Date(guess)).find(part=>part.type==='timeZoneName')?.value || 'GMT';
  const parts = /^GMT([+-])(\d{2}):(\d{2})$/.exec(offset);
  const shift = parts ? (Number(parts[2])*60 + Number(parts[3])) * (parts[1]==='+' ? 1 : -1) : 0;
  return guess - shift*minute;
}
function interval(start:number,end:number):Slot {
  return {startsAt:new Date(start).toISOString(),endsAt:new Date(end).toISOString()};
}
export function fixture(site:Site,clock:()=>number=Date.now) {
  const reservations = new Map<string,{receipt:Receipt; input:BookingInput}>();
  const requests = new Map<string,string>();
  const limits = new Map<string,{since:number;count:number}>();
  function availability(serviceId:string,professionalId:string,month:string,exclude?:string) {
    const serviceIndex=site.services.findIndex(item=>item.id===serviceId);
    const professional=site.professionals.find(item=>item.id===professionalId && item.serviceIndexes.includes(serviceIndex));
    const service=site.services[serviceIndex];
    if(!professional || !service)return [];
    const today = localDay(new Date(clock()),professional.timezone);
    const horizon = new Date(clock()+124*cutoff).toISOString().slice(0,10);
    const booked=[...reservations.values()].map(value=>value.receipt.reservation)
      .filter(item=>item.state==='confirmed' && item.professionalId===professionalId && item.reference!==exclude);
    const result:Slot[]=[];
    for(let day = new Date(month+'-01T12:00:00Z');day.toISOString().slice(0,7)===month;day.setUTCDate(day.getUTCDate()+1)) {
      const iso=day.toISOString().slice(0,10);
      const weekday=day.getUTCDay();
      const hours=site.schedule.find(item=>item.day===weekday);
      if(iso<today || iso>horizon || !hours || iso.slice(-5)==='01-01' || iso.slice(-5)==='12-25')continue;
      const zone=professional.timezone;
      const breaks=hours.breaks.map(item=>interval(zoned(iso,item.from,zone),zoned(iso,item.to,zone)));
      const staffBlock=weekday===4 ? interval(zoned(iso,16,zone),zoned(iso,17,zone)) : undefined;
      const calendarBlock=weekday===3 ? interval(zoned(iso,11,zone),zoned(iso,12,zone)) : undefined;
      const blocks=[...breaks,...booked,...(staffBlock?[staffBlock]:[]),...(calendarBlock?[calendarBlock]:[])];
      const closing=zoned(iso,hours.closes,zone);
      for(let start=zoned(iso,hours.opens,zone);start+service.minutes*minute<=closing;start+=30*minute){
        if(start<clock()+cutoff)continue;
        const candidate=interval(start,start+service.minutes*minute);
        if(!blocks.some(block=>compare(block,candidate)))result.push(candidate);
      }
    }
    return result;
  }
  function findSlot(serviceId:string,professionalId:string,start:string,exclude?:string) {
    const zone=site.professionals.find(value=>value.id===professionalId)?.timezone || site.timezone;
    return availability(serviceId,professionalId,localDay(new Date(start),zone).slice(0,7),exclude).find(item=>item.startsAt===start);
  }
  function reply(res:ServerResponse,status:number,body:unknown) {
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(JSON.stringify(body));
  }
  async function body(req:IncomingMessage) {
    if(!req.headers['content-type']?.startsWith('application/json'))return undefined;
    let size=0;
    const chunks:Buffer[]=[];
    for await(const part of req) {
      size+=part.length;
      if(size>8192)return undefined;
      chunks.push(part);
    }
    try{return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;}catch{return undefined;}
  }
  async function handler(req:IncomingMessage,res:ServerResponse,next:()=>void) {
    if(!req.url?.startsWith(terminal))return next();
    if(!site.demo || !site.features.booking || !isLocal(req.headers.host)
      || !['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress || ''))return reply(res,404,{});
    const url=new URL(req.url,'http://'+req.headers.host);
    const origin=req.headers.origin;
    if(origin && origin!==url.origin)return reply(res,403,{});
    const prefix=terminal+site.id;
    if(!url.pathname.startsWith(prefix+'/'))return reply(res,404,{});
    const path=url.pathname.slice(prefix.length);
    const limitKey=(req.socket.remoteAddress || '')+(path==='/availability' ? ':read' : ':other');
    const existing=limits.get(limitKey);
    const rate=existing && clock()-existing.since<minute ? existing : {since:clock(),count:0};
    limits.set(limitKey,rate);
    if(++rate.count>(path==='/availability'?100:45))return reply(res,429,{});
    if(path==='/availability' && req.method==='GET') {
      const parsed=availabilityQuery.safeParse(Object.fromEntries(url.searchParams));
      if(!parsed.success)return reply(res,400,{});
      return reply(res,200,availability(parsed.data.serviceId,parsed.data.professionalId,parsed.data.month));
    }
    if(path==='/bookings' && req.method==='POST') {
      const parsed=createBooking.safeParse(await body(req));
      if(!parsed.success || (!site.emailEnabled && parsed.data.details.email))return reply(res,400,{});
      const input=parsed.data;
      const prior=requests.get(input.requestId);
      if(prior) {
        const record=reservations.get(prior)!;
        return safeEqual(JSON.stringify(record.input),JSON.stringify(input)) ? reply(res,200,record.receipt) : reply(res,409,{});
      }
      if(reservations.size>=2000)return reply(res,503,{});
      const at=findSlot(input.serviceId,input.professionalId,input.startsAt);
      if(!at)return reply(res,409,{});
      const reference=randomBytes(8).toString('hex').toUpperCase();
      const reservation:Reservation={...at,reference,professionalId:input.professionalId,serviceId:input.serviceId,state:'confirmed',simulated:true};
      const receipt={reservation,token:randomBytes(32).toString('base64url')};
      reservations.set(reference,{receipt,input});
      requests.set(input.requestId,reference);
      return reply(res,201,receipt);
    }
    const match=/^\/bookings\/([A-F0-9]{16})(?:\/(cancel|reschedule))?$/.exec(path);
    const record=match ? reservations.get(match[1]!) : undefined;
    const token=req.headers.authorization?.slice(7) || '';
    if(!record || !req.headers.authorization?.startsWith('Bearer ') || !safeEqual(token,record.receipt.token))return reply(res,404,{});
    const current=record.receipt.reservation;
    if(!match?.[2] && req.method==='GET')return reply(res,200,current);
    if(!match?.[2] || req.method!=='POST')return reply(res,405,{});
    if(match[2]==='cancel' && current.state==='cancelled')return reply(res,200,current);
    if(current.state!=='confirmed' || Date.parse(current.startsAt)-clock()<cutoff)return reply(res,422,{});
    if(match[2]==='cancel')current.state='cancelled';
    else {
      const parsed=rescheduleBooking.safeParse(await body(req));
      if(!parsed.success)return reply(res,400,{});
      if(current.state!=='confirmed' || Date.parse(current.startsAt)-clock()<cutoff)return reply(res,422,{});
      const at=findSlot(current.serviceId,current.professionalId,parsed.data.startsAt,current.reference);
      if(!at)return reply(res,409,{});
      Object.assign(current,at);
    }
    return reply(res,200,current);
  }
  return (req:IncomingMessage,res:ServerResponse,next:()=>void)=>{
    void handler(req,res,next).catch(()=>{if(!res.headersSent)reply(res,500,{});else res.end();});
  };
}
