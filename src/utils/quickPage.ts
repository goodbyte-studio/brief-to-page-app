import type {ArticleData} from '../types';
import {composeSuppliedArticle,EMPTY_PUBLISHING_INPUT,MAX_ARTICLE_CHARS} from './publishingInput';
import {slugify} from './markdown';
import {safePublicationLink} from './seoSuite';
import {evidenceQuality,type EvidenceRole} from '../server/researchQuality';
export type QuickMeta={title:string;description:string;primaryKeyword:string;secondaryKeywords:string[]};
export type QuickSource={title:string;uri:string;excerpt:string;role:EvidenceRole};
const STOP=new Set(('the a an and or but of for in on at to with from by is are was were be been being that this these those it its as if when where how why what which who can could would should may might not more most very much many some their our your you they we i have has had do does did will than then into over about through there here also new use using used article guide best really look looks right good different choosing choose check make selection rather instead every always never therefore').split(' '));
const tokens=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}]+(?:[-'][\p{L}\p{N}]+)*/gu)||[];
const clean=(s:string)=>s.replace(/https?:\/\/\S+/g,'').replace(/[*_`#<>]/g,' ').replace(/\s+/g,' ').trim();
const shorten=(s:string,n:number)=>{if(s.length<=n)return s;const t=s.slice(0,n+1);const j=t.lastIndexOf(' ');return t.slice(0,j>n*.65?j:n).trimEnd();};
const capitalize=(s:string)=>s?s[0].toUpperCase()+s.slice(1):s;
export function deriveQuickMeta(text:string):QuickMeta {
 if(text.length>MAX_ARTICLE_CHARS||!text.trim()||text.includes('\0'))throw Error('Paste a nonempty text article within the size limit.');
 const body=text.replace(/\r\n?/g,'\n'),lines=body.split('\n').filter(s=>s.trim());const explicit=/^#\s+(.+?)\s*#*\s*$/.exec(lines[0]);
 const prose=clean(explicit?lines.slice(1).find(s=>!/^\s*#/.test(s))||'':lines.find(s=>!/^\s*#/.test(s))||'');
 const scores=new Map<string,number>(),terms=new Map<string,number>();
 const eligible=(w:string)=>!STOP.has(w)&&w.length>=3&&!/^\d+$/.test(w);
 for(const [index,line] of lines.slice(0,300).entries()){
  const words=tokens(clean(line)),early=index<4,heading=/^#{1,3}\s/.test(line);
  for(let i=0;i<words.length;i++){
   if(!eligible(words[i]))continue;
   terms.set(words[i],(terms.get(words[i])||0)+(early?6:heading?3:1));
   for(let j=1;j<=3&&i+j<=words.length;j++){
    const chunk=words.slice(i,i+j);if(chunk.some(w=>!eligible(w)))break;
    const phrase=chunk.join(' '),cue=i>0&&['best','choose','choosing','buy','buying','select','compare'].includes(words[i-1]);
    const weight=(j===1?1:j===2?3:2)+(early?8:heading?4:0)+(cue&&j===2?18:0);
    scores.set(phrase,(scores.get(phrase)||0)+weight);
   }
  }
 }
 const firstSentence=prose.split(/(?<=[.!?])\s/)[0];
 const opening=tokens(explicit?.[1]||firstSentence).filter(eligible);
 const anchor=[...new Set(opening)].sort((a,b)=>(terms.get(b)||0)-(terms.get(a)||0))[0]||[...terms].sort((a,b)=>b[1]-a[1])[0]?.[0];
 const ranked=[...scores].sort((a,b)=>b[1]-a[1]||b[0].length-a[0].length||a[0].localeCompare(b[0])).map(([p])=>p);
 const contextual=ranked.filter(x=>x.split(' ').length===2&&x.split(' ')[1]===anchor);
 const phrase=shorten(contextual[0]||anchor||ranked[0]||prose||'Article',100);
 const purchaseIntent=/\b(?:choos(?:e|ing)|buy(?:er|ing)?|shop(?:ping)?|compar(?:e|es|ing)|select(?:ion|ing)?)\b/i.test(body.slice(0,9000));
 const title=shorten(explicit?.[1]||(purchaseIntent&&phrase.split(' ').length>=1?capitalize(phrase)+': what to consider':firstSentence.length>=12&&firstSentence.length<=80?firstSentence.replace(/[.!?]$/,''):capitalize(phrase)),110);
 let description='';for(const sentence of prose.split(/(?<=[.!?])\s+/)){if((description+' '+sentence).trim().length>155)break;description=(description+' '+sentence).trim();}if(!description)description=shorten(prose,152)+'…';
 const secondary=ranked.filter(x=>x!==phrase&&!phrase.includes(x));
 return {title,description,primaryKeyword:phrase,secondaryKeywords:[...secondary.filter(x=>x.includes(' ')),...secondary.filter(x=>!x.includes(' '))].slice(0,5).map(x=>shorten(x,100))};
}
export function validateQuickMeta(value:unknown):QuickMeta|null{
 if(!value||typeof value!=='object')return null;const v=value as Partial<QuickMeta>;
 const valid=(x:unknown,n:number)=>typeof x==='string'&&x.trim().length>0&&x.length<=n&&!/[<>\u0000-\u001f]/.test(x)&&!httpsLike(x);
 const httpsLike=(x:string)=>/https?:\/\//i.test(x);
 if(!valid(v.title,110)||!valid(v.description,160)||!valid(v.primaryKeyword,100)||!Array.isArray(v.secondaryKeywords)||v.secondaryKeywords.length>5||v.secondaryKeywords.some(x=>!valid(x,100)))return null;
 return {title:v.title!.trim(),description:v.description!.trim(),primaryKeyword:v.primaryKeyword!.trim(),secondaryKeywords:v.secondaryKeywords.map(x=>x.trim())};
}
export function composeQuickPage(text:string,meta:QuickMeta,id:string,now:string):ArticleData{
 return composeSuppliedArticle({...EMPTY_PUBLISHING_INPUT,article:text,title:meta.title,description:meta.description,slug:slugify(meta.title)||'article-'+id.slice(-8),primaryKeyword:meta.primaryKeyword,secondaryKeywords:meta.secondaryKeywords.join(', '),category:'Article',author:''},id,now);
}
export function quickResearchQueries(topic:string):string[]{const q=topic.trim().slice(0,140);return [q+' official guide specifications',q].filter(Boolean)}
export function validQuickSources(pages:unknown):QuickSource[]{
 if(!Array.isArray(pages))return [];const seen=new Set<string>();const result:QuickSource[]=[];
 for(const p of pages){const uri=safePublicationLink(p?.url);if(!p?.fetchedOk||!uri?.startsWith('https:')||typeof p?.content!=='string'||p.content.trim().length<120||typeof p.title!=='string'||!p.title.trim()||seen.has(uri))continue;seen.add(uri);const role=evidenceQuality(uri).role;if(role==='merchant'||role==='community')continue;result.push({title:p.title.trim().slice(0,180),uri,excerpt:p.content.replace(/\s+/g,' ').trim().slice(0,450),role});}
 const score=(r:QuickSource)=>r.role==='institutional'?4:r.role==='manufacturer'?3:r.role==='publisher-unclassified'?2:r.role==='reference'?1:0;const sorted=result.sort((a,b)=>score(b)-score(a));const hosts=new Set<string>();const diverse:QuickSource[]=[],extra:QuickSource[]=[];for(const item of sorted){const host=new URL(item.uri).hostname.replace(/^www\./,'');if(hosts.has(host))extra.push(item);else {hosts.add(host);diverse.push(item)}}return [...diverse,...extra].slice(0,6);
}
export function hasLiteralMarkers(article:ArticleData){return [article.title,...article.sections.flatMap(s=>[s.heading||'',s.body||''])].some(s=>/\[[ \t]*\d+(?:[ \t]*,[ \t]*\d+)*[ \t]*\](?!\(|\[)/.test(s));}
export function attachQuickSources(article:ArticleData,sources:QuickSource[]):ArticleData{
 if(hasLiteralMarkers(article)&&sources.length)throw Error('Numbered citations already exist. Add their original bibliography in the advanced editor to preserve their meaning.');
 return {...article,sources:sources.map(({title,uri})=>({title,uri})),researchReview:{warning:'These public pages were read as discovery candidates; article claims have not been independently fact-checked. Review the exact references.',references:sources.map(s=>({url:s.uri,status:'Readable candidate — editor selected for relevance'}))}};
}
