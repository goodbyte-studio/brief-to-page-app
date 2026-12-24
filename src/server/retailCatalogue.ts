/** Small, documented public catalogue adapters. These are discovery leads,
 * not verified products, prices, rankings, availability or affiliate links. */
export interface RetailCatalogueLead {title:string;url:string;market:'in';subject:'headphones';marketAssumption:boolean}
export function retailCatalogueLeads(topic:string,region:string='all'):RetailCatalogueLead[]{
 const subject=/\b(?:headphones?|headsets?)\b/i.test(topic)&&!/\b(?:stands?|cases?|pads?|cushions?|cables?|adapters?|repairs?)\b/i.test(topic);
 const india=/\bIndia\b|₹|\bINR\b|\brs\.?\s*\d/i.test(topic)||region==='in';
 const other=/\b(?:USA|US|UK|Europe|Canada|Australia|USD|GBP|EUR|CAD|AUD)\b|[$£€]/i.test(topic)||region==='us';
 const bareBudget=/\b(?:under|below|up to|within|budget(?: of)?)\s*(?:₹|rs\.?\s*)?\d[\d,]*\b/i.test(topic);
 if(!subject||other||!india&&!bareBudget)return [];
 const assumption=!india;
 const base={market:'in' as const,subject:'headphones' as const,marketAssumption:assumption};
 const leads:RetailCatalogueLead[]=[
  {...base,title:'Reliance Digital India headphones collection',url:'https://www.reliancedigital.in/collection/headphones'},
 ];
 if(/\b(?:under|below|up to|within|budget(?: of)?)\s*(?:₹|rs\.?\s*)?5,?000\b/i.test(topic)){
  leads.unshift({...base,title:'Croma India headphones under 5000 catalogue',url:'https://www.croma.com/clp/headphones-under-5000'});
  leads.push({...base,title:'Reliance Digital India headphones and speakers 3001 to 5000 catalogue',url:'https://www.reliancedigital.in/collection/headphones-and-speakers-between-3001-and-5000'});
 }
 return leads;
}
function titleText(raw:string){return raw.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim().slice(0,180)}
export function extractRetailProductLinks(html:string,pageUrl:string,topic:string):Array<{title:string;url:string}>{
 let base:URL;try{base=new URL(pageUrl)}catch{return []}
 if(!['www.croma.com','www.reliancedigital.in'].includes(base.hostname)||base.protocol!=='https:')return [];
 const result=new Map<string,{title:string;url:string}>();
 for(const m of html.slice(0,450000).matchAll(/<a\b([^>]{1,1600})>([\s\S]{0,2000}?)<\/a>/gi)){
  const attrs=new Map([...m[1].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(a=>[a[1].toLowerCase(),a[2]??a[3]]));
  const href=attrs.get('href');if(!href)continue;
  let u:URL;try{u=new URL(href,base)}catch{continue;}
  if(u.origin!==base.origin||u.username||u.password||u.protocol!=='https:'||u.search||u.hash)continue;
  const pathOk=isRetailProductUrl(u.href);
  if(!pathOk||u.pathname.length>500)continue;
  const title=titleText(attrs.get('aria-label')||attrs.get('title')||m[2])||titleText(u.pathname.replace(/\//g,' ').replace(/-/g,' '));
  if(!/\b(?:headphones?|headsets?)\b/i.test(title)||/\b(?:cases?|covers?|stands?|replacements?|earpads?|adapters?|cables?|repairs?)\b/i.test(title))continue;
  if(!result.has(u.href))result.set(u.href,{title,url:u.href});
  if(result.size>=4)break;
 }
 return [...result.values()];
}

export function isRetailProductUrl(value:string):boolean {
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&(u.hostname==='www.croma.com'?/\/p\/\d+\/?$/.test(u.pathname):u.hostname==='www.reliancedigital.in'&&(/^\/product\/[a-z0-9][a-z0-9/-]+$/i.test(u.pathname)||/\/p\/\d+\/?$/.test(u.pathname)));}catch{return false;}
}
