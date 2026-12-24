import {isMerchantProductPage} from './storeResearch';
import { discoverRecent, type RecentResearch } from './recentResearch';
import { surfWebMultiQuery, createDiscoverySession, type MultiQuerySurfReport } from './webSurfer';
import { compactDiscoveryQuery, normalizeDiscoveryTopic } from './discoveryQueries';
import { collectEvidence } from './researchSources';
import { validatePublicHttpUrl } from './urlSafety';

export interface IdeaReference { title:string;url:string;kind:'readable-source'|'recent-lead';date?:string;dateBasis?:'posted'|'indexed'; }
export interface NicheIdea { topic:string;format:'buying-guide'|'comparison'|'how-to'|'explainer'|'trend';reason:string;status:'sourced-context'|'recent-lead'|'brainstorm';references:IdeaReference[] }
export interface NicheIdeasReport { niche:string;ideas:NicheIdea[];coverage:Array<{provider:string;status:string;count:number;detail:string}>;readableCount:number;recentCount:number;note:string;briefSources:Array<{title:string;url:string;excerpt:string}>;imageLeads:import('./sourceImageLeads').SourceImageLead[];productLeads:Array<{title:string;url:string;status:'readable listing lead'}> }

const normalize=(value:string)=>value.trim().replace(/\s+/g,' ');
const stop=new Set('best top latest good ideas niche topic guide article useful new trend trends buying buy how choosing choose for with and the about a an or in of 2026 2027'.split(' '));
const tokens=(s:string)=>new Set((s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>=3&&!stop.has(w)&&!/^20\d\d$/.test(w)).map(w=>w.length>4?w.replace(/s$/,''):w));
function relevant(niche:string,text:string){
 const a=tokens(niche),b=tokens(text); if(!a.size)return false;
 let hits=0;for(const term of a)if(b.has(term))hits++;
 return hits>=Math.min(2,a.size);
}
function url(raw:string){try{return validatePublicHttpUrl(raw).href;}catch{return '';}}
const definitions=[
 {format:'buying-guide',topic:(s:string)=>'How to choose '+s+': what to check before buying',keywords:/\b(?:choose|buy|buyer|feature|quality|price|budget|cost|model|selection|shopping)\b/i,reason:'Help readers make a purchase decision using supported criteria instead of unsupported rankings.'},
 {format:'comparison',topic:(s:string)=>s+': comparing the main options and trade-offs',keywords:/\b(?:compar(?:e|ison)|versus|alternatives?|types?|options?|trade[- ]offs?|models?)\b/i,reason:'Compare meaningful differences and link to primary sources; verify exact products before recommending.'},
 {format:'how-to',topic:(s:string)=>s+': practical setup, use and maintenance questions',keywords:/\b(?:setup|use|maintain|maintenance|clean|care|fit|adjust|install|repair|safety|compatible)\b/i,reason:'Answer a practical ownership question with evidence, not fabricated firsthand testing.'},
 {format:'explainer',topic:(s:string)=>s+': the key features and claims worth checking',keywords:/\b(?:features?|specifications?|materials?|testing|performance|design|technology|materials?|criteria|regulations?)\b/i,reason:'Explain what matters and how to verify claims without promising results.'},
 {format:'trend',topic:(s:string)=>'Recent developments in '+s+': what sources confirm and what remains uncertain',keywords:/\b(?:announced|launch|latest|released|update|new|news|recent|changed)\b/i,reason:'Investigate the dated leads and distinguish actual announcements from speculation.'},
] as const;

