import { useEffect, useMemo, useState } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { chooseLanguage } from '../i18n/index.ts';
import { validateContent, type Content, type Language, type Site } from '../site-config/index.ts';
import { bookingClient } from '../taya-sdk/client.ts';
import { BookingArea } from '../booking/index.tsx';
import { SiteShell, type SiteLayout } from './site.tsx';
import { syncHead } from './head.ts';

const fixtureHost = () => ['127.0.0.1','localhost','[::1]'].includes(location.hostname);
const managementPath = () => location.pathname.endsWith('/reservation/');
function App({site,content,initial,layout}: {site:Site;content:Content;initial:Language;layout?:SiteLayout}) {
  const [language,setLanguage] = useState(initial);
  const [ready,setReady] = useState(false);
  const fixture = import.meta.env.DEV && site.demo && fixtureHost();
  const api = useMemo(()=>bookingClient(site,fixture),[site,fixture]);
  const key='taya-language-'+site.id;
  useEffect(()=>{
    function visit() {
      let preferred=null;
      try{preferred=localStorage.getItem(key);}catch{}
      const chosen=chooseLanguage(location.pathname,preferred,navigator.languages,site.locale);
      setLanguage(chosen);
      setReady(true);
    }
    visit();
    window.addEventListener('popstate',visit);
    return ()=>window.removeEventListener('popstate',visit);
  },[site,key]);
  useEffect(()=>{
    if(!ready)return;
    syncHead(site,content[language],language,managementPath());
  },[language,ready,site,content]);
  useEffect(()=>{
    if(ready && managementPath())document.getElementById('manage')?.scrollIntoView({block:'start',behavior:'instant'});
  },[ready]);
  function change(value:Language) {
    try{localStorage.setItem(key,value);}catch{}
    history.pushState(null,'','/'+value+(managementPath()?'/reservation/':'/')+location.hash);
    setLanguage(value);
  }
  return <SiteShell site={site} content={content} language={language} layout={layout} bookingReady={site.features.booking && Boolean(api) && ready}
    booking={site.features.booking && ready ? <BookingArea site={site} copy={content[language]} language={language} fixture={fixture} api={api}/> : undefined} onLanguage={change}/>;
}
export function mount(site:Site,content:Content,layout?:SiteLayout) {
  validateContent(site,content);
  const element=document.getElementById('root')!;
  const initial=chooseLanguage(location.pathname,null,[],site.locale);
  const app=<App site={site} content={content} initial={initial} layout={layout}/>;
  if(element.querySelector('main'))hydrateRoot(element,app);
  else createRoot(element).render(app);
}
