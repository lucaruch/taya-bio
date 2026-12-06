import type { Copy, Language, Site } from '../site-config/index.ts';
import { languages } from '../i18n/index.ts';
const esc = (text:string) => text.replace(/[&<>"']/g,value=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[value]!));
const socialLocales = { pt:'pt_BR', fr:'fr_FR', en:'en_GB' };
export function metadata(site:Site,copy:Copy,language:Language,managed = false) {
  const origin = site.domain ? new URL(site.domain).origin : null;
  const url = origin ? origin + '/' + language + '/' : null;
  const noindex = site.demo || managed || !origin;
  const socialImage = origin ? origin + '/media/hero-1440.webp' : '/media/hero-1440.webp';
  const tags = [
    '<title>'+esc(copy.title)+'</title>',
    '<meta name="description" content="'+esc(copy.description)+'">',
    '<meta name="robots" content="'+(noindex?'noindex, nofollow':'index, follow')+'">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="'+esc(copy.brand)+'">',
    '<meta property="og:title" content="'+esc(copy.title)+'">',
    '<meta property="og:description" content="'+esc(copy.description)+'">',
    '<meta property="og:locale" content="'+socialLocales[language]+'">',
    '<meta property="og:image" content="'+esc(socialImage)+'">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<link rel="icon" href="/media/favicon.svg" type="image/svg+xml">',
    ...languages.filter(lang=>lang!==language).map(lang=>'<meta property="og:locale:alternate" content="'+socialLocales[lang]+'">'),
  ];
  if(url && !managed) {
    tags.push('<link rel="canonical" href="'+esc(url)+'">','<meta property="og:url" content="'+esc(url)+'">');
    for(const lang of languages)tags.push('<link rel="alternate" hreflang="'+lang+'" href="'+esc(origin+'/'+lang+'/')+'">');
    tags.push('<link rel="alternate" hreflang="x-default" href="'+esc(origin+'/'+site.locale+'/')+'">');
    if(!site.demo) {
      const data = {'@context':'https://schema.org','@type':'BeautySalon',name:copy.brand,description:copy.description,url,image:socialImage,telephone:site.whatsapp,
        hasOfferCatalog:{'@type':'OfferCatalog',name:copy.offerings,itemListElement:site.services.map((item,index)=>({'@type':'Offer',price:item.price,priceCurrency:site.currency,itemOffered:{'@type':'Service',name:copy.services[index]?.name}}))}};
      tags.push('<script type="application/ld+json">'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>');
    }
  }
  return tags.join('\n');
}
export function syncHead(site:Site,copy:Copy,language:Language,managed:boolean) {
  document.documentElement.lang=language;
  const template=document.createElement('template');
  template.innerHTML=metadata(site,copy,language,managed);
  document.head.querySelectorAll('title, meta[name="description"],meta[name="robots"],meta[property^="og:"],meta[name="twitter:card"],link[rel="canonical"],link[hreflang],link[rel="icon"],script[type="application/ld+json"]').forEach(node=>node.remove());
  document.head.append(template.content);
}
