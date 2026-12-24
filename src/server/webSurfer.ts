import {retailCatalogueLeads,extractRetailProductLinks} from './retailCatalogue';
import {rssRobotsAllows} from './rssFeed';
import {declaredPublicationDate} from './researchQuality';
import {extractSourceImageLeads,type SourceImageLead} from './sourceImageLeads';
import { rankSearchResults } from './researchSources';
import { compactDiscoveryQuery, normalizeDiscoveryTopic, primaryCatalogLeads } from './discoveryQueries';
import { validatePublicHttpUrl } from './urlSafety';

export interface WebSearchResult {
  title: string;
  url: string;
  snippet: string;
  source: 'duckduckgo' | 'wikipedia' | 'searxng' | 'tavily' | 'gdelt' | 'primary_catalog' | 'retail_catalog' | 'user_url';
}

export interface CrawledWebPage {
  title: string;
  url: string;
  domain: string;
  snippet: string;
  content: string;
  wordCount: number;
  fetchedOk: boolean;
  diagnostic?: string;
  requestedUrl?: string;
  imageLeads?:SourceImageLead[];
  publishedAt?:string;
  retrievedAt?:string;
  catalogueLinks?:Array<{title:string;url:string}>;
}

export interface DiscoverySession { stopped:Set<string>; diagnostics:SearchDiagnostic[] }
export const createDiscoverySession=():DiscoverySession=>({stopped:new Set(),diagnostics:[]});
export type ProviderStatus='results'|'empty'|'blocked'|'unavailable';
export interface SearchDiagnostic {provider:string;query:string;status:ProviderStatus;count:number;detail:string}
interface ProviderResult {results:WebSearchResult[];status:ProviderStatus;detail:string}
const providerResult=(results:WebSearchResult[],detail?:string):ProviderResult=>({results,status:results.length?'results':'empty',detail:detail|| (results.length?'Result candidates returned':'No matching results')});
const providerError=(status:ProviderStatus,detail:string):ProviderResult=>({results:[],status,detail});
const httpError=(status:number)=>providerError([202,401,403,429].includes(status)?'blocked':'unavailable',`HTTP ${status}${[202,401,403,429].includes(status)?'; provider refused/rate-limited request':''}`);
const networkError=(e:unknown)=>providerError('unavailable',e instanceof Error&&/abort|timeout/i.test(e.name)?'Request timed out':'Network request failed');

export interface WebSurfReport {
  query: string;
  results: WebSearchResult[];
  pages: CrawledWebPage[];
  sources: Array<{ title: string; uri: string }>;
  providerUsed: string;
  searchDiagnostics?:SearchDiagnostic[];
  candidateCount?:number;
  relevantCandidateCount?:number;
}

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const MAX_HTML_BYTES = 450_000;
const MAX_PAGE_TEXT_CHARS = 16000;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num);
      return Number.isFinite(code) && code >= 32 && code < 65535 ? String.fromCharCode(code) : ' ';
    });
}

/**
 * Extracts clean, human-readable main text and title from raw HTML.
 */
export function extractReadableTextFromHtml(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : '';

  // A raw HTML landmark can contain only an unrelated card or scripts. Choose
  // by cleaned visible text; prefer main content over incidental nested articles.
  const bodyMatch = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const articleMatches = [...html.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi)];
  function clean(target: string) {
  target = target
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<header[\s\S]*?<\/header>/gi, ' ')
    .replace(/<aside[\s\S]*?<\/aside>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(p|div|h1|h2|h3|h4|li|tr|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  const cleaned = decodeHtmlEntities(target)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

  return cleaned;
  }
  const main = clean(mainMatch?.[1] || '');
  const article = articleMatches.map(m=>clean(m[1])).sort((a,b)=>b.length-a.length)[0] || '';
  const body = clean(bodyMatch?.[1] || html);
  const chosen = main.length >= 140 && main.length >= article.length * 1.2 ? main : article.length >= 140 ? article : main.length >= 140 ? main : body;
  return { title, text: chosen.slice(0, MAX_PAGE_TEXT_CHARS) };
}

/**
 * Parses DuckDuckGo HTML search results without requiring any API key.
 */
