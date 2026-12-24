import { parseHTML } from 'linkedom';
import type { MediaCredit } from '../types';
import {isNamedVisualIllustration} from '../utils/visualSubjects';

export interface ReusableImage { title:string; url:string; thumbnail:string; credit:MediaCredit; description?:string; relevance?:string; width?:number; height?:number; illustrative?:boolean; illustrationContext?:string }
const plain=(x:unknown):string=>typeof x==='string'?(parseHTML('<html><body>'+x.slice(0,12000)+'</body></html>').document.body.textContent||'').replace(/\s+/g,' ').trim().slice(0,500):'';
function allowedUrl(value:unknown, hosts:string[]):string {
  try { const u=new URL(String(value)); return u.protocol==='https:'&&hosts.includes(u.hostname)&&!u.username&&!u.password&&!u.port?u.href:''; } catch{return ''}
}
function verifiedLicense(name:string, rawUrl:unknown):string|null {
  // Commons often reports its canonical Creative Commons URL with http. Only upgrade these fixed official hosts.
  const raw=typeof rawUrl==='string'?rawUrl.trim():'';
  const upgraded=raw.replace(/^http:\/\/(?=(?:www\.)?creativecommons\.org\/)/i,'https://');
  const url=allowedUrl(upgraded,['creativecommons.org','www.creativecommons.org','commons.wikimedia.org']);
  if(raw&&!url)return null;
  // Rights metadata must agree with the exact declared commercial-reuse license.
  // Public-domain status still needs human review (country, underlying rights, depicted people).
  if(/^public domain$/i.test(name))return !url||/^https:\/\/(?:www\.)?creativecommons\.org\/publicdomain\/(?:mark|zero)\/1\.0(?:\/deed\.[a-z-]+)?\/?$/i.test(url)||url.startsWith('https://commons.wikimedia.org/')?url:null;
  if(/^CC0(?: 1\.0)?$/i.test(name))return /^https:\/\/(?:www\.)?creativecommons\.org\/publicdomain\/zero\/1\.0(?:\/deed\.[a-z-]+)?\/?$/i.test(url)?url:null;
  const by=name.match(/^CC BY(?: (2\.0|2\.5|3\.0|4\.0))?$/i);
  if(!by||!url)return null;
  const path=new URL(url).pathname;
  const matched=path.match(/^\/licenses\/by\/(2\.0|2\.5|3\.0|4\.0)(?:\/(?:[a-z-]{2,10}\/?)?(?:deed\.[a-z-]+)?)?$/i);
  return /^https:\/\/(?:www\.)?creativecommons\.org\//i.test(url)&&matched&&(!by[1]||by[1]===matched[1])?url:null;
}
const UNSUITABLE=/\b(?:placeholder|no image|default image|stock placeholder|watermark|logo|wordmark|icon|flag|coat of arms|template|collage|montage)\b/i;
export function parseCommonsImages(data:any):ReusableImage[] {
  const pages=Object.values(data?.query?.pages || {});
  const seen=new Set<string>();
  return pages.flatMap((page:any)=>{
    const info=page?.imageinfo?.[0], meta=info?.extmetadata;
    if(!info || !['image/jpeg','image/png','image/webp'].includes(info.mime)) return [];
    // Reject thumbnails masquerading as photos when size information is available.
    if((Number.isFinite(info.width)&&info.width<280)||(Number.isFinite(info.height)&&info.height<180))return [];
    const license=plain(meta?.LicenseShortName?.value);
    const licenseUrl=verifiedLicense(license,meta?.LicenseUrl?.value);
    if(licenseUrl===null)return [];
    const url=allowedUrl(info.url,['upload.wikimedia.org']), thumbnail=allowedUrl(info.thumburl,['upload.wikimedia.org','thumb.wikimedia.org'])||url;
    const sourceUrl=allowedUrl(info.descriptionurl,['commons.wikimedia.org']);
    const author=plain(meta?.Artist?.value);
    if(!url||!thumbnail||!sourceUrl||(/^CC BY/i.test(license)&&!author)||seen.has(url))return [];
    const title=plain(String(page.title||'').replace(/^File:/,'').replace(/\.(?:jpe?g|png|webp)$/i,'')).replace(/[_]+/g,' ');
    if(!title)return [];
    const description=plain(meta?.ImageDescription?.value);
    seen.add(url);
    return [{title,url,thumbnail,description,width:Number.isFinite(info.width)?info.width:undefined,height:Number.isFinite(info.height)?info.height:undefined,credit:{author:author||'See file source',license,licenseUrl,sourceUrl}}];
  }).slice(0,32);
}

