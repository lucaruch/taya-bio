import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Check } from 'lucide-react';
import { dictionary, formatDate, localDay, money, type Labels } from '../i18n/index.ts';
import { serviceMedia, type Copy, type Language, type Site } from '../site-config/index.ts';
import { ApiError, type Client } from '../taya-sdk/client.ts';
import { detailsSchema, type BookingInput, type Receipt, type Reservation, type Slot } from '../taya-sdk/contract.ts';
import { appointmentCalendar, monthAt, monthGrid } from './calendar.ts';
import { ContactLink, Modal } from '../ui/site.tsx';

type Context = { site: Site; copy: Copy; language: Language; api: Client | null; fixture: boolean };
type ActiveContext = Context & { api: Client };
const codes = ['+32','+33','+351','+44','+34','+39','+49','+31','+55'];
const fullDate: Intl.DateTimeFormatOptions = {dateStyle:'full'};
const timeOnly: Intl.DateTimeFormatOptions = {hour:'2-digit',minute:'2-digit'};
type Step = 'procedure'|'professional'|'date'|'time'|'details'|'review'|'confirmation';
const steps: Step[] = ['procedure','professional','date','time','details','review','confirmation'];

function message(error: unknown, t: Labels) {
  if (!(error instanceof ApiError)) return t.error;
  return ({400:t.invalid,401:t.forbidden,403:t.forbidden,404:t.forbidden,409:t.conflict,422:t.cancellation,429:t.limited,503:t.siteUnavailable})[error.status] || t.error;
}
function Alert({value}: {value: string}) {
  return value ? <p className="booking-error" role="alert">{value}</p> : null;
}
function practitioner(site: Site, professionalId: string) {
  return site.professionals.find(person=>person.id===professionalId);
}
function useSlots(context: ActiveContext, serviceId: string, professionalId: string, month: string) {
  const {api} = context;
  const [state,setState] = useState<{key:string; slots:Slot[]; error?:unknown}>();
  const key = [serviceId,professionalId,month].join('/');
  const [attempt,retry] = useState(0);
  useEffect(()=>{
    if (!serviceId || !professionalId) return;
    const controller = new AbortController();
    void api.availability(serviceId,professionalId,month,controller.signal)
      .then(slots=>{if(!controller.signal.aborted)setState({key,slots});})
      .catch(error=>{if(!controller.signal.aborted)setState({key,slots:[],error});});
    return ()=>controller.abort();
  },[api,serviceId,professionalId,month,key,attempt]);
  return {current: state?.key===key ? state : undefined, refresh:()=>{setState(undefined);retry(value=>value+1);}};
}
function Availability({context,serviceId,professionalId,stage,selected,onDay,onTime,refreshKey=0}: {
  context: ActiveContext; serviceId: string; professionalId: string; stage: 'date'|'time'|'both'; selected: string;
  onDay:(day:string)=>void; onTime:(slot:Slot)=>void; refreshKey?:number;
}) {
  const {site,language} = context;
  const t = dictionary[language];
  const zone = practitioner(site,professionalId)?.timezone || site.timezone;
  const today = localDay(new Date(),zone);
  const first = today.slice(0,7);
  const [month,setMonth] = useState(first);
  const visibleMonth = selected && stage==='time' ? selected.slice(0,7) : month;
  const {current,refresh} = useSlots(context,serviceId,professionalId,visibleMonth);
  const days = new Set(current?.slots.map(item=>localDay(new Date(item.startsAt),zone)));
  const options = current?.slots.filter(item=>localDay(new Date(item.startsAt),zone)===selected) || [];
  const formatDay = (day:string, opts:Intl.DateTimeFormatOptions) => formatDate(day + 'T12:00:00Z',language,'UTC',opts);
  useEffect(()=>{if(refreshKey && stage!=='time')refresh();},[refreshKey]);
  return <div className="availability">
    {stage!=='time' && <>
      <div className="month-head"><button type="button" className="icon-link" disabled={month<=first} aria-label={t.previous} onClick={()=>{setMonth(monthAt(month,-1));if(stage==='both')onDay('');}}><ArrowLeft size={17}/></button>
        <strong aria-live="polite">{formatDay(month+'-01',{month:'long',year:'numeric'})}</strong>
        <button type="button" className="icon-link" disabled={month>=monthAt(first,3)} aria-label={t.next} onClick={()=>{setMonth(monthAt(month,1));if(stage==='both')onDay('');}}><ArrowRight size={17}/></button></div>
      <div className="days">
        {Array.from({length:7},(_,index)=><span className="weekday" key={index}>{formatDay('2024-01-0'+(index+1),{weekday:'short'})}</span>)}
        {monthGrid(month).map((day,index)=>day
          ? <button className="day" type="button" key={day} disabled={day<today || !days.has(day)} aria-pressed={day===selected} aria-label={formatDay(day,fullDate)} onClick={()=>onDay(day)}>{Number(day.slice(-2))}</button>
          : <span key={'blank'+index}/>)}
      </div>
    </>}
    {!current && <p role="status">{t.loading}</p>}
    {current?.error != null && <><Alert value={message(current.error,t)}/><button type="button" className="secondary" onClick={refresh}>{t.lookup}</button></>}
    {current && !current.error && !(stage==='time' ? options.length : days.size) && <p role="status">{t.empty}</p>}
    {stage!=='date' && selected && options.length>0 && <div className="times" aria-label={t.time}>
      {options.map(item=><button type="button" key={item.startsAt} className="secondary" onClick={()=>onTime(item)}>{formatDate(item.startsAt,language,zone,timeOnly)}</button>)}
    </div>}
  </div>;
}
function Details({context,initial,onSubmit}: {context: Context; initial?:BookingInput['details']; onSubmit:(details:BookingInput['details'])=>void}) {
  const {site,language,copy} = context;
  const t = dictionary[language];
  const [error,setError] = useState(false);
  const [policy,setPolicy] = useState(false);
  const initialCode = initial ? [...new Set([site.phoneCode,...codes])].sort((a,b)=>b.length-a.length).find(code=>initial.phone.startsWith(code)) || site.phoneCode : site.phoneCode;
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const raw = String(data.get('phone')).replace(/[\s().-]/g,'');
    const international = raw.startsWith('+') ? raw : String(data.get('code')) + raw.replace(/^0/,'');
    const parsed = detailsSchema.safeParse({ name:data.get('name'),phone:international,
      email:site.emailEnabled ? data.get('email') : undefined,notes:data.get('notes'),consent:data.get('consent')==='on' });
    setError(!parsed.success);
    if(parsed.success) onSubmit(parsed.data);
  }
  return <form className="booking-form" onSubmit={submit}>
    <label>{t.name}<input name="name" autoComplete="name" required minLength={2} maxLength={100} defaultValue={initial?.name}/></label>
    <div className="phone-fields">
      <label>{t.code}<select name="code" autoComplete="tel-country-code" defaultValue={initialCode}>{[...new Set([site.phoneCode,...codes])].map(code=><option key={code}>{code}</option>)}</select></label>
      <label>{t.phone}<input type="tel" name="phone" autoComplete="tel-national" maxLength={24} required defaultValue={initial?.phone.slice(initialCode.length)}/></label>
    </div>
    {site.emailEnabled && <label>{t.email} ({t.optional})<input type="email" name="email" maxLength={160} autoComplete="email" defaultValue={initial?.email}/></label>}
    <label>{t.notes} ({t.optional})<textarea name="notes" rows={2} maxLength={300} defaultValue={initial?.notes}/></label>
    <label className="consent"><input type="checkbox" name="consent" required defaultChecked={initial?.consent}/><span>{t.consent}</span></label>
    <button className="text-button" type="button" onClick={()=>setPolicy(true)}>{t.privacy}</button>
    {policy && <Modal t={t} title={t.privacy} onClose={()=>setPolicy(false)}><div className="policy"><h2>{t.privacy}</h2><p>{copy.privacyPolicy}</p></div></Modal>}
    <Alert value={error ? t.invalid : ''}/>
    <button className="button" type="submit">{t.continue}<ArrowRight size={16}/></button>
  </form>;
}
function Summary({context,serviceId,professionalId,startsAt}: {context: Context; serviceId:string;professionalId:string;startsAt:string}) {
  const {site,copy,language} = context;
  const t = dictionary[language];
  const index = site.services.findIndex(item=>item.id===serviceId);
  const service = site.services[index];
  const person = practitioner(site,professionalId);
  if (!service || !person) return <Alert value={t.unavailable}/>;
  const rows = [[t.procedure,copy.services[index]?.name],[t.professional,person.name],
    [t.date,formatDate(startsAt,language,person.timezone,fullDate)],[t.time,formatDate(startsAt,language,person.timezone,timeOnly)+' · '+person.timezone],
    [t.duration,service.minutes+' '+t.minutes],[t.price,money(service.price,site.currency,language)]];
  return <dl className="booking-summary">{rows.map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>;
}
function CalendarLink({context,reservation}: {context:Context; reservation:Reservation}) {
  const {site,copy,language} = context;
  const index = site.services.findIndex(item=>item.id===reservation.serviceId);
  const text = appointmentCalendar({label:copy.services[index]?.name || copy.brand,brand:copy.brand,start:reservation.startsAt,end:reservation.endsAt,reference:reservation.reference});
  function download() {
    const url = URL.createObjectURL(new Blob([text],{type:'text/calendar;charset=utf-8'}));
    const anchor = document.createElement('a'); anchor.href=url;anchor.download='taya-'+reservation.reference+'.ics';anchor.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  return <button type="button" className="secondary" onClick={download}>{dictionary[language].calendar}</button>;
}
export function BookingArea(context: Context) {
  const {site,copy,language,api,fixture} = context;
  const t = dictionary[language];
  const [credentials,setCredentials] = useState<Receipt>();
  const ready = api ? {...context,api} : null;
  return <section className="section booking-section" id="booking" aria-labelledby="booking-title">
    <div className="booking-aside"><CalendarDays size={27} aria-hidden="true"/><h2 id="booking-title">{t.online}</h2><p>{copy.cancelPolicy}</p></div>
    <div className="booking-workspace">
      {fixture && <p className="fixture">{t.fixture}</p>}
      {ready ? <><Wizard context={ready} onReceipt={setCredentials}/><Manage context={ready} credentials={credentials}/></>
      : <div id="manage"><p>{t.siteUnavailable} {t.contactOnly}</p><ContactLink view={{site,copy,t,language,bookingReady:false}}/></div>}
    </div>
  </section>;
}
function Wizard({context,onReceipt}: {context:ActiveContext;onReceipt:(receipt:Receipt)=>void}) {
  const {site,copy,language,api} = context;
  const t = dictionary[language];
  const [step,setStep] = useState<Step>('procedure');
  const focus = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const [index,setIndex] = useState(0);
  const service = site.services[index]!;
  const professionals = site.professionals.filter(person=>person.serviceIndexes.includes(index));
  const [person,setPerson] = useState('');
  const [day,setDay] = useState('');
  const [chosen,setChosen] = useState<Slot>();
  const [details,setDetails] = useState<BookingInput['details']>();
  const [receipt,setReceipt] = useState<Receipt>();
  const [problem,setProblem] = useState<unknown>();
  const [pending,setPending] = useState(false);
  const request = useRef('');
  const currentSteps = steps.filter(value=>value!=='professional' || professionals.length>1);
  function move(next:Step) { moved.current=true;setStep(next); }
  function choose(serviceIndex:number) {
    const candidates = site.professionals.filter(value=>value.serviceIndexes.includes(serviceIndex));
    if(!candidates.length)return;
    setIndex(serviceIndex);setDay('');setChosen(undefined);setProblem(undefined);
    setPerson(candidates.length===1 ? candidates[0]!.id : '');
    move(candidates.length===1 ? 'date' : 'professional');
  }
  useEffect(()=>{
    const listener = (event:Event)=>{
      const value:unknown = (event as CustomEvent).detail;
      if(!pending && typeof value==='number' && site.services[value])choose(value);
    };
    window.addEventListener('taya:service',listener);
    return ()=>window.removeEventListener('taya:service',listener);
  },[pending,site]);
  useEffect(()=>{if(moved.current)focus.current?.focus({preventScroll:true});},[step]);
  async function confirm() {
    if(pending || !chosen || !details)return;
    setProblem(undefined);setPending(true);
    try {
      const result = await api.book({serviceId:service.id,professionalId:person,startsAt:chosen.startsAt,details,language,requestId:request.current});
      setReceipt(result);onReceipt(result);setDetails(undefined);move('confirmation');
    } catch(error) {
      setProblem(error);
      if(error instanceof ApiError && error.status===409){setChosen(undefined);setDay('');move('date');}
    } finally {setPending(false);}
  }
  const previous = currentSteps[currentSteps.indexOf(step)-1];
  return <div className="wizard">
    <p className="step-label">{currentSteps.indexOf(step)+1} / {currentSteps.length}</p>
    <h3 ref={focus} tabIndex={-1}>{t[step]}</h3>
    <Alert value={problem ? message(problem,t) : ''}/>
    {step==='procedure' && <div className="booking-options">{site.services.map((item,i)=><button className="booking-option" type="button" key={item.id} onClick={()=>choose(i)}>
      <img src={serviceMedia(item.image)} alt="" loading="lazy" width="75" height="64"/>
      <span><strong>{copy.services[i]?.name}</strong><small>{copy.services[i]?.description}</small><small>{money(item.price,site.currency,language)} · {item.minutes} {t.minutes}</small></span><ArrowRight size={17} aria-hidden="true"/>
    </button>)}</div>}
    {step==='professional' && <div className="booking-options">{professionals.map(item=><button className="booking-option practitioner-option" type="button" key={item.id} onClick={()=>{setPerson(item.id);setDay('');move('date');}}>{item.name}<ArrowRight size={17} aria-hidden="true"/></button>)}</div>}
    {(step==='date'||step==='time') && <Availability context={context} serviceId={service.id} professionalId={person} stage={step} selected={day}
      onDay={value=>{setDay(value);setProblem(undefined);move('time');}} onTime={value=>{setChosen(value);move('details');}}/>}
    {step==='details' && <Details context={context} initial={details} onSubmit={data=>{setDetails(data);request.current=crypto.randomUUID();move('review');}}/>}
    {step==='review' && chosen && <><Summary context={context} serviceId={service.id} professionalId={person} startsAt={chosen.startsAt}/><p className="policy-small">{copy.cancelPolicy}</p><button type="button" className="button" disabled={pending} onClick={()=>void confirm()}>{pending?t.loading:t.confirm}</button></>}
    {step==='confirmation' && receipt && <div className="receipt">
      <Check size={24} aria-hidden="true"/>{receipt.reservation.simulated && <p className="fixture">{t.simulated}</p>}
      <p>{t.reference} <strong>{receipt.reservation.reference}</strong></p><p>{t.copy} <code>{receipt.token}</code></p><p className="policy-small">{t.manageHint}</p>
      <Summary context={context} {...receipt.reservation}/><p className="policy-small">{copy.cancelPolicy}</p>
      <div className="receipt-actions">{!receipt.reservation.simulated && <CalendarLink context={context} reservation={receipt.reservation}/>}<a href="#manage" className="secondary">{t.manage}</a><button type="button" className="text-button" onClick={()=>{setReceipt(undefined);move('procedure');}}>{t.done}</button></div>
    </div>}
    {previous && step!=='confirmation' && <button type="button" disabled={pending} className="text-button back-step" onClick={()=>{setProblem(undefined);move(previous);}}><ArrowLeft size={15}/>{t.back}</button>}
  </div>;
}
function Manage({context,credentials}: {context:ActiveContext; credentials?:Receipt}) {
  const {language,api,copy} = context;
  const t = dictionary[language];
  const [reservation,setReservation] = useState<Reservation>();
  const [reference,setReference] = useState('');
  const [token,setToken] = useState('');
  const [pending,setPending] = useState(false);
  const [error,setError] = useState<unknown>();
  const [action,setAction] = useState<'cancel'|'reschedule'>();
  const [day,setDay] = useState('');
  const [candidate,setCandidate] = useState<Slot>();
  const [notice,setNotice] = useState<'updated'|'cancelled'>();
  const [refreshKey,setRefreshKey] = useState(0);
  useEffect(()=>{if(credentials){setReference(credentials.reservation.reference);setToken(credentials.token);setReservation(credentials.reservation);setNotice(undefined);setAction(undefined);setError(undefined);}},[credentials]);
  async function submit(mode?: 'cancel'|'reschedule') {
    if(pending)return;
    setPending(true);setError(undefined);setNotice(undefined);
    if(!mode){setReservation(undefined);setAction(undefined);}
    try {
      const result=await api.manage(reference.trim().toUpperCase(),token.trim(),mode,mode==='reschedule'?candidate?.startsAt:undefined);
      setReservation(result);setAction(undefined);setCandidate(undefined);setDay('');
      setNotice(mode==='cancel'?'cancelled':mode==='reschedule'?'updated':undefined);
    } catch(problem){setError(problem);if(mode==='reschedule' && problem instanceof ApiError && problem.status===409){setCandidate(undefined);setRefreshKey(value=>value+1);}}
    finally{setPending(false);}
  }
  return <section className="manage" id="manage" aria-labelledby="manage-title">
    <h3 id="manage-title">{t.manage}</h3>
    <form className="booking-form" onSubmit={event=>{event.preventDefault();void submit();}}>
      <label>{t.reference}<input required value={reference} autoComplete="off" maxLength={16} onChange={e=>{setReference(e.target.value);setReservation(undefined);setAction(undefined);setNotice(undefined);}}/></label>
      <label>{t.copy}<input required type="password" value={token} autoComplete="off" maxLength={60} onChange={e=>{setToken(e.target.value);setReservation(undefined);setAction(undefined);setNotice(undefined);}}/></label>
      <button type="submit" className="secondary" disabled={pending}>{pending?t.loading:t.lookup}</button>
    </form>
    <Alert value={error?message(error,t):''}/>
    {notice && <p role="status">{t[notice]}</p>}
    {reservation && <div className="manage-result"><Summary context={context} {...reservation}/>
      {reservation.state==='cancelled' && !notice && <p role="status">{t.cancelled}</p>}
      {reservation.state==='confirmed' && <>
        <p className="policy-small">{copy.cancelPolicy}</p>
        <div className="receipt-actions">
          <button type="button" className="secondary" disabled={pending} onClick={()=>{setDay('');setCandidate(undefined);setAction('reschedule');}}>{t.reschedule}</button>
          <button type="button" className="secondary" disabled={pending} onClick={()=>setAction('cancel')}>{t.cancel}</button>
          {!reservation.simulated && <CalendarLink context={context} reservation={reservation}/>}
        </div>
        {action==='cancel' && <div className="manage-action"><button type="button" className="button" disabled={pending} onClick={()=>void submit('cancel')}>{t.confirmCancel}</button><button type="button" className="text-button" onClick={()=>setAction(undefined)}>{t.back}</button></div>}
        {action==='reschedule' && <div className="manage-action"><h4>{t.newTime}</h4>
          <Availability context={context} serviceId={reservation.serviceId} professionalId={reservation.professionalId} stage="both" selected={day} refreshKey={refreshKey}
            onDay={value=>{setDay(value);setCandidate(undefined);}} onTime={setCandidate}/>
          {candidate && <><Summary context={context} serviceId={reservation.serviceId} professionalId={reservation.professionalId} startsAt={candidate.startsAt}/><button type="button" className="button" disabled={pending} onClick={()=>void submit('reschedule')}>{t.reschedule}</button></>}
        </div>}
      </>}
    </div>}
  </section>;
}
