import pt from './locales/pt.json' with { type: 'json' };
import fr from './locales/fr.json' with { type: 'json' };
import en from './locales/en.json' with { type: 'json' };
import type { Language } from '../site-config/index.ts';

export const dictionary: Record<Language, typeof pt> = { pt, fr, en };
export type Labels = typeof pt;
export const languages = ['pt','fr','en'] as const;
export const locale = { pt: 'pt-BR', fr: 'fr-FR', en: 'en-GB' };
export function languageOf(value: string | null | undefined): Language | undefined {
  const base = value?.toLowerCase().split('-')[0];
  return languages.find(language => language === base);
}
export function chooseLanguage(path: string, preference: string | null, browser: readonly string[], fallback: Language) {
  return languages.find(language => path.split('/')[1] === language)
    ?? languageOf(preference) ?? browser.map(languageOf).find(Boolean) ?? fallback;
}
export function money(value: number, currency: string, language: Language) {
  return new Intl.NumberFormat(locale[language], { style: 'currency', currency,
    minimumFractionDigits: Number.isInteger(value) ? 0 : undefined }).format(value);
}
export function formatDate(date: string, language: Language, timezone: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale[language], { ...options, timeZone: timezone }).format(new Date(date));
}
export function localDay(value: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value;
  return [part('year'),part('month'),part('day')].join('-');
}
