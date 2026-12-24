import {evidenceQuality,type EvidenceQuality} from './researchQuality';
import type { CrawledWebPage, WebSearchResult } from './webSurfer';
import { validatePublicHttpUrl } from './urlSafety';

const filler = new Set(('about after all and are articles at best beginner beginners big can change choose common comparison ' +
  'does easy every explained explanation for from get getting good guide have how ideas into its latest learn look make ' +
  'most near new not now one only our over practical review right simple small some start step steps that the their them ' +
  'then these this tips top use using versus way ways what when where which why will with work would you your').split(' '));

function terms(text: string): Set<string> {
  return new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter(w => w.length >= 3 && !filler.has(w) && !/^20\d\d$/.test(w))
    .map(w => w.length > 4 ? w.replace(/s$/, '') : w));
}

function overlap(keywords: Set<string>, text: string) {
  let count = 0;
  for (const word of terms(text)) if (keywords.has(word)) count++;
  return count;
}

export function rankSearchResults(topic: string, results: WebSearchResult[]): WebSearchResult[] {
  const keywords = terms(topic);
  if (!keywords.size) return results;
  return results.map(item => {
    const titleHits = overlap(keywords, item.title);
    const snippetHits = overlap(keywords, item.snippet);
    const score = titleHits * 3 + snippetHits + (item.source !== 'wikipedia' ? 0.5 : 0);
    return { item, score };
  }).filter(({ score }) => score >= (keywords.size >= 3 ? 3 : 1))
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

// Long pages often start with a menu. Select relevant passages in reading order.
export function selectPassages(content: string, topic: string, budget: number): string {
  const keywords = terms(topic);
  const sections = content.replace(/\s*\n\s*/g, '\n')
    .split(/\n+|(?<=[.!?])\s+(?=[\p{Lu}\d])/u)
    .map(line => line.replace(/\s+/g, ' ').trim())
    .filter(line => line.length >= 28 && !/^(skip to|all rights reserved|sign (up|in)|accept (all )?cookies)/i.test(line));
  const unique = [...new Set(sections)];
  const ranked = unique.map((line, index) => ({
    line, index, score: overlap(keywords, line) + (index < 3 ? 1 : 0),
  })).sort((a, b) => b.score - a.score);
  const selected: typeof ranked = [];
  let remaining = budget;
  for (const row of ranked) {
    if (row.line.length + 1 > remaining) continue;
    selected.push(row);
    remaining -= row.line.length + 1;
  }
  return selected.sort((a, b) => a.index - b.index).map(row => row.line).join('\n') || content.slice(0, budget);
}

export interface ResearchSource extends EvidenceQuality {
  title: string;
  uri: string;
  excerpt: string;
}

export function collectEvidence(pages: CrawledWebPage[], topic: string, budget = 1800): ResearchSource[] {
  const sources = new Map<string, ResearchSource>();
  for (const p of pages) {
    if (!p?.fetchedOk || !p.content?.trim() || p.content.trim().length < 80) continue;
    let url: URL;
    try { url = validatePublicHttpUrl(p.url); } catch { continue; }
    url.hash = '';
    // Media file description pages are rights/review leads, not topical product facts.
    if(url.hostname==='commons.wikimedia.org'&&/^\/wiki\/File:/i.test(url.pathname))continue;
    const keywords=terms(topic);
    if(keywords.size && !overlap(keywords,p.title+' '+p.content))continue;
    if (sources.has(url.href)) continue;
    const excerpt = selectPassages(p.content, topic, budget);
    if (excerpt.length < 60) continue;
    sources.set(url.href, { title: (p.title || url.hostname).slice(0, 200), uri: url.href, excerpt,...evidenceQuality(url.href,p.publishedAt,p.retrievedAt) });
  }
  return [...sources.values()];
}
