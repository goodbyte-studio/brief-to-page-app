/** Source coverage is evidence hygiene, not a trust or search-ranking score. */
export type EvidenceRole='institutional'|'manufacturer'|'merchant'|'community'|'reference'|'publisher-unclassified';
export interface EvidenceQuality {role:EvidenceRole;publishedAt?:string;retrievedAt?:string}
export interface QualitySource extends EvidenceQuality {title:string;uri:string;excerpt:string}
const roles:EvidenceRole[]=['institutional','manufacturer','merchant','community','reference','publisher-unclassified'];
const domainIs=(host:string,domain:string)=>host===domain||host.endsWith('.'+domain);
export function classifyEvidenceRole(uri:string):EvidenceRole{
 try{const host=new URL(uri).hostname.toLowerCase();
  if(/\.(?:gov|gov\.in|gov\.uk|edu|ac\.in|ac\.uk)$/.test(host))return 'institutional';
  if(['royalenfield.com','ktm.com','bmw-motorrad.in','bmw-motorrad.com','triumphmotorcycles.in','triumphmotorcycles.com','logitech.com','logitechg.com','sony.com','bose.com','raspberrypi.com','apple.com','samsung.com','developer.android.com'].some(d=>domainIs(host,d)))return 'manufacturer';
  if(['amazon.com','amazon.in','amazon.co.uk','flipkart.com','bestbuy.com','croma.com','reliancedigital.in','walmart.com','ebay.com','ebay.co.uk'].some(d=>domainIs(host,d)))return 'merchant';
  if(['reddit.com','news.ycombinator.com','quora.com','forums.macrumors.com','stackoverflow.com','stackexchange.com'].some(d=>domainIs(host,d)))return 'community';
  if(['wikipedia.org','wikidata.org','britannica.com'].some(d=>domainIs(host,d)))return 'reference';
 }catch{}
 return 'publisher-unclassified';
}
export function validEvidenceDate(value:unknown,now=new Date()):string|undefined{
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}(?:T\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d))?$/.test(value))return;
 const d=new Date(value);if(!Number.isFinite(+d)||+d>+now+86400000||d.getUTCFullYear()<1900)return;
 // Validate the written calendar date independently of timezone offset and reject rollovers.
 const day=new Date(value.slice(0,10)+'T00:00:00Z');if(!Number.isFinite(+day)||day.toISOString().slice(0,10)!==value.slice(0,10))return;
 return value.slice(0,10);
}
/** Only actual publisher-declared publish metadata, never a URL year or edited date. */
export function declaredPublicationDate(html:string,now=new Date()):string|undefined{
 const head=html.slice(0,180000);
 const values=new Set<string>();
 for(const match of head.matchAll(/<meta\b[^>]{1,1000}>/gi)){
  const attrs=new Map([...match[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(a=>[a[1].toLowerCase(),a[2]??a[3]??a[4]]));
  const key=(attrs.get('property')||attrs.get('name')||attrs.get('itemprop')||'').toLowerCase();
  if(!['article:published_time','datepublished','date_published','publish-date','publication_date'].includes(key))continue;
  const date=validEvidenceDate(attrs.get('content'),now);if(date)values.add(date);
 }
 // Conflicting publish dates are not resolved by guessing.
 return values.size===1?[...values][0]:undefined;
}
export function evidenceQuality(uri:string,publishedAt?:unknown,retrievedAt?:unknown):EvidenceQuality{
 return {role:classifyEvidenceRole(uri),...(validEvidenceDate(publishedAt)?{publishedAt:validEvidenceDate(publishedAt)}:{}),...(validEvidenceDate(retrievedAt)?{retrievedAt:validEvidenceDate(retrievedAt)}:{})};
}
const origin=(uri:string)=>{try{return new URL(uri).hostname.toLowerCase().replace(/^www\./,'')}catch{return ''}};
export function selectDiverseEvidence<T extends QualitySource>(sources:T[],explicitUrls:string[]=[],max=6):T[]{
 const limit=Math.max(0,Math.min(6,max));const explicit=new Set(explicitUrls);const selected:T[]=[];const hosts=new Set<string>();const chosen=new Set<string>();
 const pick=(s:T)=>{if(selected.length<limit&&!chosen.has(s.uri)){selected.push(s);chosen.add(s.uri);hosts.add(origin(s.uri));}};
 for(const s of sources)if(explicit.has(s.uri))pick(s);
 const weight:Record<EvidenceRole,number>={institutional:4,manufacturer:3,'publisher-unclassified':2,reference:1,merchant:0,community:-1};
 const ranked=sources.map((s,index)=>({s,index})).sort((a,b)=>weight[b.s.role]-weight[a.s.role]||a.index-b.index).map(x=>x.s);
 for(const s of ranked)if(!hosts.has(origin(s.uri)))pick(s);
 for(const s of ranked)pick(s);
 return selected;
}
const measures=[{name:'weight',re:/\b(?:weight|weighs)\s*(?:of|is|:|about|approximately)?\s*(\d+(?:\.\d+)?)\s*(kg|g|lb|lbs)\b/gi},{name:'battery runtime',re:/\b(?:battery life|battery runtime|runtime)\s*(?:of|is|:|up to|about)?\s*(\d+(?:\.\d+)?)\s*(hours?|hrs?)\b/gi},{name:'refresh rate',re:/\b(?:refresh rate)\s*(?:of|is|:|up to)?\s*(\d+(?:\.\d+)?)\s*(hz)\b/gi}];
export function describeEvidenceCoverage(sources:QualitySource[],topic:string,now=new Date()){
 const counts=Object.fromEntries(roles.map(role=>[role,sources.filter(s=>s.role===role).length]));
 const domains=new Set(sources.map(s=>origin(s.uri)).filter(Boolean)).size,dated=sources.filter(s=>s.publishedAt).length;
 const futureYears=[...new Set((topic.match(/\b20\d{2}\b/g)||[]).filter(y=>Number(y)>now.getUTCFullYear()))];
 const futureMentioned=futureYears.some(y=>sources.some(s=>s.excerpt.includes(y)));
 const differingValues:Array<{measure:string;values:Array<{sourceId:number;value:string}>}>=[]; 
 // Heuristic flags, not contradictions: measurements may describe different variants or conditions.
 for(const measure of measures){const rows=sources.flatMap((s,i)=>[...s.excerpt.matchAll(measure.re)].slice(0,2).map(m=>({sourceId:i+1,value:m[1]+' '+m[2].toLowerCase().replace(/^(?:hrs?|hours?)$/,'hours'),host:origin(s.uri)})));
  if(new Set(rows.map(r=>r.host)).size>1&&new Set(rows.map(r=>r.value)).size>1&&new Set(rows.map(r=>r.value.split(' ')[1])).size===1)differingValues.push({measure:measure.name,values:rows.map(({sourceId,value})=>({sourceId,value})).slice(0,6)});
 }
 const summary= sources.length? sources.length+' readable excerpts across '+domains+' distinct host'+(domains===1?'':'s')+'; '+dated+' publisher-declared dates, '+(sources.length-dated)+' undated. Host diversity does not prove independence.':'No readable source evidence; factual and current claims remain unverified.';
 const cautions=[...(domains===1?['Only one source host; cross-check important claims independently.']:[]),...(dated<sources.length?['Undated pages do not establish recency.']:[]),...(futureYears.length?['Future-year topic: current pages are context, not proof of future releases; '+(futureMentioned?'a year mention alone is not confirmation.':'the requested year is absent from retained excerpts.')]:[]),...(differingValues.length?['Different reported measurements may reflect variants, dates or conditions. Compare the exact passages; do not average or choose a winner without evidence.']:[])];
 return {summary,domains,dated,counts,futureYears,futureMentioned,differingValues,cautions};
}
