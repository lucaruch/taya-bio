import { parseSite, type Content } from '../../packages/site-config/index.ts';
import raw from './site.json' with { type: 'json' };
import pt from './locales/pt.json' with { type: 'json' };
import fr from './locales/fr.json' with { type: 'json' };
import en from './locales/en.json' with { type: 'json' };
export const config = parseSite(raw);
export const content: Content = { pt, fr, en };
