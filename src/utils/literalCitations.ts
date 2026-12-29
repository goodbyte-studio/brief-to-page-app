import type {ArticleData} from '../types';
import {safePublicationLink} from './seoSuite';

/** These markers may be author-written inline citations. Never rewrite them. */
export function affectedLiteralCitationNumbers(article:ArticleData,proposed:NonNullable<ArticleData['sources']>):number[]{
 const old=article.sources||[];
 const text=[article.title,...article.sections.flatMap(s=>[s.heading||'',s.body||''])].join('\n');
 const numbers=new Set<number>();
 // Accept a bracket containing only comma-separated source positions (1–12).
 // Skip inline/reference Markdown-link labels and malformed or out-of-range groups.
 for(const match of text.matchAll(/(?<!\[|\])\[[ \t]*((?:1[0-2]|[1-9])(?:[ \t]*,[ \t]*(?:1[0-2]|[1-9]))*)[ \t]*\](?!\(|\[|\])/g)){
  for(const raw of match[1].split(',')){
   const n=Number(raw.trim()),uri=safePublicationLink(old[n-1]?.uri);
   if(uri&&uri!==safePublicationLink(proposed[n-1]?.uri))numbers.add(n);
  }
 }
 return [...numbers].sort((a,b)=>a-b);
}