const STOP=new Set('a an and as at be best by can could did do does for from good guide had has have how i if in is it its latest may most new of on one or our per review reviewed should so than that the their this to top ultimate up us use very vs want was we what when where which who why will with would you your year years article blog everything tips things need know image images photo photos picture pictures editorial visual visuals section overview introduction conclusion summary buyer buying choosing comparison compare pros cons product products benefits features explained explanation complete details options'.split(' '));
const GENERIC=new Set('battery life performance design quality price cost value setup install installation materials material history care maintenance cleaning durability safety feature uses troubleshooting accessories conclusion verdict recommendation warranty size weight portability comfort speed efficiency'.split(' '));
function terms(text:string):string[] {
  return [...new Set((text.toLowerCase().replace(/\b(?:top|best)\s+\d+\b/g,'').normalize('NFKD').replace(/\p{Diacritic}/gu,'').match(/[\p{L}\p{N}]+/gu)||[])
    .filter(t=>t.length>=2&&!STOP.has(t)&&!/^20\d{2}$/.test(t))
    .map(t=>t.length>4&&/ies$/.test(t)?t.slice(0,-3)+'y':t.length>4&&/[^s]s$/.test(t)?t.slice(0,-1):t))];
}
function salient(text:string){return terms(text).filter(x=>!GENERIC.has(x));}
export function buildCommonsQuery(topic:string,context=''):string{
  const query=terms(topic).slice(0,8);
  const specific=salient(topic);
  if(!specific.length && salient(context).length) return [...new Set([...salient(context).slice(0,4),...query.slice(0,2)])].join(' ').slice(0,120);
  return query.slice(0,6).join(' ').slice(0,120);
}
export function rankCommonsImages(images:ReusableImage[],topic:string,context=''):ReusableImage[]{
  const query=terms(topic), specific=salient(topic), contextTerms=salient(context);
  const required=specific.length?specific:contextTerms.slice(0,5);
  if(!required.length)return [];
  const ranked=images.flatMap(img=>{
    if(UNSUITABLE.test(img.title)&&!UNSUITABLE.test(topic))return [];
    if(/\b(?:diagram|chart|schematic|illustration|drawing|map)\b/i.test(img.title)&&!/\b(?:diagram|chart|schematic|illustration|drawing|map|anatomy|process|how)\b/i.test(topic))return [];
    const title=new Set(terms(img.title));
    const desc=new Set(terms(img.description||''));
    const matches=required.filter(t=>title.has(t)||desc.has(t));
    const titleHits=required.filter(t=>title.has(t));
    // A specific model identifier cannot be substituted by a different model.
    const modelTerms=required.filter(t=>/\d/.test(t)&&(/[a-z]/i.test(t)||/^\d{2,}$/.test(t)));
    if(modelTerms.some(t=>!title.has(t)&&!desc.has(t)))return [];
    if(!titleHits.length||matches.length<Math.min(required.length,required.length>=3?2:required.length))return [];
    if(!specific.length&&query.length&&!query.some(t=>title.has(t)||desc.has(t)))return [];
    const contextHits=contextTerms.filter(t=>title.has(t)||desc.has(t)).length;
    const score=titleHits.length*5+matches.length*2+Math.min(contextHits,3);
    return [{image:{...img,relevance:'Matches: '+matches.slice(0,5).join(', ')},score}];
  });
  return ranked.sort((a,b)=>b.score-a.score).slice(0,8).map(x=>x.image);
}

