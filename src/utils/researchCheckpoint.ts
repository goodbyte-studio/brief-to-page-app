/** Tab-scoped, short-lived research checkpoints; never store an AI key or raw AI configuration. */
export const CHECKPOINT_KEY='brief_to_page_research_checkpoint_v1';
const TTL=45*60_000, MAX=180_000;
type StorageLike=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
export interface ResearchCheckpoint {key:string;topic:string;createdAt:number;result:any}
function storageOrNull(storage?:StorageLike):StorageLike|null{try{return storage||sessionStorage}catch{return null}}
export function checkpointScope(topic:string,site:{themeId?:string;canonicalBase?:string;articleDirectory?:string},provider:{providerMode?:string;baseUrl?:string;model?:string},options:unknown):string{
 let endpoint='';try{const u=new URL(provider.baseUrl||'');endpoint=u.origin+u.pathname.replace(/\/+$/,'')}catch{}
 const raw=JSON.stringify([topic.trim(),site.themeId||'',site.canonicalBase||'',site.articleDirectory||'',provider.providerMode||'',endpoint,provider.model||'',options]);
 // Fingerprint is only a scope match, not an authentication mechanism. It prevents storing raw configuration/advanced input in session storage.
 let a=2166136261,b=5381;for(let i=0;i<raw.length;i++){const n=raw.charCodeAt(i);a=Math.imul(a^n,16777619);b=Math.imul(b,33)^n}
 return `${raw.length}:${(a>>>0).toString(16)}:${(b>>>0).toString(16)}`;
}
/** Strip credentials/unknown nested key-shaped fields even from otherwise valid response objects. */
function sanitizedResult(input:any,topic:string):any|null{
 if(!input?.research||input.research.topic!==topic||!Array.isArray(input.research.keyFindings)||!input.research.keyFindings.length)return null;
 const allowed=['research','sources','pagesRead','browseLog','searchDiagnostics','recentDiscovery','researchFallback','referenceReview','queriesExecuted','engine'];
 const selected=Object.fromEntries(allowed.filter(k=>Object.hasOwn(input,k)).map(k=>[k,input[k]]));
 try{const json=JSON.stringify(selected,(key,value)=>/^(?:apiKey|accessToken|authorization|password|secret|credential|token|headers)$/i.test(key)?undefined:value);if(json.length>MAX)return null;return JSON.parse(json)}catch{return null}
}
export function readCheckpoint(key?:string,storage?:StorageLike,now=Date.now()):ResearchCheckpoint|null{
 const s=storageOrNull(storage);if(!s)return null;
 try{const raw=s.getItem(CHECKPOINT_KEY);if(!raw||raw.length>MAX+400)return null;const value=JSON.parse(raw);if(typeof value.key!=='string'||typeof value.topic!=='string'||value.topic.length>300||!Number.isFinite(value.createdAt)||value.createdAt>now||now-value.createdAt>TTL){s.removeItem(CHECKPOINT_KEY);return null}if(key&&value.key!==key)return null;const result=sanitizedResult(value.result,value.topic);return result?{...value,result}:null}catch{return null}
}
export function saveCheckpoint(key:string,topic:string,result:any,storage?:StorageLike,now=Date.now()):boolean{
 const s=storageOrNull(storage);const clean=sanitizedResult(result,topic);if(!s||!clean)return false;
 try{s.setItem(CHECKPOINT_KEY,JSON.stringify({key,topic,createdAt:now,result:clean}));return true}catch{return false}
}
export function clearCheckpoint(key?:string,storage?:StorageLike){const s=storageOrNull(storage);if(!s)return;try{if(!key||readCheckpoint(key,s))s.removeItem(CHECKPOINT_KEY)}catch{/* storage unavailable */}}
