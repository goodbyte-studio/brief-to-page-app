import {compactDiscoveryQuery} from './discoveryQueries';
import { validatePublicHttpUrl } from './urlSafety';

export type RecentHit = {
  title: string; url: string; date: string;
  source: 'Hacker News' | 'GDELT';
  dateBasis: 'posted' | 'indexed';
  points?: number; comments?: number;
};
export type RecentResearch = {
  days: 30;
  hits: RecentHit[];
  coverage: Array<{ source: string; status: 'ok' | 'unavailable'; count: number; detail?:string }>;
};

const cleanTitle = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 240) : '';
function publicUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try { return validatePublicHttpUrl(value).href; } catch { return null; }
}
function dated(value: unknown, now: number): string | null {
  if (typeof value !== 'string') return null;
  const compactDate = value.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, '$1-$2-$3T$4:$5:$6Z');
  const time = Date.parse(compactDate);
  return Number.isFinite(time) && time <= now && time >= now - 30*86400_000 ? new Date(time).toISOString() : null;
}
const metric = (x: unknown) => typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : undefined;

export function parseHnRecent(data: any, now: number): RecentHit[] {
  if (!Array.isArray(data?.hits)) throw Error('Invalid Hacker News response');
  return data.hits.flatMap((row: any) => {
    const title = cleanTitle(row?.title), date = dated(row?.created_at, now);
    const url = publicUrl(row?.url) || (/^\d+$/.test(String(row?.objectID || '')) ? 'https://news.ycombinator.com/item?id=' + row.objectID : null);
    return title && date && url ? [{title,url,date,source:'Hacker News' as const,dateBasis:'posted' as const,points:metric(row.points),comments:metric(row.num_comments)}] : [];
  }).sort((a: RecentHit,b: RecentHit) => ((b.points||0)+(b.comments||0))-((a.points||0)+(a.comments||0))).slice(0,6);
}
export function parseGdeltRecent(data: any, now: number): RecentHit[] {
  if (!Array.isArray(data?.articles)) throw Error('Invalid GDELT response');
  return data.articles.flatMap((row: any) => {
    const title = cleanTitle(row?.title), date = dated(row?.seendate, now), url = publicUrl(row?.url);
    return title && date && url ? [{title,url,date,source:'GDELT' as const,dateBasis:'indexed' as const}] : [];
  }).slice(0,8);
}

export async function discoverRecent(topic: string, signal?: AbortSignal, now=Date.now()): Promise<RecentResearch> {
  const query = compactDiscoveryQuery(topic).slice(0,160);
  const hn = new URL('https://hn.algolia.com/api/v1/search_by_date');
  hn.searchParams.set('query', query);
  hn.searchParams.set('tags','story');
  hn.searchParams.set('numericFilters','created_at_i>='+Math.floor((now-30*86400_000)/1000));
  hn.searchParams.set('hitsPerPage','25');
  const gdelt = new URL('https://api.gdeltproject.org/api/v2/doc/doc');
  gdelt.searchParams.set('query',query.replace(/["\r\n]/g,' ').trim());
  gdelt.searchParams.set('mode','ArtList'); gdelt.searchParams.set('format','json');
  gdelt.searchParams.set('timespan','30d'); gdelt.searchParams.set('sort','HybridRel'); gdelt.searchParams.set('maxrecords','15');
  const run = async (url: URL, parse: (data:any,now:number)=>RecentHit[]) => {
    const timeout=AbortSignal.timeout(9000);
    const response=await fetch(url.href,{signal:signal?AbortSignal.any([signal,timeout]):timeout,redirect:'error',headers:{Accept:'application/json'}});
    if(!response.ok||response.status===202) throw Error('HTTP '+response.status);
    return parse(await response.json(),now);
  };
  const results=await Promise.allSettled([run(hn,parseHnRecent),run(gdelt,parseGdeltRecent)]);
  signal?.throwIfAborted();
  const providers=['Hacker News','GDELT'];
  const coverage=results.map((result,index)=>({source:providers[index],status:result.status==='fulfilled'?'ok' as const:'unavailable' as const,count:result.status==='fulfilled'?result.value.length:0,detail:result.status==='fulfilled'?'Dated candidates returned':result.reason instanceof Error&&/^(HTTP \d+)$/.test(result.reason.message)?result.reason.message:result.reason instanceof Error&&/timeout|abort/i.test(result.reason.name)?'Request timed out':'Provider unavailable'}));
  const seen=new Set<string>(), hits:RecentHit[]=[];
  for(const result of results) if(result.status==='fulfilled') for(const item of result.value) if(!seen.has(item.url)){seen.add(item.url);hits.push(item)}
  return {days:30,hits,coverage};
}
