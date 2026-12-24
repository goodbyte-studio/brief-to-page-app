import type {RssLead} from '../server/rssFeed';
export interface SavedFeed {id:string;name:string;url:string;categories?:string[]}
export type WorkspaceLead=RssLead & {feedOrigins?:Array<{feedUrl:string;feedTitle:string}>};
export interface SavedRssWorkspace {feeds:SavedFeed[];leads:WorkspaceLead[]}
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
export function normalizeSavedFeed(name:string,url:string,categories?:unknown):SavedFeed|null{
 const safe=publicHttps(url);if(!safe||!name.trim()||name.trim().length>100)return null;
 const tags=Array.isArray(categories)?Array.from(new Set(categories.filter((x):x is string=>typeof x==='string'&&x.trim().length>0&&x.trim().length<=40).map(x=>x.trim()))).slice(0,8):[];
 return {id:canonicalRssArticle(safe),name:name.trim(),url:safe,...(tags.length?{categories:tags}:{})};
}
export function validRssLead(value:unknown):value is RssLead{
 if(!value||typeof value!=='object')return false;
 const l=value as RssLead;
 return typeof l.id==='string'&&l.id.length<=2200&&typeof l.topic==='string'&&l.topic.length<=300&&typeof l.title==='string'&&l.title.length<=300&&
 !!publicHttps(l.url)&&!!publicHttps(l.feedUrl)&&typeof l.feedTitle==='string'&&l.feedTitle.length<=300&&l.rights==='unknown'&&l.verification==='unverified'&&l.status==='research-lead'&&
 (l.summary===undefined||typeof l.summary==='string'&&l.summary.length<=700)&&(l.publishedAt===undefined||typeof l.publishedAt==='string'&&Number.isFinite(Date.parse(l.publishedAt)));
}
export function mergeWorkspaceLeads(existing:WorkspaceLead[],incoming:WorkspaceLead[],feeds:SavedFeed[]):WorkspaceLead[]{
 const allowed=new Set(feeds.map(f=>canonicalRssArticle(f.url)));
 const byUrl=new Map<string,WorkspaceLead>();
 for(const lead of [...incoming,...existing])if(validRssLead(lead)){
  const canonical=canonicalRssArticle(lead.url);if(!canonical)continue;
  const raw=[{feedUrl:lead.feedUrl,feedTitle:lead.feedTitle},...(Array.isArray(lead.feedOrigins)?lead.feedOrigins.slice(0,8):[])];
  const origins=raw.filter(o=>o&&typeof o.feedUrl==='string'&&typeof o.feedTitle==='string'&&o.feedTitle.length<=300&&allowed.has(canonicalRssArticle(o.feedUrl)));
  if(!origins.length)continue;
  const previous=byUrl.get(canonical);
  const all=[...(previous?.feedOrigins||[]),...(previous?[{feedUrl:previous.feedUrl,feedTitle:previous.feedTitle}]:[]),...origins];
  const distinct=[...new Map(all.map(o=>[canonicalRssArticle(o.feedUrl),o])).values()].slice(0,8);
  const main=previous||lead;
  byUrl.set(canonical,{...main,feedUrl:distinct[0].feedUrl,feedTitle:distinct[0].feedTitle,feedOrigins:distinct});
 }
 return Array.from(byUrl.values()).sort((a,b)=>(Date.parse(b.publishedAt||'')||0)-(Date.parse(a.publishedAt||'')||0)).slice(0,100);
}
export function feedsInCategory(feeds:SavedFeed[],category:string):SavedFeed[]{
 return category==='all'?feeds:feeds.filter(f=>category==='uncategorized'?!f.categories?.length:f.categories?.includes(category));
}
export function leadsInCategory(leads:WorkspaceLead[],feeds:SavedFeed[],category:string):WorkspaceLead[]{
 const allowed=new Set(feedsInCategory(feeds,category).map(f=>canonicalRssArticle(f.url)));
 return leads.filter(l=>[l.feedUrl,...(l.feedOrigins||[]).map(o=>o.feedUrl)].some(url=>allowed.has(canonicalRssArticle(url))));
}
export function loadRssWorkspace(storage:Pick<Storage,'getItem'>):SavedRssWorkspace{
 try{const raw=JSON.parse(storage.getItem(RSS_WORKSPACE_KEY)||'null');
 const feeds:Array<SavedFeed>=Array.isArray(raw?.feeds)?raw.feeds.slice(0,8).flatMap((f:any)=>{const feed=typeof f?.name==='string'&&typeof f?.url==='string'?normalizeSavedFeed(f.name,f.url,f.categories):null;return feed?[feed]:[];}):[];
 return {feeds:[...new Map(feeds.map(f=>[f.id,f])).values()],leads:mergeWorkspaceLeads([],Array.isArray(raw?.leads)?raw.leads:[],feeds)};
 }catch{return {feeds:[],leads:[]};}
}
