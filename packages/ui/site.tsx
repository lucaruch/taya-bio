import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Home, Layers, CalendarDays, Grid2X2, Eye, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Instagram, MapPin, Menu, MessageCircle, Plus, X } from 'lucide-react';
import { dictionary, languages, money, type Labels } from '../i18n/index.ts';
import { serviceMedia, type Content, type Copy, type Language, type Site } from '../site-config/index.ts';

export type View = { site: Site; copy: Copy; t: Labels; language: Language; bookingReady: boolean };
type Section = NonNullable<Site['composition']>[number] | 'hero';
export type SiteLayout = { afterSection?: (section: Section, view: View) => ReactNode };
type Props = { site: Site; content: Content; language: Language; onLanguage?: (language: Language) => void; booking?: ReactNode; bookingReady?: boolean; layout?: SiteLayout };
const media = (index: number) => '/media/study-' + index + '.webp';

export function whatsapp(site: Site, copy: Copy, service?: string) {
  const message = service ? copy.waService.replace('{service}',service) : copy.waGreeting;
  return 'https://wa.me/' + site.whatsapp.slice(1) + '?text=' + encodeURIComponent(message);
}
export function ContactLink({ view, service, className = 'button', children }: { view: View; service?: string; className?: string; children?: ReactNode }) {
  return <a className={className} href={whatsapp(view.site,view.copy,service)} target="_blank" rel="noopener noreferrer">{children || view.t.whatsapp}<ArrowUpRight size={17} aria-hidden="true"/></a>;
}
function BookingLink({ view, service }: { view: View; service?: number }) {
  if (!view.bookingReady) return <ContactLink view={view} service={service === undefined ? undefined : view.copy.services[service]?.name}/>;
  return <a className="button" href="#booking" onClick={() => window.dispatchEvent(new CustomEvent('taya:service',{detail:service}))}>{view.t.book}<ArrowUpRight size={17} aria-hidden="true"/></a>;
}
export function SiteShell({ site, content, language, onLanguage, booking, bookingReady = false, layout }: Props) {
  const copy = content[language];
  const t = dictionary[language];
  const view = { site, copy, t, language, bookingReady };
  const tokens = Object.fromEntries(Object.entries(site.tokens).map(([name,value]) => ['--' + name,value])) as CSSProperties;
  const maison = site.theme === 'maison';
  const order = site.composition || (maison
    ? ['services','about','booking','gallery','reviews','visit','faq'] as const
    : ['about','services','gallery','booking','reviews','visit','faq'] as const);
  const sections = { about:<About view={view}/>,services:<Services view={view}/>,gallery:<Gallery view={view}/>,booking:<Care view={view}>{booking}</Care>,
    reviews:null,visit:<Visit view={view}/>,faq:<FAQ view={view}/> };
  return <div className={'site theme-' + site.theme} style={tokens}>
    <a className="skip" href="#main">{t.skip}</a>
    <Header view={view} onLanguage={onLanguage}/>
    <main id="main">
      <Hero view={view}/>
      {layout?.afterSection?.('hero',view)}
      {order.map(section=><Fragment key={section}>{sections[section]}{layout?.afterSection?.(section,view)}</Fragment>)}
    </main>
    <Footer view={view}/>
    <Dock view={view}/>
  </div>;
}
function Dock({view}:{view:View}) {
  const {t,site,copy,bookingReady}=view;
  const links=[{id:'main',name:t.home,Icon:Home},{id:'services',name:t.services,Icon:Layers},
    {id:'appointment',name:t.book,Icon:Eye},{id:'gallery',name:t.gallery,Icon:Grid2X2},{id:'care',name:t.care,Icon:CalendarDays}];
  const [active,setActive]=useState('main');
  useEffect(()=>{
    const update=()=>{const current=['main','services','gallery','care'].filter(id=>(document.getElementById(id)?.getBoundingClientRect().top ?? Infinity)<=innerHeight*.4).at(-1);setActive(current || 'main');};
    update();window.addEventListener('scroll',update,{passive:true});return ()=>window.removeEventListener('scroll',update);
  },[]);
  return <nav className="dock" aria-label={t.nav}>{links.filter(link=>link.id!=='gallery'||site.features.gallery).map(({id,name,Icon})=><a key={id} href={id==='appointment'?(bookingReady?'#booking':whatsapp(site,copy)):'#'+id} aria-label={name} aria-current={id===active?'location':undefined}><Icon size={19}/>{id!=='appointment' && <span>{name}</span>}</a>)}</nav>;
}
function Accent({text}:{text:string}){
  const words=text.trim().split(/\s+/);
  return <>{words.slice(0,-1).join(' ')} <em>{words.at(-1)}</em></>;
}
function Care({view,children}:{view:View;children?:ReactNode}){
  const {copy,t,site}=view;
  return <section id="care" className="care"><Study index={site.theme==='maison'?2:0}/><div className="care-intro"><h2><Accent text={t.care}/></h2><p>{copy.preparation}</p><dl><dt>{t.hours}</dt><dd>{copy.hoursText}</dd><dt>{t.address}</dt><dd>{copy.addressText}</dd></dl><details><summary>{t.cancellation}</summary><p>{copy.cancelPolicy}</p></details>{!site.features.booking && <ContactLink view={view}/>}</div>{children}</section>;
}
function Header({view,onLanguage}: {view: View; onLanguage?: Props['onLanguage']}) {
  const {copy,t,language} = view;
  const [open,setOpen] = useState(false);
  const links = <><a href="#services" onClick={()=>setOpen(false)}>{t.services}</a>{view.site.features.gallery && <a href="#gallery" onClick={()=>setOpen(false)}>{t.gallery}</a>}<a href="#about" onClick={()=>setOpen(false)}>{t.about}</a><a href="#visit" onClick={()=>setOpen(false)}>{t.visit}</a></>;
  return <header className="header" onKeyDown={event=>{if(open && event.key==='Escape'){setOpen(false);event.currentTarget.querySelector<HTMLButtonElement>('.menu-toggle')?.focus();}}}>
    <a className="wordmark" href="#main">{copy.brand}</a>
    <nav id="site-navigation" className={'nav' + (open ? ' is-open' : '')} aria-label={t.nav}>{links}</nav>
    <div className="header-actions">
      <div className="languages" role="group" aria-label={t.selectLanguage}>
        {languages.map(lang => <a key={lang} lang={lang} href={'/' + lang + '/'} aria-current={language === lang ? 'true' : undefined}
          onClick={event=>{if(onLanguage && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey){event.preventDefault();onLanguage(lang);}}}>{lang.toUpperCase()}</a>)}
      </div>
      <button className="menu-toggle" type="button" aria-label={open ? t.close : t.nav} aria-expanded={open} aria-controls="site-navigation" onClick={()=>setOpen(!open)}>{open ? <X size={22}/> : <Menu size={22}/>}</button>
      <div className="header-book"><BookingLink view={view}/></div>
    </div>
  </header>;
}
export function Hero({view}: {view: View}) {
  const {site,copy,t} = view;
  const maison = site.theme === 'maison';
  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-visual"><img src="/media/hero-1440.webp" srcSet="/media/hero-720.webp 720w, /media/hero-1440.webp 1440w"
      sizes="(max-width: 480px) 100vw, 480px" width="1440" height={maison ? 720 : 960} fetchPriority="high" alt=""/></div>
    <div className="hero-copy">
      <h1 id="hero-title"><Accent text={copy.headline}/></h1>
      {site.features.gallery && <a className="hero-preview" href="#gallery"><span><Study index={0}/><Study index={1}/><b>+{copy.captions.length-2}</b></span>{t.gallery}</a>}
      <p className="hero-specialty"><MapPin size={15} aria-hidden="true"/>{copy.specialty}</p>
      <p className="intro">{copy.intro}</p>
      <div className="hero-actions"><BookingLink view={view}/>
        <a className="icon-link" href={site.instagram} target="_blank" rel="noopener noreferrer" aria-label={t.instagram}><Instagram size={19} aria-hidden="true"/></a></div>
    </div>

  </section>;
}
function Heading({title,intro,id}: {title: string; intro?: string; id?: string}) {
  return <div className="section-heading"><h2 id={id}><Accent text={title}/></h2>{intro && <p>{intro}</p>}</div>;
}
function Study({index,alt = ''}: {index: number | string; alt?: string}) {
  return <img src={serviceMedia(index)} width="512" height="512" loading="lazy" decoding="async" alt={alt}/>;
}
export function Services({view}: {view: View}) {
  const {site,copy,t,language} = view;
  const [filter,setFilter]=useState('');
  const groups=[...new Set(site.services.map(service=>service.group).filter(Boolean))];
  const index=site.services.findIndex(service=>service.featured);
  const featured=site.services[index];
  return <section className="section services" id="services" aria-labelledby="service-title">
    <Heading title={copy.offerings} intro={copy.menuIntro} id="service-title"/>
    {featured && <article className="feature-treatment"><Study index={featured.image}/><div><small>{featured.minutes} {t.minutes}</small><h3>{copy.services[index].name}</h3><p>{copy.services[index].description}</p><BookingLink view={view} service={index}/></div></article>}
    <p className="service-place">{copy.specialty}</p>
    {groups.length>0 && <div className="service-filters"><button aria-pressed={!filter} onClick={()=>setFilter('')}>{t.all}</button>{groups.map(group=><button key={group} aria-pressed={filter===group} onClick={()=>setFilter(group!)}>{copy.groupNames?.[group!]}</button>)}</div>}
    <div className="service-list">{site.services.map((service,index)=>{
      if(filter && service.group!==filter)return null;
      const entry = copy.services[index]!;
      return <article className="service" key={service.id}>
        <Study index={service.image}/>
        <div className="service-copy"><h3>{entry.name}</h3><p>{entry.description}</p></div>
        <div className="service-meta"><span>{money(service.price,site.currency,language)}</span><span>{service.minutes} {t.minutes}</span></div>
        <div className="service-action"><BookingLink view={view} service={index}/></div>
      </article>;
    })}</div>
  </section>;
}
export function About({view}: {view: View}) {
  const {site,copy} = view;
  const image = site.theme === 'maison' ? 1 : 2;
  return <section className="section about" id="about" aria-labelledby="about-title">
    <figure><Study index={image} alt={copy.captions[image]}/><figcaption>{copy.captions[image]}</figcaption></figure>
    <div><Heading title={copy.aboutTitle} id="about-title"/><p>{copy.story}</p><p>{copy.approach}</p></div><aside className="care-steps"><strong>{view.t.how}</strong><ol>{view.t.steps.map(item=><li key={item}>{item}</li>)}</ol></aside>{site.features.reviews && site.demo && <Testimonials view={view}/>}{site.features.gallery && <a className="button" href="#gallery">{view.t.gallery}<ArrowRight size={18}/></a>}
  </section>;
}
export function Modal({children,title,onClose,t}: {children: ReactNode; title: string; onClose: ()=>void; t: Labels}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const element = dialog.current;
    element?.showModal();
    return ()=>{element?.close();};
  },[]);
  return <dialog ref={dialog} aria-label={title} onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="dialog-body"><button type="button" className="dialog-close icon-link" onClick={onClose} aria-label={t.close}><X size={23}/></button>{children}</div>
  </dialog>;
}
export function Gallery({view}: {view: View}) {
  const {site,copy,t} = view;
  const [category,setCategory] = useState(-1);
  const [active,setActive] = useState<number>();
  if (!site.features.gallery) return null;
  const photos = copy.captions.map((caption,index)=>({caption,index})).filter(photo=>category < 0 || site.galleryCategories[photo.index]===category);
  const position = photos.findIndex(photo=>photo.index===active);
  const move = (delta: number) => setActive(photos[(position + delta + photos.length) % photos.length]?.index);
  return <section className="section gallery" id="gallery" aria-labelledby="gallery-title">
    <Heading title={copy.galleryTitle} intro={copy.galleryIntro} id="gallery-title"/>
    <div className="filters" role="group" aria-label={t.gallery}>{[t.all,...copy.categories].map((label,index)=>
      <button type="button" key={index} aria-pressed={category===index-1} onClick={()=>setCategory(index-1)}>{label}</button>
    )}</div>
    <div className="photo-grid">{photos.map(({caption,index})=><figure key={index}>
      <button type="button" aria-label={t.photo + ' · ' + caption} onClick={()=>setActive(index)}><Study index={index}/><span><Plus size={20} aria-hidden="true"/></span></button><figcaption>{caption}</figcaption>
    </figure>)}</div>
    <div className="catalog-stats"><span><b>{site.services.length}</b>{t.services}</span><span><b>{Math.min(...site.services.map(item=>item.minutes))}–{Math.max(...site.services.map(item=>item.minutes))}</b>{t.minutes}</span></div>
    {active!==undefined && <Modal title={t.gallery} t={t} onClose={()=>setActive(undefined)}>
      <figure className="lightbox" onKeyDown={event=>{if(event.key==='ArrowLeft')move(-1);if(event.key==='ArrowRight')move(1);}}>
        <img src={media(active)} width="512" height="512" alt={copy.captions[active]}/>
        <figcaption aria-live="polite">{copy.captions[active]}</figcaption>
        {photos.length>1 && <div className="lightbox-actions"><button type="button" className="icon-link" aria-label={t.previous} onClick={()=>move(-1)}><ArrowLeft size={18}/></button><button type="button" className="icon-link" aria-label={t.next} onClick={()=>move(1)}><ArrowRight size={18}/></button></div>}
      </figure>
    </Modal>}
  </section>;
}
export function Testimonials({view}: {view: View}) {
  return <section className="testimonial" aria-label={view.t.evaluation}><blockquote><p>“{view.copy.quote}”</p><footer>{view.t.evaluation}</footer></blockquote></section>;
}
export function Visit({view}: {view: View}) {
  const {site,copy,t} = view;
  return <section className="section visit" id="visit" aria-labelledby="visit-title">
    <div><Heading title={copy.visitTitle} intro={copy.visitIntro} id="visit-title"/><BookingLink view={view}/></div>
    <dl><div><dt>{t.address}</dt><dd>{copy.addressText}</dd><dd><a href={site.map} target="_blank" rel="noopener noreferrer">{t.directions} <ArrowUpRight size={14} aria-hidden="true"/></a></dd></div>
      <div><dt>{t.hours}</dt><dd>{copy.hoursText}</dd></div><div><dt>{t.contact}</dt><dd><a href={whatsapp(site,copy)} target="_blank" rel="noopener noreferrer">WhatsApp</a> · <a href={site.instagram} target="_blank" rel="noopener noreferrer">Instagram</a></dd></div></dl>
  </section>;
}
export function FAQ({view}: {view: View}) {
  const {copy,t} = view;
  return <section className="section faq" id="faq" aria-labelledby="faq-title"><Heading title={t.faq} id="faq-title"/>
    <div>{[[copy.questionPrep,copy.preparation],[copy.questionAlt,copy.answerAlt],[t.cancellation,copy.cancelPolicy]].map(([question,answer])=><details key={question}><summary>{question}<Plus size={18} aria-hidden="true"/></summary><p>{answer}</p></details>)}</div>
  </section>;
}
export function Footer({view}: {view: View}) {
  const {site,copy,t} = view;
  const [policy,setPolicy] = useState<'privacy'|'cancellation'>();
  const title = policy==='privacy' ? t.privacy : t.cancellation;
  return <footer className="footer"><div><a className="wordmark" href="#main">{copy.brand}</a><p>{copy.specialty}</p></div>
    <div className="footer-links"><button type="button" onClick={()=>setPolicy('privacy')}>{t.privacy}</button><button type="button" onClick={()=>setPolicy('cancellation')}>{t.cancellation}</button>
      {site.features.booking && <a href="#manage">{t.manage} <ArrowDownRight size={15} aria-hidden="true"/></a>}
      {site.demo && <small>{t.demo}</small>}</div>
    {policy && <Modal title={title} onClose={()=>setPolicy(undefined)} t={t}><div className="policy"><h2>{title}</h2><p>{policy==='privacy' ? copy.privacyPolicy : copy.cancelPolicy}</p></div></Modal>}
  </footer>;
}