/** Deterministic editorial suggestions from bounded public-source discovery. No model call or invented metrics. */
export async function discoverNicheIdeas(raw:string,signal?:AbortSignal,deps:{recent?:typeof discoverRecent;surf?:typeof surfWebMultiQuery}={},referenceUrls:string[]=[]):Promise<NicheIdeasReport>{
 const niche=normalize(raw).slice(0,140);
 if(niche.length<3)throw Error('Enter a niche of at least three characters.');
 signal?.throwIfAborted();
 const searchTopic=normalizeDiscoveryTopic(niche);
 let recent:RecentResearch;try{recent=await (deps.recent||discoverRecent)(searchTopic,signal);}catch{signal?.throwIfAborted();recent={days:30,hits:[],coverage:[{source:'Recent sources',status:'unavailable',count:0,detail:'Recent discovery unavailable'}]};}
 signal?.throwIfAborted();
 const relevantRecent=recent.hits.filter(hit=>relevant(searchTopic,hit.title)&&url(hit.url)).slice(0,8);
 const session=createDiscoverySession();
 for(const c of recent.coverage)if(c.source==='GDELT'&&c.status!=='ok')session.stopped.add('gdelt');
 let surf:MultiQuerySurfReport|undefined;
 try {surf=await (deps.surf||surfWebMultiQuery)([searchTopic,compactDiscoveryQuery(searchTopic)+' guide comparisons'],{topic:searchTopic,maxPages:4,session,publicOnly:true,referenceUrls:[...new Set([...referenceUrls.map(url).filter(Boolean).slice(0,4),...relevantRecent.slice(0,2).map(x=>x.url)])].slice(0,4)});}catch{signal?.throwIfAborted();}
 signal?.throwIfAborted();
 const evidence=collectEvidence(surf?.pages||[],searchTopic,900).filter(e=>relevant(searchTopic,e.title+' '+e.excerpt));
 const refs=evidence.map(e=>({title:e.title,url:e.uri,kind:'readable-source' as const,text:e.title+' '+e.excerpt}));
 const recentRefs=relevantRecent.map(e=>({title:e.title,url:url(e.url),kind:'recent-lead' as const,date:e.date,dateBasis:e.dateBasis,text:e.title}));
 const coverage=[...recent.coverage.map(c=>({provider:c.source,status:c.status,count:c.count,detail:c.detail||'Dated candidates, not traffic metrics'})),...(surf?.searchDiagnostics||session.diagnostics).map(c=>({provider:c.provider,status:c.status,count:c.count,detail:c.detail}))];
 if(!surf)coverage.push({provider:'Web discovery',status:'unavailable',count:0,detail:'Could not complete source retrieval'});
 const ideas:NicheIdea[]=[];
 for(const def of definitions){
  // Purchasing language is relevant only if the available readable page or lead has a buying/ownership signal.
  const read=refs.filter(r=>def.keywords.test(r.text)).slice(0,2);
  const leads=recentRefs.filter(r=>def.keywords.test(r.text)&&!read.some(x=>x.url===r.url)).slice(0,2);
  if(def.format==='trend'&&!leads.length&&!read.some(r=>relevantRecent.some(h=>url(h.url)===r.url)))continue;
  if(!read.length&&!leads.length)continue;
  const references:IdeaReference[]=[...read,...leads].slice(0,2).map(({text:_text,...r})=>r);
  ideas.push({topic:def.topic(niche).slice(0,240),format:def.format,reason:def.reason,status:read.length?'sourced-context':'recent-lead',references});
 }
 if(!ideas.length){
  // No data must not masquerade as a sourced trend or affiliate opportunity.
  ideas.push({topic:niche+': the key questions worth answering',format:'explainer',reason:'Brainstorm only. Research must find relevant sources before writing.',status:'brainstorm',references:[]});
 }
 return {niche,ideas:ideas.slice(0,5),coverage,readableCount:evidence.length,recentCount:relevantRecent.length,briefSources:evidence.map(e=>({title:e.title,url:e.uri,excerpt:e.excerpt.slice(0,180)})),productLeads:evidence.filter(e=>isMerchantProductPage(e.uri)).map(e=>({title:e.title,url:e.uri,status:'readable listing lead' as const})).slice(0,6),imageLeads:(surf?.pages||[]).filter(p=>evidence.some(e=>e.uri===p.url)).flatMap(p=>p.imageLeads||[]).slice(0,6),note:'Editorial suggestions, not search volume, virality or sponsorship evidence. Readable pages are background context; dated leads still need verification. Choosing an idea starts a fresh article research run.'};
}