export function parseDuckDuckGoHtml(html: string): WebSearchResult[] {
  const results: WebSearchResult[] = [];
  const seen = new Set<string>();

  // Match result links: <a rel="nofollow" class="result__a" href="...">Title</a>
  const linkRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  const snippetRegex = /<(?:a|div)[^>]*class=["'][^"']*result__snippet[^"']*["'][^>]*>([\s\S]*?)<\/(?:a|div)>/gi;

  const snippets: string[] = [];
  let sMatch: RegExpExecArray | null;
  while ((sMatch = snippetRegex.exec(html)) !== null) {
    snippets.push(decodeHtmlEntities(sMatch[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()));
  }

  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = linkRegex.exec(html)) !== null) {
    const attributes=match[1];
    if(!/\bclass=["'][^"']*\bresult__a\b[^"']*["']/i.test(attributes))continue;
    const href=attributes.match(/\bhref=["']([^"']+)["']/i)?.[1];if(!href)continue;
    let rawHref = decodeHtmlEntities(href.trim());
    const rawTitle = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

    // Unwrap DuckDuckGo uddg redirect URL if present
    if (rawHref.includes('uddg=')) {
      try {
        const ddgUrl = new URL(rawHref.startsWith('//') ? `https:${rawHref}` : rawHref, 'https://duckduckgo.com');
        const unwrapped = ddgUrl.searchParams.get('uddg');
        if (unwrapped) rawHref = unwrapped;
      } catch (error) { console.error('Error in webSurfer:', error);
        // ignore unwrap errors
      }
    } else if (rawHref.startsWith('//')) {
      rawHref = `https:${rawHref}`;
    }

    try {
      const valid = validatePublicHttpUrl(rawHref);
      if (!seen.has(valid.href) && rawTitle) {
        seen.add(valid.href);
        results.push({
          title: rawTitle,
          url: valid.href,
          snippet: snippets[idx] || '',
          source: 'duckduckgo',
        });
      }
    } catch {
      // Skip non-public or malformed URLs
    }
    idx += 1;
    if (results.length >= 8) break;
  }

  return results;
}

/**
 * Optional Tavily API search (if TAVILY_API_KEY is configured in .env)
 */
async function searchViaTavily(query: string, maxResults: number): Promise<ProviderResult> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if(!apiKey)return providerError('unavailable','Not configured');
  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        query,
        search_depth: 'basic',
        max_results: maxResults,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok || res.status===202) return httpError(res.status);
    const data: any = await res.json();
    if (!Array.isArray(data?.results)) return providerError('unavailable','Unexpected response format');
    const out: WebSearchResult[] = [];
    for (const r of data.results) {
      try {
        const u = validatePublicHttpUrl(r.url);
        out.push({
          title: String(r.title || u.hostname),
          url: u.href,
          snippet: String(r.content || '').slice(0, 400),
          source: 'tavily',
        });
      } catch (error) { console.error('Error in webSurfer:', error);
        // skip
      }
    }
    return providerResult(out);
  } catch(error) {
    return networkError(error);
  }
}

/**
 * Optional local/self-hosted SearXNG search (if SEARXNG_URL is configured in .env)
 */
async function searchViaSearxng(query: string, maxResults: number): Promise<ProviderResult> {
  const base = process.env.SEARXNG_URL?.trim();
  if(!base)return providerError('unavailable','Not configured');
  try {
    const endpoint = new URL('/search', base);
    endpoint.searchParams.set('q', query);
    endpoint.searchParams.set('format', 'json');
    const res = await fetch(endpoint.href, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok || res.status===202) return httpError(res.status);
    const data: any = await res.json();
    if (!Array.isArray(data?.results)) return providerError('unavailable','Unexpected response format');
    const out: WebSearchResult[] = [];
    for (const r of data.results.slice(0, maxResults)) {
      try {
        const u = validatePublicHttpUrl(r.url);
        out.push({
          title: String(r.title || u.hostname),
          url: u.href,
          snippet: String(r.content || '').slice(0, 400),
          source: 'searxng',
        });
      } catch (error) { console.error('Error in webSurfer:', error);
        // skip
      }
    }
    return providerResult(out);
  } catch(error) {
    return networkError(error);
  }
}

/**
 * Zero-key live DuckDuckGo web search
 */
