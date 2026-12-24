/** Public RSS/Atom ingestion — source leads only, no AI calls, copying of full articles or publication. */
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { createHash } from 'node:crypto';
import { parseHTML } from 'linkedom';
import { validatePublicHttpUrl } from './urlSafety';

export interface RssLead {
 id:string; topic:string; title:string; url:string; feedUrl:string; feedTitle:string; publishedAt?:string; summary?:string;
 rights:'unknown'; verification:'unverified'; status:'research-lead';
}
export interface RssFeed {format:'rss'|'atom';feedUrl:string;feedTitle:string;items:RssLead[];rightsNotice?:string}
const FEED_BYTES=600_000, ROBOTS_BYTES=64_000, MAX_ITEMS=40, MAX_XML_NODES=8000, MAX_DEPTH=32, MAX_REDIRECTS=2;
const USER_AGENT='BriefToPage/1.0 (public RSS lead reader)';
const SECRET_PARAM=/^(?:access[_-]?token|token|api[_-]?key|apikey|key|auth(?:orization)?|signature|sig|secret|password|passwd|jwt|session(?:id)?|credential|code|x-amz-credential|x-amz-signature|x-amz-security-token)$/i;
export function validateRssFeedUrl(raw:string):URL {
 if(typeof raw!=='string'||!raw.trim()||raw.length>2000||/[\r\n\u0000-\u001f]/.test(raw))throw Error('Enter a public HTTPS feed URL.');
 const u=validatePublicHttpUrl(raw);
 const host=u.hostname.toLowerCase().replace(/\.$/,'');
 if(u.protocol!=='https:'||u.port||isIP(host)||!host.includes('.')||host.endsWith('.lan')||/\.(?:test|invalid|example|onion|home|corp)$/i.test(host))throw Error('Only public HTTPS domains on the standard HTTPS port are allowed.');
 if([...u.searchParams.keys()].some(k=>SECRET_PARAM.test(k))||/\/(?:private|authenticated|token|secret|session)\//i.test(u.pathname)||/%(?:2f|5c|00)/i.test(u.pathname))throw Error('Authenticated or private feed URLs are not supported.');
 u.hash='';return u;
}
/** Same public IPv4 pinning approach as sourceImageLeads; also reject mixed private DNS results. */
export function isPublicRssAddress(address:string):boolean{
 const family=isIP(address);
 if(family===4){
  const a=address.split('.').map(Number);
  return a[0]>0&&a[0]<224&&a[0]!==10&&a[0]!==127&&!(a[0]===169&&a[1]===254)&&!(a[0]===172&&a[1]>=16&&a[1]<=31)&&
    !(a[0]===192&&(a[1]===168||a[1]===0||a[1]===2||a[1]===88&&a[2]===99))&&!(a[0]===100&&a[1]>=64&&a[1]<=127)&&
    !(a[0]===198&&(a[1]===18||a[1]===19||a[1]===51))&&!(a[0]===203&&a[1]===0&&a[2]===113);
 }
 if(family===6){
  // Public global unicast only; exclude local/mapped, documentation, transition
  // and IETF special allocations. IPv6 is not used for the pinned transport.
  const a=address.toLowerCase().split(':');
  const first=parseInt(a[0]||'0',16),second=parseInt(a[1]||'0',16);
  return first>=0x2000&&first<=0x3fff&&first!==0x2002&&first!==0x3fff&&!(first===0x2001&&(second<=0x01ff||second===0x0db8));
 }
 return false;
}

interface XmlNode {name:string;attrs:Record<string,string>;children:XmlNode[];parts:Array<string|XmlNode>}
const XML_NAME=/^[A-Za-z_][\w:.-]*$/;
function decodeXml(value:string):string{
 const unknown=/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-fA-F]+;)/;
 if(unknown.test(value))throw Error('Malformed or unsupported XML entity.');
 return value.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g,(_,entity:string)=>{
  const builtins:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
  if(Object.hasOwn(builtins,entity))return builtins[entity];
  const n=entity.startsWith('#x')?parseInt(entity.slice(2),16):parseInt(entity.slice(1),10);
  if(!(n===9||n===10||n===13||(n>=32&&n<=0xd7ff)||(n>=0xe000&&n<=0xfffd)||(n>=0x10000&&n<=0x10ffff)))throw Error('Invalid XML character.');
  return String.fromCodePoint(n);
 });
}
function parseAttrs(raw:string):Record<string,string>{
 const out:Record<string,string>=Object.create(null);
 let i=0,count=0;
 while(i<raw.length){
  while(/\s/.test(raw[i]||'')&&i<raw.length)i++;
  if(i===raw.length)break;
  const found=raw.slice(i).match(/^([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/);
  if(!found||++count>48)throw Error('Malformed XML attributes.');
  const name=found[1],value=found[2]??found[3]??'';
  if(Object.hasOwn(out,name)||value.includes('<')||value.length>6000)throw Error('Malformed XML attributes.');
  out[name]=decodeXml(value);i+=found[0].length;
  if(i<raw.length&&!/\s/.test(raw[i]))throw Error('Malformed XML attributes.');
 }
 return out;
}
/** Small strict XML reader: no DTD, entity declarations, XInclude loading, or processing instructions. */
function readXml(xml:string):XmlNode{
 if(typeof xml!=='string'||!xml.trim()||Buffer.byteLength(xml,'utf8')>FEED_BYTES)throw Error('Feed is empty or exceeds the XML size limit.');
 xml=xml.replace(/^\ufeff/,'');
 if(/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(xml)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(xml))throw Error('Unsafe or malformed XML.');
 let i=0,root:XmlNode|undefined,nodes=0,xmlDeclaration=false;
 const stack:XmlNode[]=[];
 function append(t:string,decoded=false){
  if(!t)return;
  if(!stack.length){if(t.trim())throw Error('Text outside XML root.');return;}
  const n=stack[stack.length-1];n.parts.push(decoded?t:decodeXml(t));
 }
 while(i<xml.length){
  if(xml[i]!=='<'){const end=xml.indexOf('<',i);const next=end<0?xml.length:end;append(xml.slice(i,next));i=next;continue;}
  if(xml.startsWith('<!--',i)){const end=xml.indexOf('-->',i+4);if(end<0||xml.slice(i+4,end).includes('--'))throw Error('Malformed XML comment.');i=end+3;continue;}
  if(xml.startsWith('<![CDATA[',i)){const end=xml.indexOf(']]>',i+9);if(end<0||!stack.length)throw Error('Malformed XML CDATA.');append(xml.slice(i+9,end),true);i=end+3;continue;}
  if(xml.startsWith('<?',i)){
   const end=xml.indexOf('?>',i+2),declaration=xml.slice(i+2,end);
   if(end<0||xmlDeclaration||root||i>3||!/^xml\s/i.test(declaration)||/encoding\s*=\s*['"](?!(?:utf-8|utf8)['"])/i.test(declaration))throw Error('Unsupported XML declaration.');
   xmlDeclaration=true;i=end+2;continue;
  }
  if(xml.startsWith('<!',i))throw Error('Unsafe XML declaration.');
  let j=i+1,quote='';
  for(;j<xml.length;j++){
   const ch=xml[j];if(quote){if(ch===quote)quote='';continue;}
   if(ch==='"'||ch==="'"){quote=ch;continue;}if(ch==='>')break;if(ch==='<')throw Error('Malformed XML tag.');
  }
  if(j>=xml.length||quote||j-i>12_000)throw Error('Malformed XML tag.');
  const raw=xml.slice(i+1,j).trim();i=j+1;
  if(raw.startsWith('/')){
   const name=raw.slice(1).trim();
   if(!XML_NAME.test(name)||stack.at(-1)?.name!==name)throw Error('Mismatched XML tags.');
   stack.pop();continue;
  }
  const selfClosing=raw.endsWith('/'),body=selfClosing?raw.slice(0,-1).trimEnd():raw;
  const parts=body.match(/^([A-Za-z_][\w:.-]*)([\s\S]*)$/);
  if(!parts||(!parts[2].startsWith(' ')&&parts[2]&&!/^\s/.test(parts[2]))||++nodes>MAX_XML_NODES||stack.length>=MAX_DEPTH)throw Error('Malformed or oversized XML structure.');
  const node:XmlNode={name:parts[1],attrs:parseAttrs(parts[2]),children:[],parts:[]};
  if(stack.length){stack.at(-1)!.children.push(node);stack.at(-1)!.parts.push(node);}
  else{if(root)throw Error('Multiple XML roots.');root=node;}
  if(!selfClosing)stack.push(node);
 }
 if(!root||stack.length)throw Error('Malformed or incomplete XML feed.');
 return root;
}
const local=(n:XmlNode)=>n.name.split(':').at(-1)!.toLowerCase();
const child=(n:XmlNode,name:string)=>n.children.find(x=>local(x)===name);
const children=(n:XmlNode,name:string)=>n.children.filter(x=>local(x)===name);
function xmlText(node:XmlNode|undefined):string{
 if(!node)return '';
 // All text is untrusted; no entity resolution beyond XML's built-ins/numeric.
 return node.parts.map(part=>typeof part==='string'?part:xmlText(part)).join('').slice(0,12_000);
}
function plain(value:string,max:number):string{
 // RSS descriptions may contain HTML or CDATA. Remove executable/embedded
 // elements before extracting text, not their HTML. Never forward full article body.
 const d=parseHTML('<html><body>'+value.slice(0,12_000)+'</body></html>').document;
 for(const n of d.querySelectorAll('script,style,noscript,svg,template,iframe,object,embed'))n.remove();
 return (d.body.textContent||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,max);
}
function titleOf(n:XmlNode|undefined){return plain(xmlText(n),180);}
function safeBase(raw:string|undefined,base:URL):URL|undefined{
 if(!raw)return base;
 try{return validateRssFeedUrl(new URL(raw,base).href);}catch{return;}
}
function itemUrl(raw:string,base:URL):string|undefined{
 if(!raw.trim()||raw.length>2000)return;
 try{
  const u=validateRssFeedUrl(new URL(raw.trim(),base).href);
  // Strip only widely recognized analytics parameters; retain article identity.
  for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k)||/^(?:fbclid|gclid|mc_cid|mc_eid)$/i.test(k))u.searchParams.delete(k);
  return u.href;
 }catch{return;}
}
function stableUrl(raw:string):string{
 const u=new URL(raw);u.hash='';
 for(const k of [...u.searchParams.keys()])if(/^utm_/i.test(k)||/^(?:fbclid|gclid|mc_cid|mc_eid)$/i.test(k))u.searchParams.delete(k);
 u.searchParams.sort();return u.href;
}
function stableId(feed:string,link:string):string{return createHash('sha256').update(stableUrl(feed)+'\n'+stableUrl(link)).digest('hex').slice(0,32);}
function date(value:string):string|undefined{
 const raw=value.trim();if(!raw||raw.length>100||!/[0-9]{4}/.test(raw))return;
 const d=new Date(raw);if(!Number.isFinite(d.getTime())||d.getUTCFullYear()<1900||d.getUTCFullYear()>2200)return;
 return d.toISOString();
}
function alternateAtom(entry:XmlNode,base:URL):string|undefined{
 for(const link of children(entry,'link')){
  const rel=(link.attrs.rel||'alternate').toLowerCase(),type=(link.attrs.type||'').toLowerCase();
  if(rel!=='alternate'||(type&&!/^text\/html(?:;|$)|^application\/xhtml\+xml(?:;|$)/.test(type)))continue;
  const b=safeBase(link.attrs['xml:base'],base);
  const url=b&&itemUrl(link.attrs.href||'',b);if(url)return url;
 }
}
export function parseRssFeed(xml:string,rawFeedUrl:string):RssFeed{
 const feedUrl=validateRssFeedUrl(rawFeedUrl).href,root=readXml(xml);
 const format=local(root)==='rss'?'rss':local(root)==='feed'?'atom':undefined;
 if(!format)throw Error('Unsupported feed root; enter an RSS 2.0 or Atom feed.');
 const channel=format==='rss'?child(root,'channel'):root;
 if(!channel)throw Error('RSS channel is missing.');
 const base=safeBase(root.attrs['xml:base'],new URL(feedUrl));
 const channelBase=base&&(channel===root?base:safeBase(channel.attrs['xml:base'],base));
 if(!channelBase)throw Error('Feed contains an unsafe XML base URL.');
 const feedTitle=titleOf(child(channel,'title'))||new URL(feedUrl).hostname;
 const rightsNotice=plain(xmlText(child(channel,format==='rss'?'copyright':'rights')),240);
 const restrictSummary=/\b(?:all rights reserved|no redistribution|do not republish|no republishing|no reuse|non-commercial(?: use)? only|personal use only)\b/i.test(rightsNotice);
 const items:RssLead[]=[],seenLinks=new Set<string>(),seenIds=new Set<string>();
 for(const entry of children(channel,format==='rss'?'item':'entry').slice(0,200)){
  const entryBase=safeBase(entry.attrs['xml:base'],channelBase),title=titleOf(child(entry,'title'));
  if(!entryBase||!title)continue;
  const guidNode=child(entry,format==='rss'?'guid':'id'),guid=xmlText(guidNode).trim().slice(0,500);
  let url:string|undefined;
  if(format==='rss'){
   const link=child(entry,'link'),linkBase=safeBase(link?.attrs['xml:base'],entryBase);
   if(linkBase&&link)url=itemUrl(xmlText(link),linkBase);
   if(!url&&guidNode&&(guidNode.attrs.isPermaLink||'true').toLowerCase()!=='false'&&/^https:\/\//i.test(guid))url=itemUrl(guid,entryBase);
  }else url=alternateAtom(entry,entryBase);
  if(!url)continue;
  const canonical=stableUrl(url);
  if(seenLinks.has(canonical)||(guid&&seenIds.has(guid)))continue;
  seenLinks.add(canonical);if(guid)seenIds.add(guid);
  const itemRights=plain(xmlText(child(entry,'rights')),240);
  const summary=restrictSummary||/\b(?:all rights reserved|no redistribution|do not republish|no reuse|non-commercial(?: use)? only|personal use only)\b/i.test(itemRights)?'':plain(xmlText(child(entry,format==='rss'?'description':'summary')),240);
  const publishedAt=date(xmlText(child(entry,format==='rss'?'pubdate':'published')||child(entry,'updated')||child(entry,'date')));
  items.push({id:stableId(feedUrl,url),topic:title,title,url,feedUrl,feedTitle,...(publishedAt?{publishedAt}:{}),...(summary?{summary}:{}),rights:'unknown',verification:'unverified',status:'research-lead'});
  if(items.length>=MAX_ITEMS)break;
 }
 return {format,feedUrl,feedTitle,items,...(rightsNotice?{rightsNotice}:{})};
}
export function mergeRssLeads(existing:RssLead[],incoming:RssLead[],max=100):RssLead[]{
 const limit=Number.isFinite(max)?Math.max(1,Math.min(200,Math.floor(max))):100;
 const seen=new Set<string>(),ids=new Set<string>(),out:RssLead[]=[];
 for(const x of [...existing.slice(0,200),...incoming.slice(0,200)]){
  if(!x||x.status!=='research-lead'||x.rights!=='unknown'||x.verification!=='unverified'||typeof x.id!=='string'||!x.title)continue;
  try{
   const feedUrl=validateRssFeedUrl(x.feedUrl).href,url=stableUrl(validateRssFeedUrl(x.url).href);
   const id=stableId(feedUrl,url),title=plain(x.title,180);if(!title)continue;
   if(seen.has(url)||ids.has(id))continue;
   seen.add(url);ids.add(id);
   const summary=typeof x.summary==='string'?plain(x.summary,240):'', publishedAt=typeof x.publishedAt==='string'?date(x.publishedAt):undefined;
   out.push({id,topic:title,title,url,feedUrl,feedTitle:typeof x.feedTitle==='string'?plain(x.feedTitle,180):new URL(feedUrl).hostname,...(summary?{summary}:{}),...(publishedAt?{publishedAt}:{}),rights:'unknown',verification:'unverified',status:'research-lead'});if(out.length>=limit)break;
  }catch{/* invalid lead stays out */}
 }
 return out;
}

type Reply={status:number;location?:string;contentType?:string;body?:string;encoding?:string};
type Transport=(url:URL,signal:AbortSignal,maxBytes:number)=>Promise<Reply>;
interface FeedOptions {signal?:AbortSignal}
function cancelable<T>(promise:Promise<T>,signal:AbortSignal):Promise<T>{
 if(signal.aborted)return Promise.reject(Error('Feed request timed out or canceled.'));
 return new Promise((resolve,reject)=>{
  const stop=()=>reject(Error('Feed request timed out or canceled.'));
  signal.addEventListener('abort',stop,{once:true});
  promise.then(v=>{signal.removeEventListener('abort',stop);resolve(v);},e=>{signal.removeEventListener('abort',stop);reject(e);});
 });
}
async function pinnedRead(url:URL,signal:AbortSignal,maxBytes:number):Promise<Reply>{
 const addresses=await cancelable(lookup(url.hostname,{all:true}),signal);
 if(!addresses.length||addresses.some(a=>!isPublicRssAddress(a.address)))throw Error('Feed host resolves to a non-public network address.');
 const selected=addresses.find(a=>a.family===4);
 if(!selected)throw Error('This feed needs a public IPv4 endpoint.');
 return new Promise((resolve,reject)=>{
  const req=request(url,{method:'GET',signal,family:4,agent:false,
   lookup:(_host,_options,callback)=>callback(null,selected.address,4),
   headers:{Accept:'application/rss+xml,application/atom+xml,application/xml,text/xml,text/plain','Accept-Encoding':'identity','User-Agent':USER_AGENT}},res=>{
    const status=res.statusCode||0,location=res.headers.location,type=String(res.headers['content-type']||''),encoding=String(res.headers['content-encoding']||'identity').toLowerCase();
    if([301,302,303,307,308].includes(status)||status!==200){res.destroy();resolve({status,location,contentType:type});return;}
    if(encoding!=='identity'||Number(res.headers['content-length']||0)>maxBytes){res.destroy();reject(Error('Feed response is compressed or exceeds the size limit.'));return;}
    let size=0;const chunks:Buffer[]=[];
    res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>maxBytes){res.destroy();reject(Error('Feed exceeds the response size limit.'));return;}chunks.push(chunk);});
    res.on('end',()=>resolve({status,contentType:type,body:Buffer.concat(chunks).toString('utf8'),encoding}));
    res.on('error',()=>reject(Error('Feed network request failed.')));res.on('aborted',()=>reject(Error('Feed response was interrupted.')));
   });
   req.on('error',()=>reject(Error('Feed network request failed.')));req.end();
 });
}
interface RobotRule{allow:boolean;pattern:string}
const normalizeRobotsPath=(path:string)=>path.replace(/%([a-f0-9]{2})/gi,(_,hex:string)=>{
 const c=String.fromCharCode(parseInt(hex,16));
 return /[a-z0-9_.~-]/i.test(c)?c:'%'+hex.toUpperCase();
});
function robotsMatch(pattern:string,path:string):boolean{
 const anchored=pattern.endsWith('$');
 const raw=normalizeRobotsPath(anchored?pattern.slice(0,-1):pattern);
 const glob=(raw+(anchored?'':'*')).replace(/\*+/g,'*');
 path=normalizeRobotsPath(path);
 // Bounded greedy glob; no arbitrary regular expressions from remote robots.
 let p=0,i=0,star=-1,mark=0;
 while(i<path.length){
   if(p<glob.length&&glob[p]===path[i]&&glob[p]!=='*'){i++;p++;continue;}
   if(glob[p]==='*'){star=p++;mark=i;continue;}
   if(star>=0){p=star+1;i=++mark;continue;}
   return false;
 }
 while(glob[p]==='*')p++;
 return p===glob.length;
}
export function rssRobotsAllows(text:string,path:string):boolean{
 const groups:Array<{agents:string[];rules:RobotRule[]}>=[];let agents:string[]=[],rules:RobotRule[]=[];
 function push(){if(agents.length)groups.push({agents,rules});agents=[];rules=[];}
 let totalRules=0;
 for(const line of text.slice(0,ROBOTS_BYTES).split(/\r?\n/).slice(0,4000)){
  const clean=line.split('#',1)[0].trim(),colon=clean.indexOf(':');if(colon<0)continue;
  const kind=clean.slice(0,colon).trim().toLowerCase(),value=clean.slice(colon+1).trim();
  if(kind==='user-agent'){if(rules.length)push();if(value)agents.push(value.toLowerCase());}
  else if((kind==='allow'||kind==='disallow')&&agents.length&&value){
    // Oversized policy is not interpreted permissively.
    if(++totalRules>500||value.length>500)return false;
    rules.push({allow:kind==='allow',pattern:value});
  }
 }
 push();
 const specific=groups.filter(g=>g.agents.some(a=>a!=='*'&&'brieftopage'.includes(a)));
 // Most specific matching user-agent, merge equally specific groups.
 const longest=Math.max(0,...specific.flatMap(g=>g.agents.filter(a=>a!=='*'&&'brieftopage'.includes(a)).map(a=>a.length)));
 const chosen=specific.length?specific.filter(g=>g.agents.some(a=>a!=='*'&&'brieftopage'.includes(a)&&a.length===longest)):groups.filter(g=>g.agents.includes('*'));
 let win:RobotRule|undefined,score=-1;
 for(const rule of chosen.flatMap(x=>x.rules)){
  if(!robotsMatch(rule.pattern,path))continue;
  const length=normalizeRobotsPath(rule.pattern.replace(/\*|\$$/g,'')).length;
  if(length>score||(length===score&&rule.allow)){win=rule;score=length;}
 }
 return !win||win.allow;
}
async function follow(url:URL,origin:string,signal:AbortSignal,maxBytes:number,read:Transport,allowed?:(path:string)=>boolean):Promise<{reply:Reply;url:URL}>{
 let current=url;
 for(let hop=0;hop<=MAX_REDIRECTS;hop++){
  if(signal.aborted)throw Error('Feed request timed out or canceled.');
  if(allowed&&!allowed(current.pathname+current.search))throw Error('Feed path is disallowed by the publisher robots policy.');
  const reply=await read(current,signal,maxBytes);
  if(![301,302,303,307,308].includes(reply.status))return {reply,url:current};
  if(!reply.location||hop===MAX_REDIRECTS)throw Error('Invalid or excessive feed redirects.');
  const next=validateRssFeedUrl(new URL(reply.location,current).href);
  if(next.origin!==origin)throw Error('Cross-origin feed redirects are not followed. Configure the final public HTTPS feed URL.');
  current=next;
 }
 throw Error('Invalid feed redirects.');
}
/** Internal test seam; production default is the DNS-checked, IP-pinned transport above. */
export async function readRssFeed(rawUrl:string,options:FeedOptions={},read:Transport=pinnedRead):Promise<RssFeed>{
 const url=validateRssFeedUrl(rawUrl),deadline=AbortSignal.timeout(12000),signal=options.signal?AbortSignal.any([options.signal,deadline]):deadline;
 const robots=await follow(new URL('/robots.txt',url.origin),url.origin,signal,ROBOTS_BYTES,read);
 let allowed=(path:string)=>true;
 if(robots.reply.status===200){
  if(!/^text\/plain(?:;|$)/i.test(robots.reply.contentType||'')||typeof robots.reply.body!=='string'||Buffer.byteLength(robots.reply.body,'utf8')>ROBOTS_BYTES)throw Error('Publisher robots policy is unavailable or malformed.');
  allowed=path=>rssRobotsAllows(robots.reply.body!,path);
 }else if(robots.reply.status!==404&&robots.reply.status!==410)throw Error('Publisher robots policy is unavailable or access is denied.');
 const {reply,url:final}=await follow(url,url.origin,signal,FEED_BYTES,read,allowed);
 if(reply.status!==200)throw Error('Feed is not available as a public RSS/Atom resource.');
 if(!/^(?:application\/(?:rss\+xml|atom\+xml|xml)|text\/(?:xml|plain))(?:;|$)/i.test(reply.contentType||'')||typeof reply.body!=='string')throw Error('Feed did not return RSS/Atom XML.');
 return parseRssFeed(reply.body,final.href);
}
export function fetchPublicRssFeed(rawUrl:string,options:FeedOptions={}):Promise<RssFeed>{return readRssFeed(rawUrl,options);}
