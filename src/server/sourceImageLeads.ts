import {lookup} from 'node:dns/promises';
import {request} from 'node:https';
import {validatePublicHttpUrl} from './urlSafety';

export interface SourceImageLead {
 title:string; sourceUrl:string; imageUrl:string; rights:'unknown'; reason:string; alt?:string;
}
type Source={title:string;uri:string};
type Page={url:string;html:string};
type Reader=(url:string,signal:AbortSignal)=>Promise<Page|undefined>;
const MAX=450_000;
const bad=/(?:^|[\/_. -])(?:logo|icon|favicon|sprite|placeholder|default|tracking|tracker|pixel|avatar|badge|banner|advertisement|advert|spacer)(?:[\/_. -]|$)/i;
const stop=new Set('the a an and for to of in on at is are with this that from best new upcoming upcomin what about sources source confirm confirms outlook review guide india year models model page official website image photo'.split(' '));
function words(v:string){return (v.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(x=>x.length>=2&&!stop.has(x)&&!/^20\d\d$/.test(x)).map(x=>/^(bike|bikes|motorcycle|motorcycles)$/.test(x)?'motorcycle':x.replace(/s$/,''));}
function match(a:string,b:string){const t=new Set(words(a));return [...new Set(words(b))].filter(x=>t.has(x)).length;}
function decode(s:string){return s.replace(/&amp;/gi,'&').replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&#(\d+);/g,(_,n)=>Number(n)>31&&Number(n)<65535?String.fromCharCode(Number(n)):'');}
function publicHttps(raw:string){const u=validatePublicHttpUrl(raw);if(u.protocol!=='https:'||u.port||u.hostname.startsWith('[')||!u.hostname.includes('.')||/\.(lan|test|invalid|example)$/i.test(u.hostname))throw Error('Not public HTTPS');u.hash='';return u;}
function publicIPv4(address:string){const a=address.split('.').map(Number);return a.length===4&&a.every(x=>Number.isInteger(x)&&x>=0&&x<=255)&&a[0]>0&&a[0]<224&&a[0]!==10&&a[0]!==127&&!(a[0]===169&&a[1]===254)&&!(a[0]===172&&a[1]>=16&&a[1]<=31)&&!(a[0]===192&&(a[1]===168||a[1]===0||a[1]===2))&&!(a[0]===100&&a[1]>=64&&a[1]<=127)&&!(a[0]===198&&(a[1]===18||a[1]===19||a[1]===51))&&!(a[0]===203&&a[1]===0&&a[2]===113);}
function attrs(tag:string){const out:Record<string,string>={};for(const m of tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))out[m[1].toLowerCase()]=decode(m[2]??m[3]??m[4]??'');return out;}
function image(raw:string,page:URL){try{const u=publicHttps(new URL(raw,page).href),path=decodeURIComponent(u.pathname);if(bad.test(path)||/\.(svg|ico|gif|html?|json|js|css)$/i.test(path)||!/(?:\.(?:jpe?g|png|webp|avif)(?:$|\/)|\/images?\/|\/media\/|\/assets\/)/i.test(path)||/[?&](?:utm_|tracking|pixel|redirect|url=)/i.test(u.search))return;return u.href;}catch{return;}}
/** Extract public metadata only; never infer rights or visual identity. */
export function extractSourceImageLeads(source:Source, topic:string, page:Page):SourceImageLead[]{
 let s:URL,p:URL;try{s=publicHttps(source.uri);p=publicHttps(page.url);}catch{return [];}
 if(s.hostname!==p.hostname||!source.title?.trim()||!topic?.trim())return [];
 const html=page.html.slice(0,MAX).replace(/<!--[\s\S]*?-->/g,'');
 const meta=new Map<string,string>();for(const m of html.matchAll(/<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)){const a=attrs(m[0]),key=(a.property||a.name||'').toLowerCase();if(key&&a.content&&!meta.has(key))meta.set(key,a.content.trim());}
 const title=meta.get('og:title')||meta.get('twitter:title')||decode(html.match(/<title\b[^>]*>([^<]{1,300})<\/title>/i)?.[1]||'');
 if(!title||!match(source.title,title)||!match(topic,source.title+' '+title+' '+p.pathname)||/^(?:access denied|just a moment|captcha|not found|robot check)/i.test(title))return [];
 const candidates:{raw:string;alt?:string}[]=[];
 for(const prefix of ['og:image','twitter:image']){const raw=meta.get(prefix+':secure_url')||meta.get(prefix)||meta.get(prefix+':src');if(raw)candidates.push({raw,alt:meta.get(prefix+':alt')});}
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(attrs(' '+m[1]).type?.toLowerCase()!=='application/ld+json'||m[2].length>80_000)continue;
  try{const data=JSON.parse(m[2]);const entries=(Array.isArray(data)?data:Array.isArray(data?.['@graph'])?data['@graph']:[data]).slice(0,20);
   for(const entry of entries){if(!entry||!['Article','NewsArticle','BlogPosting','Product'].some(type=>(Array.isArray(entry['@type'])?entry['@type']:[entry['@type']]).includes(type)))continue;
    const name=String(entry.headline||entry.name||'');if(!words(name).length||match(name,title)<Math.min(2,words(name).length))continue;
    if(entry.url&&typeof entry.url==='string'){try{if(new URL(entry.url,p).href!==p.href)continue;}catch{continue;}}
    for(const item of (Array.isArray(entry.image)?entry.image:[entry.image]).slice(0,3)){if(typeof item==='string')candidates.push({raw:item});else if(item&&typeof item==='object')candidates.push({raw:String(item.contentUrl||item.url||''),alt:typeof item.caption==='string'?item.caption:typeof item.name==='string'?item.name:undefined});}
   }
  }catch{/* Invalid metadata. */}
 }
 const seen=new Set<string>(),out:SourceImageLead[]=[];
 for(const c of candidates){if(!c.raw||(c.alt&&(bad.test(c.alt)||!match(c.alt,source.title+' '+title+' '+topic))))continue;const imageUrl=image(c.raw,p);if(!imageUrl||seen.has(imageUrl))continue;
  seen.add(imageUrl);out.push({title:title.trim().slice(0,240),sourceUrl:s.href,imageUrl,rights:'unknown',reason:'Image declared by this source page; subject/context and permission require review. Not confirmation of a future model or permission to reuse.',...(c.alt?{alt:c.alt.trim().slice(0,240)}:{})});if(out.length>=2)break;
 }
 return out;
}
/** Validate and pin a public IPv4 HTTPS connection, every hop; no asset requests. */
async function readPage(raw:string,signal:AbortSignal):Promise<Page|undefined>{
 const start=publicHttps(raw);let current=start;
 for(let hop=0;hop<=2;hop++){
  if(signal.aborted)return;const u=current;
  const addresses=await Promise.race([lookup(u.hostname,{all:true,family:4}),new Promise<never>((_,reject)=>{if(signal.aborted)reject(Error('Aborted'));else signal.addEventListener('abort',()=>reject(Error('Aborted')),{once:true});})]);
  if(!addresses.length||addresses.some(a=>!publicIPv4(a.address)))return;const address=addresses[0].address;
  const response=await new Promise<{location?:string;html?:string}|undefined>((resolve,reject)=>{
   const req=request(u,{method:'GET',signal,family:4,lookup:(_host,_options,callback)=>callback(null,address,4),headers:{Accept:'text/html,application/xhtml+xml','User-Agent':'BriefToPage/1.0 (source metadata)'}},res=>{
    const status=res.statusCode||0;if([301,302,303,307,308].includes(status)){const location=res.headers.location;res.destroy();resolve({location});return;}
    if(status!==200||!/^\s*(?:text\/html|application\/xhtml\+xml)(?:;|$)/i.test(String(res.headers['content-type']||''))||Number(res.headers['content-length']||0)>MAX){res.destroy();resolve(undefined);return;}
    let size=0;const buffers:Buffer[]=[];res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>MAX){res.destroy();resolve(undefined);return;}buffers.push(chunk);});res.on('end',()=>resolve({html:Buffer.concat(buffers).toString('utf8')}));res.on('error',reject);res.on('aborted',()=>resolve(undefined));
   });req.on('error',reject);req.end();
  });
  if(!response)return;if(response.html!==undefined)return {url:u.href,html:response.html};if(!response.location||hop===2)return;current=publicHttps(new URL(response.location,u).href);if(current.hostname!==start.hostname)return;
 }
}
/** Call with identities of successfully read, relevant sources only. */
export async function discoverSourceImageLeads(sources:Source[],topic:string,signal?:AbortSignal,reader:Reader=readPage):Promise<SourceImageLead[]>{
 const deadline=AbortSignal.timeout(9000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
 const inputs:Source[]=[],seen=new Set<string>();for(const s of sources.slice(0,20)){try{const uri=publicHttps(s.uri).href;if(!s.title||seen.has(uri))continue;seen.add(uri);inputs.push({title:s.title.slice(0,240),uri});if(inputs.length===3)break;}catch{/* Unsafe source. */}}
 const out:SourceImageLead[][]=[];let cursor=0;const worker=async()=>{while(cursor<inputs.length&&!combined.aborted){const i=cursor++;try{const p=await reader(inputs[i].uri,combined);if(p&&!combined.aborted)out[i]=extractSourceImageLeads(inputs[i],topic,p);}catch{/* Blocked or unavailable. */}}};
 await Promise.all([worker(),worker()]);const unique=new Set<string>();return out.flat().filter(x=>!unique.has(x.imageUrl)&&Boolean(unique.add(x.imageUrl))).slice(0,6);
}
