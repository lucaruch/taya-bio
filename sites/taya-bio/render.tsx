import { renderer } from '../../packages/ui/render.tsx';
import { config, content } from './site.ts';
import { layout } from './layout.tsx';
export const render = renderer(config, content, layout);
