import { mount } from '../../packages/ui/mount.tsx';
import { config, content } from './site.ts';
import { layout } from './layout.tsx';
mount(config, content, layout);
