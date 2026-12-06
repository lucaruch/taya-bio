import { renderToString } from 'react-dom/server';
import { type Content, type Language, type Site, validateContent } from '../site-config/index.ts';
import { SiteShell, type SiteLayout } from './site.tsx';
import { metadata } from './head.ts';
export function renderer(site:Site,content:Content,layout?:SiteLayout) {
  validateContent(site,content);
  return (html:string,language:Language,managed=false)=>html
    .replace(/<html lang="[^"]+">/,'<html lang="'+language+'">')
    .replace('<!-- taya-head -->',()=>metadata(site,content[language],language,managed))
    .replace('<!-- taya-root -->',()=>renderToString(<SiteShell site={site} content={content} language={language} layout={layout}/>));
}