async function searchViaDuckDuckGo(query: string): Promise<ProviderResult> {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok || res.status===202) return httpError(res.status);
    const html = await res.text();
    if(/anomaly-modal|challenge-form|verify (?:that )?you are human|captcha/i.test(html))return providerError('blocked','Access challenge; provider stopped for this run');
    const results=parseDuckDuckGoHtml(html);
    if(!results.length&&!/no-results|no results found/i.test(html))return providerError('unavailable','No recognized search-results markup');
    return providerResult(results);
  } catch(error) {
    return networkError(error);
  }
}

/**
 * Zero-key Wikipedia REST/Search fallback for factual & explainer topics
 */
async function searchViaWikipedia(query: string, limit = 3): Promise<ProviderResult> {
  try {
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query
    )}&srlimit=${limit}&format=json&origin=*`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'BriefToPageResearch/1.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok || res.status===202) return httpError(res.status);
    const data: any = await res.json();
    const items = data?.query?.search;
    if (!Array.isArray(items)) return providerError('unavailable','Unexpected Wikipedia response');
    return providerResult(items.map((item: any) => ({
      title: String(item.title || ''),
      url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(item.title || '').replace(/ /g, '_'))}`,
      snippet: decodeHtmlEntities(String(item.snippet || '').replace(/<[^>]+>/g, '')),
      source: 'wikipedia' as const,
    })));
  } catch(error) {
    return networkError(error);
  }
}

/** Documented no-key GDELT DOC API. News discovery leads only, not product facts. */
async function searchViaGdelt(query:string):Promise<ProviderResult>{
 const words=compactDiscoveryQuery(query).match(/[\p{L}\p{N}]+/gu)||[];
 if(words.length<2)return providerResult([],'Topic too broad for news discovery');
 const url=new URL('https://api.gdeltproject.org/api/v2/doc/doc');
 url.searchParams.set('query',words.slice(0,6).join(' '));url.searchParams.set('mode','ArtList');url.searchParams.set('format','json');url.searchParams.set('timespan','3months');url.searchParams.set('sort','HybridRel');url.searchParams.set('maxrecords','10');
 try{const res=await fetch(url.href,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(9000),redirect:'error'});if(!res.ok||res.status===202)return httpError(res.status);const data=await res.json().catch(()=>null);if(!Array.isArray(data?.articles))return providerError('unavailable','Unexpected GDELT response');const results:WebSearchResult[]=[];for(const item of data.articles.slice(0,10)){try{const u=validatePublicHttpUrl(item.url);const title=String(item.title||'').trim().slice(0,240);if(title)results.push({title,url:u.href,snippet:'',source:'gdelt'});}catch{/* invalid candidate */}}return providerResult(results);
 }catch(error){return networkError(error);}
}

/**
 * Reads Wikipedia pages via MediaWiki's official plaintext extract API (avoids 403 HTML bot blocks).
 */
