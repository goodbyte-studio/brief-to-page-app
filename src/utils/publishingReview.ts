import type { ArticleData, Section } from '../types';
import { countArticleWords } from './articleQuality';
import { localPublicationReview } from './publicationExtras';
import { buildAndValidateArticleSchema, extractArticleMetrics } from './seoSuite';
import { slugify } from './markdown';

export interface PublishingReviewOptions {
  /** Preserve original punctuation unless an author explicitly requests a cleanup. */
  punctuation?: 'preserve' | 'replace-em-dash';
  /** Remove only exact standalone assistant scaffolding, never arbitrary prose. */
  removeBoilerplate?: boolean;
}
export interface PublishingReviewResult {
  article: ArticleData;
  changes: string[];
  checks: ReturnType<typeof localPublicationReview>['checks'];
  schema: ReturnType<typeof buildAndValidateArticleSchema>;
  metrics: ReturnType<typeof extractArticleMetrics>;
}

// Fences, quoted lines, inline code, quoted strings, links, URLs and tabular
// data stay byte-for-byte intact. Unclosed fences are also retained.
const protectedInline = /(`+[^\n`]*?`+|\[[^\]]*\]\([^\n)]*\)|https?:\/\/[^\s<>]+|www\.[^\s<>]+|“[^”\n]*”|"[^"\n]*"|‘[^’\n]*’|'[^'\n]*')/g;
const assistantLine = /^(?:Here(?:'s| is) (?:the|your) (?:finished |revised |updated )?article[.!:]?|Sure(?:!|,)? Here(?:'s| is) (?:the|your) (?:finished |revised |updated )?article[.!:]?|Let me know if you(?:'d| would) like (?:any )?(?:changes|revisions)[.!]?)$/i;

/** Only replace em dashes joining natural language words. Numeric ranges,
 * table cells, code, quotes and URL destinations are not prose to rewrite. */
export function prepareEditorialText(input: string, options: PublishingReviewOptions = {}): { text: string; replaced: number; removed: number } {
  let fence = '';
  let replaced = 0;
  let removed = 0;
  // Preserve LF/CRLF boundaries, including final newline.
  const lines = input.split(/(\r?\n)/);
  const out: string[] = [];
  for(let i=0;i<lines.length;i+=2){
    const line=lines[i];
    const separator=lines[i+1]||'';
    const mark=line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if(mark){
      if(!fence)fence=mark[1];
      else if(mark[1][0]===fence[0]&&mark[1].length>=fence.length&&line.trim()===mark[1])fence='';
      out.push(line,separator);continue;
    }
    if(fence||/^\s*>/.test(line)||/^ {4}|^\t/.test(line)||line.includes('|')){
      out.push(line,separator);continue;
    }
    // Remove only at a position where unmistakable assistant framing occurs.
    if(options.removeBoilerplate && (i===0||i>=lines.length-2) && assistantLine.test(line.trim())){
      removed++;continue;
    }
    if(options.punctuation!=='replace-em-dash'){
      out.push(line,separator);continue;
    }
    const parts=line.split(protectedInline);
    for(let j=0;j<parts.length;j+=2){
      parts[j]=parts[j].replace(/(\p{L})[ \t]*—[ \t]*(?=\p{L})/gu,(_match,letter)=>{
        replaced++;
        return letter+', ';
      });
    }
    out.push(parts.join(''),separator);
  }
  return {text:out.join(''),replaced,removed};
}

function firstUsefulSentence(article: ArticleData): string {
  for (const section of article.sections) {
    const candidates=section.type==='heading_text'?[section.body||'']:section.type==='key_takeaways'?(section.takeaways||[]):[];
    for(const candidate of candidates){
      const plain=candidate.split(/\r?\n/).find(l=>l.trim()&&!/^\s*(?:>|\`|~|[-*#]|\d+\.|Here(?:'s| is) )/i.test(l));
      if(!plain)continue;
      const text=plain.replace(/\[([^\]]+)\]\(https?:\/\/[^)]*\)/g,'$1').replace(/[*_]/g,'').trim();
      const sentence=text.match(/^.{22,180}?[.!?](?:\s|$)/)?.[0].trim();
      // Do not truncate mid-sentence or generate a new assertion.
      if(sentence)return sentence;
    }
  }
  return '';
}

/** Deterministic, local, non-mutating preparation for finished author-supplied
 * articles. No research calls, no automatic content expansion or fabricated
 * SEO estimates, no automatic deletion of original paragraphs. */
export function preparePublishingReview(original: ArticleData, options: PublishingReviewOptions = {}): PublishingReviewResult {
  const changes:string[]=[];
  let punctuationCount=0, boilerplateCount=0;
  function text(value?:string):string|undefined{
    if(typeof value!=='string')return value;
    const result=prepareEditorialText(value,options);
    punctuationCount+=result.replaced;boilerplateCount+=result.removed;
    return result.text;
  }
  const sections:Section[]=original.sections.map(section=>{
    if(section.calloutType==='quote')return section;
    return {...section,heading:text(section.heading),body:text(section.body),productVerdict:text(section.productVerdict),calloutTitle:text(section.calloutTitle),
      ...(section.takeaways?{takeaways:section.takeaways.map(t=>text(t)!)}:{}),
      ...(section.faqItems?{faqItems:section.faqItems.map(f=>({...f,question:text(f.question)!,answer:text(f.answer)!}))}:{}),
      ...(section.tutorialSteps?{tutorialSteps:section.tutorialSteps.map(st=>({...st,title:text(st.title)!,instruction:text(st.instruction)!,tip:text(st.tip)}))}:{})};
  });
  const article:ArticleData={...original,sections};
  // The title and slug may be already published; don't alter them silently.
  if(!original.slug?.trim()&&original.title.trim()){
    const slug=slugify(original.title);if(slug){article.slug=slug;changes.push('Created a slug from the supplied title.');}
  }
  if(!original.description?.trim()){
    const excerpt=firstUsefulSentence(article);
    if(excerpt){article.description=excerpt;changes.push('Used an existing sentence as the search description; review its accuracy.');}
  }
  const words=countArticleWords(article);
  if(words&&!original.readTime?.trim()){
    article.readTime=Math.max(1,Math.ceil(words/220))+' min read';
    changes.push('Estimated reading time from the supplied article.');
  }
  if(punctuationCount)changes.push('Replaced '+punctuationCount+' prose em dash'+(punctuationCount===1?'':'es')+' with commas; review the phrasing.');
  if(boilerplateCount)changes.push('Removed '+boilerplateCount+' exact standalone assistant framing line(s).');
  const review=localPublicationReview(article);
  if(review.updates.affiliateDisclosure===true&&!article.affiliateDisclosure){
    article.affiliateDisclosure=true;changes.push('Added an affiliate disclosure because an affiliate tag was supplied.');
  }
  const checks=localPublicationReview(article).checks.map(check=>check.label==='Claims and editorial review'&&article.publicationOrigin!=='supplied'
    ? {label:check.label,ok:false,detail:'Review factual claims against your supplied sources. No automated fact verification or template-driven FAQ/word-count requirement.'}
    : check.label==='Source evidence'?{...check,detail:'Source URLs are supplied, not independently verified in this publishing step. Check claim support.'}:check);
  return {article,changes,checks,schema:buildAndValidateArticleSchema(article),metrics:extractArticleMetrics(article)};
}
