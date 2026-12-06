import { z } from 'zod';

const https = z.url({ protocol: /^https$/ });
const localized = z.enum(['pt','fr','en']);
const zone = z.string().refine(value => {
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return /^(?:UTC|[A-Za-z_]+\/)/.test(value); }
  catch { return false; }
});
const hour = z.int().min(0).max(24);
const scheduleDay = z.object({day:z.int().min(0).max(6),opens:hour,closes:hour,breaks:z.array(z.object({from:hour,to:hour}).refine(value=>value.from<value.to))}).refine(value=>value.opens<value.closes && value.breaks.every(item=>item.from>=value.opens && item.to<=value.closes));
const sections = ['about','services','booking','gallery','reviews','visit','faq'] as const;
const composition = z.array(z.enum(sections)).refine(value=>value.length===sections.length && new Set(value).size===sections.length);
const schema = z.object({
  id: z.uuid(), clientId: z.uuid(), plan: z.enum(['basic','complete']), version: z.string().regex(/^\d+\.\d+\.\d+$/),
  locale: localized, timezone: zone, currency: z.string().regex(/^[A-Z]{3}$/), demo: z.boolean(),
  domain: https.nullable(), apiBase: https.nullable(),
  features: z.object({ booking: z.boolean(), reviews: z.boolean(), gallery: z.boolean() }),
  theme: z.enum(['livia','maison']), composition: composition.optional(),
  tokens: z.partialRecord(z.enum(['paper','ink','accent','soft','muted','line','sans','serif','space','radius','speed']), z.string().max(100).regex(/^[#A-Za-z0-9 .(),"%_-]+$/)),
  whatsapp: z.string().regex(/^\+[1-9]\d{7,14}$/), instagram: https, map: https, phoneCode: z.string().regex(/^\+[1-9]\d{0,3}$/),
  services: z.array(z.object({ group:z.string().optional(), featured:z.boolean().optional(), id: z.uuid(), price: z.number().nonnegative(), minutes: z.int().min(5).max(480), image: z.union([z.int().min(0).max(2),z.string().regex(/^[a-zA-Z0-9_-]+\.webp$/)]) })).min(1),
  professionals: z.array(z.object({ id: z.uuid(), name: z.string().min(1), timezone: zone, serviceIndexes: z.array(z.int().nonnegative()) })),
  schedule: z.array(scheduleDay).default([]), emailEnabled: z.boolean(), galleryCategories: z.array(z.int().min(0).max(1)).min(3),
}).refine(item => item.plan === 'complete' || !item.features.booking)
  .refine(item => item.demo || item.domain !== null)
  .refine(item => !item.features.booking || item.services.every((_, index) => item.professionals.some(p => p.serviceIndexes.includes(index))));

export const parseSite = (raw: unknown) => schema.parse(raw);
export type Site = z.infer<typeof schema>;
export type Language = z.infer<typeof localized>;
export type Copy = {
  brand: string; specialty: string; headline: string; intro: string; aboutTitle: string; story: string; approach: string;
  offerings: string; menuIntro: string; galleryTitle: string; galleryIntro: string; visitTitle: string; visitIntro: string;
  hoursText: string; addressText: string; title: string; description: string; waGreeting: string; waService: string;
  preparation: string; cancelPolicy: string; privacyPolicy: string; quote: string; questionPrep: string; questionAlt: string;
  groupNames?:Record<string,string>; answerAlt: string; services: { name: string; description: string }[]; captions: string[]; categories: string[];
};
export type Content = Record<Language, Copy>;
const contentShape = z.object({
  brand: z.string().trim().min(1), specialty: z.string().trim().min(1), headline: z.string().trim().min(1), intro: z.string().trim().min(1), aboutTitle: z.string().trim().min(1), story: z.string().trim().min(1), approach: z.string().trim().min(1), offerings: z.string().trim().min(1), menuIntro: z.string().trim().min(1), galleryTitle: z.string().trim().min(1), galleryIntro: z.string().trim().min(1), visitTitle: z.string().trim().min(1), visitIntro: z.string().trim().min(1), hoursText: z.string().trim().min(1), addressText: z.string().trim().min(1), title: z.string().trim().min(1), description: z.string().trim().min(1), waGreeting: z.string().trim().min(1), waService: z.string().trim().min(1), preparation: z.string().trim().min(1), cancelPolicy: z.string().trim().min(1), privacyPolicy: z.string().trim().min(1), quote: z.string().trim().min(1), questionPrep: z.string().trim().min(1), questionAlt: z.string().trim().min(1), answerAlt: z.string().trim().min(1),
  services: z.array(z.object({name:z.string().trim().min(1),description:z.string().trim().min(1)})),
  captions: z.array(z.string().trim().min(1)), categories: z.array(z.string().trim().min(1)),
});
export function serviceMedia(image:number|string) {return '/media/' + (typeof image === 'number' ? 'study-' + image + '.webp' : image);}
export function validateContent(site: Site, content: Content) {
  for (const language of ['pt','fr','en'] as const) {
    const copy = contentShape.parse(content[language]);
    if (copy.services.length !== site.services.length || copy.captions.length !== site.galleryCategories.length || copy.categories.length !== 2) {
      throw new Error('Invalid translated content');
    }
  }
  return content;
}