async function fetchWikipediaExtract(validUrl: URL): Promise<CrawledWebPage | null> {
  const host = validUrl.hostname.toLowerCase();
  if (!host.endsWith('.wikipedia.org') || !validUrl.pathname.startsWith('/wiki/')) {
    return null;
  }
  let slug: string;
  try { slug = decodeURIComponent(validUrl.pathname.slice('/wiki/'.length)).replace(/_/g, ' ').trim(); }
  catch { return null; }
  if (!slug || slug.includes(':')) return null;

  try {
    const apiUrl = new URL(`https://${host}/w/api.php`);
    apiUrl.searchParams.set('action', 'query');
    apiUrl.searchParams.set('prop', 'extracts');
    apiUrl.searchParams.set('explaintext', '1');
    apiUrl.searchParams.set('exchars', String(MAX_PAGE_TEXT_CHARS));
    apiUrl.searchParams.set('redirects', '1');
    apiUrl.searchParams.set('titles', slug);
    apiUrl.searchParams.set('format', 'json');

    const res = await fetch(apiUrl.href, {
      headers: {
        'User-Agent': 'BriefToPageResearch/1.0 (https://example.com)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const pagesObj = data?.query?.pages || {};
    const firstKey = Object.keys(pagesObj)[0];
    const page = firstKey ? pagesObj[firstKey] : null;
    const text = String(page?.extract || '').trim();
    if (!text || text.length < 80) return null;

    const title = String(page?.title || slug).trim();
    const cleanText = text.replace(/\n{3,}/g, '\n\n').slice(0, MAX_PAGE_TEXT_CHARS);
    return {
      title,
      url: validUrl.href,
      domain: host.replace(/^www\./, ''),
      snippet: cleanText.slice(0, 260),
      content: cleanText,
      wordCount: cleanText.split(/\s+/).filter(Boolean).length,
      fetchedOk: true, retrievedAt:new Date().toISOString().slice(0,10),
    };
  } catch (error) { console.error('Error in webSurfer:', error);
    return null;
  }
}

/**
 * Safely fetches a single public web page with redirect validation and size caps.
 */
export async function fetchPublicWebPage(rawUrl: string, fallbackTitle = '', fallbackSnippet = '', retailTopic?:string): Promise<CrawledWebPage> {
  const validUrl = validatePublicHttpUrl(rawUrl);

  // Fast, reliable path for Wikipedia articles via official MediaWiki extract API
  const wikiPage = await fetchWikipediaExtract(validUrl);
  if (wikiPage) {
    return {...wikiPage,requestedUrl:validUrl.href,diagnostic:'Readable Wikipedia extract'};
  }

  try {
    const signal = AbortSignal.timeout(9000);
    let current = validUrl;
    let res: Response;
    let robotsPolicy:string|undefined;
    if(retailTopic){
      // No alternate endpoint, credential or challenge handling for these sites.
      const robots=await fetch(new URL('/robots.txt',validUrl.origin).href,{headers:{'User-Agent':'BriefToPage','Accept':'text/plain'},redirect:'manual',signal});
      if(robots.status===200&&/^text\/plain(?:;|$)/i.test(robots.headers.get('content-type')||'')){
        const length=Number(robots.headers.get('content-length')||0);if(length>128000)throw Error('Robots policy too large');
        const reader=robots.body?.getReader();if(!reader)throw Error('Robots policy unavailable');const decoder=new TextDecoder();let body='',received=0;try{for(;;){const {done,value}=await reader.read();if(done)break;received+=value.byteLength;if(received>128000)throw Error('Robots policy too large');body+=decoder.decode(value,{stream:true});}body+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}robotsPolicy=body;
      }else if(![404,410].includes(robots.status)){await robots.body?.cancel().catch(()=>{});throw Error('Publisher robots policy unavailable or declined access');}
      if(robotsPolicy!==undefined&&!rssRobotsAllows(robotsPolicy,current.pathname+current.search))throw Error('Publisher robots policy disallows catalogue path');
    }
    for (let hops = 0; ; hops++) {
      res = await fetch(current.href, {
        headers: {
          'User-Agent': retailTopic?'BriefToPage':USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        redirect: 'manual',
        signal,
      });
      if (![301, 302, 303, 307, 308].includes(res.status)) break;
      const location = res.headers.get('location');
      await res.body?.cancel().catch(() => {});
      if (!location || hops >= 4) throw new Error('Invalid or excessive redirects');
      current = validatePublicHttpUrl(new URL(location, current).href);
      if(retailTopic&&(current.origin!==validUrl.origin||robotsPolicy!==undefined&&!rssRobotsAllows(robotsPolicy,current.pathname+current.search)))throw Error('Catalogue redirect outside permitted public path');
    }

    if (!res.ok) {
      return {
        title: fallbackTitle || validUrl.hostname,
        url: validUrl.href,
        domain: validUrl.hostname.replace(/^www\./, ''),
        snippet: fallbackSnippet,
        content: fallbackSnippet,
        wordCount: fallbackSnippet.split(/\s+/).filter(Boolean).length,
        fetchedOk: false, requestedUrl:validUrl.href, diagnostic:`HTTP ${res.status}; page unavailable`,
      };
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/html') && !contentType.includes('text/plain') && !contentType.includes('application/xhtml')) {
      return {
        title: fallbackTitle || validUrl.hostname,
        url: validUrl.href,
        domain: validUrl.hostname.replace(/^www\./, ''),
        snippet: fallbackSnippet,
        content: fallbackSnippet,
        wordCount: fallbackSnippet.split(/\s+/).filter(Boolean).length,
        fetchedOk: false, requestedUrl:validUrl.href, diagnostic:'Unsupported page type; link retained for review',
      };
    }

    // Stream read with byte cap so huge pages never exhaust memory
    const reader = res.body?.getReader();
    let html = '';
    if (reader) {
      const decoder = new TextDecoder('utf-8', { fatal: false });
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        received += value.byteLength;
        html += decoder.decode(value, { stream: true });
        if (received >= MAX_HTML_BYTES) {
          await reader.cancel().catch(() => {});
          break;
        }
      }
    } else {
      html = (await res.text()).slice(0, MAX_HTML_BYTES);
    }

    const extracted = extractReadableTextFromHtml(html);
    const blocked = /^(?:just a moment|access denied|robot check|attention required|captcha|403 forbidden|404 not found)/i.test(extracted.title) ||
      /verify (?:you are|you're) (?:a )?human|enter the characters you see below|enable javascript and cookies to continue/i.test(extracted.text.slice(0, 700));
    const readable = !blocked && extracted.text.length > 140;
    const content = readable ? extracted.text : fallbackSnippet;
    return {
      title: extracted.title || fallbackTitle || validUrl.hostname,
      url: current.href,
      domain: current.hostname.replace(/^www\./, ''),
      snippet: fallbackSnippet || content.slice(0, 240),
      content,
      wordCount: content.split(/\s+/).filter(Boolean).length,
      imageLeads:readable?extractSourceImageLeads({title:extracted.title||fallbackTitle||current.hostname,uri:current.href},extracted.title||fallbackTitle||current.hostname,{url:current.href,html}):[],
      ...(readable?{publishedAt:declaredPublicationDate(html),retrievedAt:new Date().toISOString().slice(0,10),...(retailTopic?{catalogueLinks:extractRetailProductLinks(html,current.href,retailTopic)}:{})}:{}),
      fetchedOk: readable, requestedUrl:validUrl.href, diagnostic: blocked ? 'Access challenge; page not read' : readable ? 'Readable text retrieved' : 'Not enough visible text (page may require JavaScript)',
    };
  } catch (error) {
    return {
      title: fallbackTitle || validUrl.hostname,
      url: validUrl.href,
      domain: validUrl.hostname.replace(/^www\./, ''),
      snippet: fallbackSnippet,
      content: fallbackSnippet,
      wordCount: fallbackSnippet.split(/\s+/).filter(Boolean).length,
      fetchedOk: false, requestedUrl:validUrl.href, diagnostic:error instanceof Error&&/robots policy/i.test(error.message)?'Publisher robots policy unavailable or disallows path; not read':error instanceof Error && /redirect|private|local network/i.test(error.message) ? 'Unsafe or excessive redirect; not followed' : error instanceof Error && /timeout|abort/i.test(error.name) ? 'Page request timed out' : 'Network request failed',
    };
  }
}

/**
 * Full live Internet Surfing pipeline:
 * 1. Searches the live web (Tavily / SearXNG / DuckDuckGo + Wikipedia supplement).
 * 2. Reads user-provided reference URLs (if any) + top live search results in parallel.
 * 3. Returns clean grounded excerpts and clickable source citations usable by BOTH LM Studio & Gemini.
 */
export async function surfWebForTopic(
  query: string,
  options: { maxPages?: number; referenceUrls?: string[] } = {}
): Promise<WebSurfReport> {
  return surfWebMultiQuery([query], { ...options, maxPages: options.maxPages ?? 4 });
}

export interface MultiQuerySurfReport extends WebSurfReport {
  queriesExecuted: string[];
  browseLog: string[];
}

/**
 * Multi-query autonomous web surfer designed to act as the "web browser" for offline local AI models
 * (Qwen on LM Studio, Ollama, etc.). Runs 1-3 targeted queries, deduplicates the best live pages,
 * reads them safely in parallel, and records a transparent browsing trace.
 */
export async function surfWebMultiQuery(
  queries: string[],
  options: { maxPages?: number; referenceUrls?: string[]; topic?: string; session?:DiscoverySession; skipOpenFallback?:boolean; publicOnly?:boolean; region?:string } = {}
): Promise<MultiQuerySurfReport> {
  const cleanQueries = Array.from(
    new Set(
      (queries || [])
        .map((q) => String(q || '').trim())
        .filter((q) => q.length >= 2)
    )
  ).slice(0, 3);

  const primaryQuery = cleanQueries[0] || '';
  if (!primaryQuery) {
    return {
      query: '',
      queriesExecuted: [],
      browseLog: ['No search queries provided.'],
      results: [],
      pages: [],
      sources: [],
      providerUsed: 'none',
    };
  }

  const maxPages = Math.max(1, Math.min(options.maxPages ?? 5, 8));
  const browseLog: string[] = [];

  // Search in bounded provider stages. A challenge or rate-limit stops that
  // provider for the rest of this run, rather than trying alternate endpoints.
  const session=options.session||createDiscoverySession();
  const diagnostics:SearchDiagnostic[]=session.diagnostics;
  const allResults:WebSearchResult[]=[];const seenUrls=new Set<string>();const usedBackends=new Set<string>();
  const stopped=session.stopped;
  const add=async(provider:string,query:string,run:()=>Promise<ProviderResult>)=>{
    if(stopped.has(provider))return;
    const result=await run();diagnostics.push({provider,query,status:result.status,count:result.results.length,detail:result.detail});
    browseLog.push(`${provider}: ${result.status} (${result.results.length}) — ${result.detail}; query: ${query}`);
    if(result.status==='blocked'||result.status==='unavailable')stopped.add(provider);
    if(result.results.length)usedBackends.add(provider);
    for(const item of result.results){if(!seenUrls.has(item.url)){seenUrls.add(item.url);allResults.push(item);}}
  };
  const topic=normalizeDiscoveryTopic(options.topic||primaryQuery);
  const rankedCount=()=>rankSearchResults(topic,allResults).length;
  for(const q of cleanQueries){
    browseLog.push(`Searched web for: "${q}"`);
    if(!options.publicOnly&&process.env.TAVILY_API_KEY)await add('tavily',q,()=>searchViaTavily(q,5));
    if(rankedCount()<3&&!options.publicOnly&&process.env.SEARXNG_URL)await add('searxng',q,()=>searchViaSearxng(q,5));
    if(rankedCount()<3)await add('duckduckgo',q,()=>searchViaDuckDuckGo(q));
    if(rankedCount()>=4)break;
    if(stopped.has('duckduckgo')&&(options.publicOnly||!process.env.TAVILY_API_KEY||stopped.has('tavily'))&&(options.publicOnly||!process.env.SEARXNG_URL||stopped.has('searxng')))break;
  }
  if(rankedCount()<3&&!options.skipOpenFallback){
    const broad=compactDiscoveryQuery(topic);
    // Independent open APIs. A news query is not assumed to cover merchants;
    // general Wikipedia context is not proof of future availability.
    await Promise.all([add('gdelt',broad,()=>searchViaGdelt(broad)),add('wikipedia',broad,()=>searchViaWikipedia(broad,4))]);
  }
  if(rankedCount()<3&&!options.skipOpenFallback){
    const catalogue=primaryCatalogLeads(topic);
    if(catalogue.length){
      await add('primary_catalog',topic,async()=>providerResult(catalogue.map(c=>({...c,source:'primary_catalog',snippet:'Current manufacturer catalogue; no future availability assertion.'})),'Scoped official manufacturer URL leads; verify current content and dates'));
    }
  }
  const retail=!options.skipOpenFallback?retailCatalogueLeads(topic,options.region):[];
  if(retail.length){
    await add('retail_catalog',topic,async()=>providerResult(retail.map(c=>({...c,source:'retail_catalog',snippet:'India public retailer catalogue for headphones; listing leads only, no price verification.'})),retail.some(c=>c.marketAssumption)?'Bare budget: India/INR catalogue leads as a disclosed working assumption; verify actual market and price.':'Scoped documented India retailer catalogue leads; verify content and prices.'));
  }
  const relevantCandidateCount=rankedCount();
  browseLog.push(`Found ${allResults.length} unique candidates; ${relevantCandidateCount} matched topic terms before reading. ${allResults.length-relevantCandidateCount} excluded.`);

  // Prepend bounded explicit references, while leaving capacity for search results.
  const userEntries: WebSearchResult[] = [];
  for (const raw of (options.referenceUrls || []).slice(0, 6)) {
    try {
      const u = validatePublicHttpUrl(raw);
      userEntries.push({
        title: u.hostname,
        url: u.href,
        snippet: 'Pinned browser source',
        source: 'user_url',
      });
    } catch (err: any) { console.error('Error in webSurfer:', err);
      browseLog.push('Rejected an invalid or private reference URL.');
    }
  }

  const ranked = rankSearchResults(topic, allResults);
  const directCatalogue=ranked.filter(r=>r.source==='retail_catalog').slice(0,2);
  const prioritized=[...directCatalogue,...ranked.filter(r=>!directCatalogue.some(d=>d.url===r.url))];
  const toCrawl: WebSearchResult[] = [];
  const seenCrawl = new Set<string>();
  for (const item of [...userEntries, ...prioritized]) {
    if (!seenCrawl.has(item.url)) {
      seenCrawl.add(item.url);
      toCrawl.push(item);
    }
    if (toCrawl.length >= Math.min(8, Math.max(maxPages, userEntries.length+2))) break;
  }

  // Open & read each selected web page in parallel
  const attempts = await Promise.allSettled(
    toCrawl.map((item) => fetchPublicWebPage(item.url, item.title, item.snippet,item.source==='retail_catalog'?topic:undefined))
  );
  const pages = attempts.flatMap(attempt => attempt.status === 'fulfilled' ? [attempt.value] : []);
  const related=pages.filter(p=>p.fetchedOk).flatMap(p=>p.catalogueLinks||[]);
  const productLeads=[...new Map(related.filter(p=>!seenCrawl.has(p.url)).map(p=>[p.url,p])).values()].slice(0,4);
  if(retail.length){
    diagnostics.push({provider:'retail_catalog_read',query:topic,status:productLeads.length?'results':pages.some(p=>retail.some(r=>r.url===p.requestedUrl)&&p.fetchedOk)?'empty':'unavailable',count:productLeads.length,detail:productLeads.length?'Exact product URLs extracted from readable public catalogue anchors; attempting full product pages.':'No readable catalogue product links; no model-generated URLs or price/availability claims.'});
    browseLog.push('Retail catalogue: '+productLeads.length+' actual product page links retained (not verified details).');
    const reads=await Promise.allSettled(productLeads.map(item=>fetchPublicWebPage(item.url,item.title,'Observed public catalogue link',topic)));
    pages.push(...reads.flatMap(r=>r.status==='fulfilled'?[r.value]:[]));
    allResults.push(...productLeads.map(p=>({...p,snippet:'Observed public catalogue product link; price not verified.',source:'retail_catalog' as const})));
  }

  for (const p of pages) browseLog.push(`${p.requestedUrl || p.url}: ${p.diagnostic || (p.fetchedOk ? 'Readable text retrieved' : 'Page unavailable')}`);
  const okCount = pages.filter((p) => p.fetchedOk).length;
  const totalWords = pages.filter(p => p.fetchedOk).reduce((acc, p) => acc + (p.wordCount || 0), 0);
  browseLog.push(`Opened ${pages.length} web pages (${okCount} full articles extracted · ~${totalWords.toLocaleString()} words read).`);

  const sourcesMap = new Map<string, { title: string; uri: string }>();
  for (const p of pages) {
    if (p.fetchedOk) sourcesMap.set(p.url, { title: p.title || p.domain, uri: p.url });
  }

  return {
    query: primaryQuery,
    queriesExecuted: cleanQueries,
    browseLog,
    results: [...new Map([...allResults.filter(r=>r.source==='retail_catalog'&&productLeads.some(p=>p.url===r.url)),...allResults].map(r=>[r.url,r])).values()].slice(0,12),
    pages,
    sources: Array.from(sourcesMap.values()).slice(0, 12),
    searchDiagnostics:diagnostics,candidateCount:allResults.length,relevantCandidateCount,
    providerUsed: [...(userEntries.length ? ['references'] : []), ...usedBackends].join(' + ') || 'none',
  };
}

