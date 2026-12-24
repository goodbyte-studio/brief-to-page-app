import type {RssLead} from '../server/rssFeed';
export interface SavedFeed {id:string;name:string;url:string}
export interface SavedRssWorkspace {feeds:SavedFeed[];leads:RssLead[]}
export const RSS_WORKSPACE_KEY='brief_to_page_rss_workspace_v1';
function publicHttps(input:unknown):string{
 if(typeof input!=='string'||input.length>2000)return '';
 try{const u=new URL(input.trim());if([...u.searchParams.keys()].some(k=>/^(?:access[_-]?token|token|api[_-]?key|apikey|key|auth(?:orization)?|signature|sig|secret|password|passwd|jwt|session(?:id)?|credential|code|x-amz-credential|x-amz-signature|x-amz-security-token)$/i.test(k))||/\/(?:private|authenticated|token|secret|session)\//i.test(u.pathname))return '';return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&u.hostname.includes('.')&&!/^[\d.]+$|[\[\]]/i.test(u.hostname)&&!/(?:\.local|\.localhost|\.internal|\.home)$/i.test(u.hostname)?u.href:'';}catch{return '';}
}
export function canonicalRssArticle(url:string):string{
 const safe=publicHttps(url);if(!safe)return '';
 const u=new URL(safe);u.hash='';
 for(const key of Array.from(u.searchParams.keys()))if(/^(?:utm_.+|fbclid|gclid|mc_cid|mc_eid)$/i.test(key))u.searchParams.delete(key);
 u.searchParams.sort();return u.href;
}
export function normalizeSavedFeed(name:string,url:string):SavedFeed|null{
 const safe=publicHttps(url);if(!safe||!name.trim()||name.trim().length>100)return null;
 return {id:canonicalRssArticle(safe),name:name.trim(),url:safe};
}
export function validRssLead(value:unknown):value is RssLead{
 if(!value||typeof value!=='object')return false;
 const l=value as RssLead;
 return typeof l.id==='string'&&l.id.length<=2200&&typeof l.topic==='string'&&l.topic.length<=300&&typeof l.title==='string'&&l.title.length<=300&&
 !!publicHttps(l.url)&&!!publicHttps(l.feedUrl)&&typeof l.feedTitle==='string'&&l.feedTitle.length<=300&&l.rights==='unknown'&&l.verification==='unverified'&&l.status==='research-lead'&&
 (l.summary===undefined||typeof l.summary==='string'&&l.summary.length<=700)&&(l.publishedAt===undefined||typeof l.publishedAt==='string'&&Number.isFinite(Date.parse(l.publishedAt)));
}
export function mergeWorkspaceLeads(existing:RssLead[],incoming:RssLead[],feeds:SavedFeed[]):RssLead[]{
 const allowed=new Set(feeds.map(f=>canonicalRssArticle(f.url)));
 const byUrl=new Map<string,RssLead>();
 for(const lead of [...incoming,...existing])if(validRssLead(lead)&&allowed.has(canonicalRssArticle(lead.feedUrl))){
  const canonical=canonicalRssArticle(lead.url);if(canonical&&!byUrl.has(canonical))byUrl.set(canonical,lead);
 }
 return Array.from(byUrl.values()).sort((a,b)=>(Date.parse(b.publishedAt||'')||0)-(Date.parse(a.publishedAt||'')||0)).slice(0,100);
}
export function loadRssWorkspace(storage:Pick<Storage,'getItem'>):SavedRssWorkspace{
 try{const raw=JSON.parse(storage.getItem(RSS_WORKSPACE_KEY)||'null');
 const feeds:Array<SavedFeed>=Array.isArray(raw?.feeds)?raw.feeds.slice(0,8).flatMap((f:any)=>{const feed=typeof f?.name==='string'&&typeof f?.url==='string'?normalizeSavedFeed(f.name,f.url):null;return feed?[feed]:[];}):[];
 return {feeds:[...new Map(feeds.map(f=>[f.id,f])).values()],leads:mergeWorkspaceLeads([],Array.isArray(raw?.leads)?raw.leads:[],feeds)};
 }catch{return {feeds:[],leads:[]};}
}
