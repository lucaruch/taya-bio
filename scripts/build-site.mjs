import { build, createServer } from 'vite';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';

const slug=process.argv[2];
if(!slug || !/^taya-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))throw new Error('Pass a site folder name (taya-bio, taya-pro, etc.)');
const root=resolve('sites',slug);
const configFile=resolve(root,'vite.config.ts');
const config=JSON.parse(await readFile(resolve(root,'site.json'),'utf8'));
await build({configFile});
const output=resolve(root,'dist');
const shell=await readFile(resolve(output,'index.html'),'utf8');
const server=await createServer({configFile,cacheDir:resolve(root,'node_modules/.vite-ssr'),server:{middlewareMode:true,watch:null}});
async function write(rel,body) {
  const path=resolve(output,rel);
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,body);
}
try {
  const {render}=await server.ssrLoadModule('/render.tsx');
  await write('index.html',render(shell,config.locale));
  for(const lang of ['pt','fr','en']){
    await write(lang+'/index.html',render(shell,lang));
    if(config.features.booking)await write(lang+'/reservation/index.html',render(shell,lang,true));
  }
  await write('robots.txt',config.demo?'User-agent: *\nDisallow: /\n':'User-agent: *\nDisallow: /*/reservation/\nSitemap: '+new URL('/sitemap.xml',config.domain).href+'\n');
  if(!config.demo){
    const domain=new URL(config.domain).origin;
    await write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['pt','fr','en'].map(lang=>'<url><loc>'+domain+'/'+lang+'/</loc></url>').join('')+'</urlset>');
  }
  const rules=await readFile(resolve('sites/shared/hostinger.htaccess'),'utf8');
  await write('.htaccess',(config.demo?'AuthType Basic\nAuthName "Taya preview"\nAuthUserFile /REPLACE/WITH/ABSOLUTE/PATH/.htpasswd\nRequire valid-user\n':'')+rules.replace('CORE_ORIGIN', config.apiBase ? new URL(config.apiBase).origin : '').replace('INDEX_HEADER',config.demo?'Header always set X-Robots-Tag "noindex, nofollow"':''));
  await mkdir(resolve(output,'licenses'),{recursive:true});
  for(const name of ['dm-sans','instrument-serif'])await copyFile(resolve('sites/shared',name+'-OFL.txt'),resolve(output,'licenses',name+'.txt'));
} finally {await server.close();}