// Product slots use a stricter identity match than editorial visual suggestions.
// Preserve single-digit models and variants, e.g. Pi 4 vs Pi 5, and HERO vs X.
// Do not infer a depicted SKU from a family-level image.
const PRODUCT_FILLER=new Set('wired wireless gaming mouse computer board coffee maker coffeemaker keyboard headphones headphone speaker laptop monitor camera smartphone phone product photo picture image review buy color colour edition version system kit'.split(' '));
function productIdentity(text:string):string[]{
 const normalized=text.toLowerCase().normalize('NFKD').replace(/\p{Diacritic}/gu,'').replace(/\b([frg])\s*(\d{3,4})\s*gs\b/g,'$1 $2 gs').replace(/(\d+)\s+(gb|tb|mah|oz|ml)\b/g,'$1$2');
 return [...new Set((normalized.match(/[\p{L}\p{N}]+/gu)||[]).filter(t=>!STOP.has(t)&&!PRODUCT_FILLER.has(t)))];
}
export function rankProductCommonsImages(images:ReusableImage[],productName:string):ReusableImage[]{
 const needed=productIdentity(productName);
 if(needed.length<2)return [];
 return images.flatMap(img=>{
   if(UNSUITABLE.test(img.title)||/\b(?:diagram|chart|drawing|illustration|schematic|comparison|versus|vs)\b/i.test(img.title))return [];
   const component=/\b(?:gpio|memory chip|heatsink|heat sink|cooler|adapter|connector|cable|accessories|accessory|packaging|teardown)\b/i;
   if(component.test(img.title)&&!component.test(productName))return [];
   const title=new Set(productIdentity(img.title)), description=new Set(productIdentity(img.description||''));
   // Every meaningful model token must be present, and the filename must
   // identify most of the family; description alone is insufficient.
   const titleHits=needed.filter(t=>title.has(t)).length;
   if(titleHits<Math.min(2,needed.length)||needed.some(t=>!title.has(t)&&!description.has(t))||needed.slice(1).some(t=>!title.has(t)))return [];
   return [{image:{...img,relevance:'Possible product match: '+needed.join(' ')+' — verify the file depicts this exact model.'},score:titleHits*3+needed.length}];
 }).sort((a,b)=>b.score-a.score).slice(0,8).map(x=>x.image);
}
/** Existing-world illustrations: match concrete visual categories, not a future device. */
const CATEGORY_SYNONYMS:Record<string,RegExp[]>={
 'adventure motorcycle':[/\b(?:adventure|adv|dual[- ]sport|dual[- ]purpose|travel[- ]enduro|touring|all[- ]terrain)\b/i,/\b(?:motorcycle|motorbike|motorcycling|motorrad|motocicleta|motociclette)\b/i],
 'electric motorcycle':[/\b(?:electric|battery[- ]powered)\b/i,/\b(?:motorcycle|motorbike|motorrad)\b/i],
 'electric bicycle':[/\b(?:electric|e[- ]bike|pedelec)\b/i,/\b(?:bicycle|cycling|e[- ]bike|pedelec)\b/i],
 'touring bicycle':[/\b(?:touring|mountain|gravel|trekking)\b/i,/\b(?:bicycle|cycling|cycle)\b/i],
 'electric car':[/\b(?:electric|battery[- ]electric)\b/i,/\b(?:car|automobile|vehicle|suv)\b/i],
 'foldable smartphone':[/\b(?:foldable|folding|folded)\b/i,/\b(?:smartphone|phone|handset)\b/i],
 'mirrorless camera':[/\bmirrorless\b/i,/\bcamera\b/i],
 'gaming laptop':[/\bgaming\b/i,/\b(?:laptop|notebook)\b/i],
 'wireless headphones':[/\b(?:wireless|bluetooth|noise[- ]cancell)\w*/i,/\bheadphones?\b/i],
 'espresso machine':[/\bespresso\b/i,/\b(?:machine|maker)\b/i],
 'solar panel':[/\b(?:solar|photovoltaic)\b/i,/\b(?:panel|module)\w*/i],
};
export function rankIllustrativeCommonsImages(images:ReusableImage[],visualSubject:string):ReusableImage[]{
 const original=visualSubject.trim(),subject=original.toLowerCase();
 const groups=CATEGORY_SYNONYMS[subject];
 if(!groups){
   if(!isNamedVisualIllustration(original))return [];
   const year=new Date().getUTCFullYear();
   const misleading=/\b(?:concept(?: art)?|rendering?|mockup|prototype|unreleased|upcoming|rumou?r|teardown)\b/i;
   const permitted=images.filter(img=>!misleading.test(img.title+' '+(img.description||''))&&
       !Array.from(img.title.matchAll(/\b(20\d{2})\b/g)).some(x=>Number(x[1])>year)&&
       (!/\b(?:competition|race|rally)\b/i.test(img.title)||/\brally\b/i.test(original)));
   return rankProductCommonsImages(permitted,original).map(img=>({...img,illustrative:true,illustrationContext:original,relevance:'Illustrative photo of the named '+original+' model family — not proof of an upcoming or future model.'}));
 }
 return images.flatMap(img=>{
   if(UNSUITABLE.test(img.title)||/\b(?:concept art|rendering|mockup|diagram|chart|drawing|schematic|comparison|versus|vs|prototype|rumou?r|unreleased|upcoming|future concept|teardown|memory chip|connector only)\b/i.test(img.title))return [];
   const title=img.title,description=img.description||'',combined=title+' '+description;
   if(!groups.every(group=>group.test(combined))||!groups.some(group=>group.test(title)))return [];
   // Cycling or generic road photographs must never substitute for motorcycles.
   if(subject.includes('motorcycle')&&/\b(?:bicycle|cycling|gravel bike|mountain bike|pedal)\b/i.test(title)&&!/\b(?:motorcycle|motorbike)\b/i.test(title))return [];
   const score=groups.filter(group=>group.test(title)).length*10+groups.filter(group=>group.test(description)).length;
   return [{image:{...img,illustrative:true,illustrationContext:subject,relevance:'Illustrative existing real-world '+subject+' example — not a photograph of an announced or future model.'},score}];
 }).sort((a,b)=>b.score-a.score).slice(0,8).map(x=>x.image);
}
export type CommonsMatchMode='editorial'|'product'|'illustrative';
export async function searchCommonsImages(topic:string,signal?:AbortSignal,context='',mode:CommonsMatchMode='editorial'):Promise<ReusableImage[]> {
  const query=mode==='product'?productIdentity(topic.trim().slice(0,120)).slice(0,8).join(' '):mode==='illustrative'&&Object.hasOwn(CATEGORY_SYNONYMS,topic.trim().toLowerCase())?topic.trim().toLowerCase():mode==='illustrative'&&isNamedVisualIllustration(topic)?productIdentity(topic.trim().slice(0,120)).slice(0,8).join(' '):mode==='illustrative'?'':buildCommonsQuery(topic.trim().slice(0,120),context.trim().slice(0,200));
  if(!query) return [];
  const timeout=AbortSignal.timeout(10000), combined=signal?AbortSignal.any([signal,timeout]):timeout;
  const base={action:'query',format:'json',prop:'imageinfo',iiprop:'url|mime|size|extmetadata',iiurlwidth:'480',iiextmetadatafilter:'LicenseShortName|LicenseUrl|Artist|ImageDescription'};
  const request=async(params:Record<string,string>)=>{
    const endpoint=new URL('https://commons.wikimedia.org/w/api.php');
    for(const [key,value] of Object.entries({...base,...params}))endpoint.searchParams.set(key,value);
    const response=await fetch(endpoint.href,{redirect:'error',signal:combined,headers:{Accept:'application/json','User-Agent':'BriefToPage/1.0 (user-requested image discovery)'}});
    if(!response.ok)throw Error('Commons image search unavailable.');
    return response.json();
  };
  const rank=(data:any)=>{
    const candidates=parseCommonsImages(data);
    return mode==='product'?rankProductCommonsImages(candidates,topic):mode==='illustrative'?rankIllustrativeCommonsImages(candidates,topic):rankCommonsImages(candidates,topic,context);
  };
  const data=await request({generator:'search',gsrsearch:query,gsrnamespace:'6',gsrlimit:'24'});
  const temporary=data?.error?.code==='cirrussearch-too-busy-error'||data?.error?.code==='cirrussearch-backend-error';
  const exact=mode==='product'||(mode==='illustrative'&&isNamedVisualIllustration(topic));
  if(data?.error&&!temporary)throw Error('Commons image search unavailable.');
  const ranked=data?.error?[]:rank(data);
  if(ranked.length||!exact||combined.aborted){if(data?.error)throw Error('Commons image search unavailable.');return ranked;}
  // Filename-prefix catalogue is bounded, exact and independent of Cirrus.
  // Only on a named model, never broaden to generic images when search is busy.
  const fallback=await request({generator:'allimages',gaiprefix:topic.trim().slice(0,120),gailimit:'16'});
  if(fallback?.error)throw Error('Commons image search unavailable.');
  return rank(fallback);
}
