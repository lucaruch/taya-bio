import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { fixture } from '../local/fixture.ts';
import { chooseLanguage } from '../../packages/i18n/index.ts';
import type { Site } from '../../packages/site-config/index.ts';

const workspace=fileURLToPath(new URL('../../',import.meta.url));
export function siteVite(root:string,config:Site,port:number) {
  return defineConfig({
    root,cacheDir: root + '/node_modules/.vite',esbuild:{jsx:'automatic'},optimizeDeps:{noDiscovery:true,include:['react','react-dom/client','react/jsx-runtime','react/jsx-dev-runtime','zod','lucide-react']},server:{host:'127.0.0.1',port,strictPort:true,fs:{allow:[workspace]}},
    preview:{host:'127.0.0.1',port,strictPort:true},
    plugins:[{
      name:'taya-local-site',
      configureServer(server) { if(config.demo && config.features.booking)server.middlewares.use(fixture(config)); },
      transformIndexHtml: {
        order:'post',
        async handler(html,context) {
          if(!context.server)return html;
          const {render}=await context.server.ssrLoadModule('/render.tsx');
          const path=context.originalUrl || context.path;
          return render(html,chooseLanguage(path,null,[],config.locale),path.endsWith('/reservation/'));
        },
      },
    }],
  });
}
