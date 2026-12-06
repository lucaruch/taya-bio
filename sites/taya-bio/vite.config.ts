import { fileURLToPath } from 'node:url';
import { siteVite } from '../shared/vite.ts';
import { config } from './site.ts';
export default siteVite(fileURLToPath(new URL('.',import.meta.url)),config,5174);
