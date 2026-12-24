/**
 * Content-aware, data-only article presentation. No AI HTML, external calls,
 * commercial claims, synthetic offers, new ads, or source content mutations.
 * Renderers consume semantic roles/presets as allowlisted presentation hints.
 */
import type { ArticleData, ComparisonRow, Section } from '../types';

export const ARTICLE_LAYOUT_PRESETS=['comparison','buying-guide','product-review','how-to','deep-explainer','trend-editorial','standard'] as const;
export type ArticleLayoutPreset=typeof ARTICLE_LAYOUT_PRESETS[number];
export type SectionLayoutRole='prose'|'summary'|'comparison'|'product'|'procedure'|'strengths-limitations'|'callout'|'visual'|'faq'|'unknown';
export type LayoutSourceRef={id?:number;title?:string;url:string};
export interface PlannedSection {
  index:number;
  sectionId:string;
  anchor:string;
  role:SectionLayoutRole;
  heading:string;
  headingLevel:2|null;
  presentation:'reading'|'summary-card'|'scroll-table'|'product-card'|'ordered-steps'|'balanced-columns'|'note-box'|'figure'|'disclosure-list'|'plain';
  evidence:LayoutSourceRef[];
  populated:boolean;
  /** Presentation metadata only. Existing link href and its review gate stay unchanged. */
  purchaseLink?:'recorded'|'review-required'|'missing';
}
export interface AtAGlanceLayout {
  kind:'authored-summary'|'authored-comparison';
  sectionId:string;
  index:number;
  anchor:string;
  /** Existing source-linked text only. Style the original block; do not insert duplicate content. */
  items?:string[];
  /** Indexes within the existing authored comparison table. No synthetic rows or claims. */
  rowIndexes?:number[];
  evidence:LayoutSourceRef[];
}
export interface ArticleLayoutPlan {
  preset:ArticleLayoutPreset;
  requestedPreset?:ArticleLayoutPreset;
  selection:'override'|'editorial-intent'|'framework'|'content-fallback';
  reason:string;
  sections:PlannedSection[];
  atAGlance?:AtAGlanceLayout;
  responsive:{readingWidth:'standard'|'wide-table';mobileFlow:'single-column';tableOverflow:'horizontal-scroll';productCards:'stack';minimumTouchTargetPx:44;respectReducedMotion:true;headingOrder:'document-order'};
  ads:{policy:'preserve-existing-article-opt-in-and-placement';neverInsertAds:true;protectedSectionIndexes:number[]};
}

const EDITORIAL:Record<string,ArticleLayoutPreset>={
 product_roundup:'buying-guide',single_review:'product-review',comparison:'comparison',
 howto_tutorial:'how-to',explainer_guide:'deep-explainer',listicle_ideas:'deep-explainer',news_analysis:'trend-editorial'
};
const FRAMEWORK:Record<string,ArticleLayoutPreset>={
 roundup:'buying-guide',review:'product-review',versus:'comparison',howto:'how-to',
 pillar:'deep-explainer',listicle:'deep-explainer',seo_hub:'deep-explainer'
};
const isPreset=(x:unknown):x is ArticleLayoutPreset=>typeof x==='string'&&(ARTICLE_LAYOUT_PRESETS as readonly string[]).includes(x);
const text=(v:unknown)=>typeof v==='string'?v.trim():'';
const strings=(v:unknown):string[]=>Array.isArray(v)?v.filter((x):x is string=>typeof x==='string'&&Boolean(x.trim())):[];
const sane=(s:string)=>Boolean(s.trim())&&!/^(?:n\/?a|unknown|not available|not provided|to be verified|tbd|placeholder|—|-)$/i.test(s.trim());
const identity=(v:string)=>v.trim().toLowerCase().replace(/\s+/g,' ');
const PUBLIC_LINK=/^https?:$/i;
const placeholderHost=/^(?:www\.)?example\.(?:com|org|net)$/i;
function recordedUrl(v:unknown):string|undefined{
 if(typeof v!=='string'||!v.trim())return;
 try{
  const u=new URL(v.trim());
  if(!PUBLIC_LINK.test(u.protocol)||u.username||u.password||!u.hostname||placeholderHost.test(u.hostname))return;
  if(u.pathname==='/'&&!u.search&&/^(?:www\.)?(?:amazon\.[a-z.]+|flipkart\.com|ebay\.com)$/i.test(u.hostname))return;
  return v.trim(); // exact existing source/product URL, no rewriting or affiliate IDs
 }catch{return;}
}
function dedupeRefs(refs:LayoutSourceRef[]):LayoutSourceRef[]{
 const seen=new Set<string>();return refs.filter(ref=>{const url=ref.url;if(seen.has(url))return false;seen.add(url);return true;});
}
function sectionSources(article:ArticleData,section:Section):LayoutSourceRef[]{
 const refs:LayoutSourceRef[]=[];
 if(Array.isArray(section.sourceIds)&&Array.isArray(article.sources))for(const id of section.sourceIds){
   if(!Number.isInteger(id)||id<1||id>article.sources.length)continue;
   const src=article.sources[id-1];const url=recordedUrl(src?.uri);
   if(url)refs.push({id,title:text(src?.title)||undefined,url});
 }
 return dedupeRefs(refs);
}
function optionalSource(value:unknown):LayoutSourceRef[]{const url=recordedUrl(value);return url?[{url}]:[];}
function rowSubstantive(row:ComparisonRow):boolean{
 return Boolean(row&&sane(text(row.item))&&[row.bestFor,row.verdict,row.specs,row.strength,row.weakness].some(x=>sane(text(x))));
}
function meaningfulRows(section:Section):Array<{row:ComparisonRow;index:number}>{
 if(!Array.isArray(section.comparisonRows))return [];
 // Repeated product names do not constitute a meaningful comparison.
 const seen=new Set<string>();
 return section.comparisonRows.flatMap((row,index)=>{if(!rowSubstantive(row))return [];const key=identity(row.item);if(seen.has(key))return [];seen.add(key);return [{row,index}];});
}
function actualProduct(s:Section):boolean{
 return s.type==='product_pick'&&sane(text(s.productName))&&(
  sane(text(s.productVerdict))||strings(s.productPros).some(sane)||strings(s.productCons).some(sane)||Boolean(recordedUrl(s.productUrl))
 );
}
function actualSteps(s:Section):number{
 if(!Array.isArray(s.tutorialSteps))return 0;
 return s.tutorialSteps.filter(x=>x&&sane(text(x.title))&&sane(text(x.instruction))).length;
}
function actualProse(s:Section):boolean{return s.type==='heading_text'&&sane(text(s.body));}
function summaryItems(s:Section):string[]{return strings(s.takeaways).filter(sane);}
function validFAQ(s:Section):boolean{return Array.isArray(s.faqItems)&&s.faqItems.some(f=>f&&sane(text(f.question))&&sane(text(f.answer)));}

interface ContentSignals{products:number;comparisons:boolean;steps:boolean;prose:number;balanced:boolean}
function signals(sections:Section[]):ContentSignals{
 const products=new Set(sections.filter(actualProduct).map(s=>identity(s.productName!))).size;
 return {products,comparisons:sections.some(s=>s.type==='comparison_table'&&meaningfulRows(s).length>=2),
 steps:sections.some(s=>s.type==='how_to_steps'&&actualSteps(s)>=2),prose:sections.filter(actualProse).length,
 balanced:sections.some(s=>s.type==='pros_cons'&&strings(s.prosList).some(sane)&&strings(s.consList).some(sane))};
}
function compatible(preset:ArticleLayoutPreset,content:ContentSignals):boolean{
 switch(preset){
 case 'buying-guide':return content.products>=2;
 case 'comparison':return content.comparisons||content.products>=2;
 case 'product-review':return content.products===1||(content.balanced&&content.prose>0);
 case 'how-to':return content.steps;
 case 'deep-explainer':return content.prose>0;
 case 'trend-editorial':return content.prose>0;
 case 'standard':return true;
 }
}
function fallback(content:ContentSignals):ArticleLayoutPreset{
 if(content.products>=2)return 'buying-guide';
 if(content.comparisons)return 'comparison';
 if(content.steps)return 'how-to';
 if(content.products===1)return 'product-review';
 if(content.prose>=2)return 'deep-explainer';
 return 'standard';
}
function sectionRole(s:Section):SectionLayoutRole{
 switch(s.type){
 case 'heading_text':return 'prose';case 'key_takeaways':return 'summary';case 'comparison_table':return 'comparison';
 case 'product_pick':return 'product';case 'how_to_steps':return 'procedure';case 'pros_cons':return 'strengths-limitations';
 case 'callout':return 'callout';case 'image_caption':return 'visual';case 'faq':return 'faq';default:return 'unknown';
 }
}
const PRESENTATION:Record<SectionLayoutRole,PlannedSection['presentation']>={
 prose:'reading',summary:'summary-card',comparison:'scroll-table',product:'product-card',procedure:'ordered-steps',
 'strengths-limitations':'balanced-columns',callout:'note-box',visual:'figure',faq:'disclosure-list',unknown:'plain'
};
const GENERIC_HEADING:Partial<Record<SectionLayoutRole,string>>={
 summary:'Key takeaways',comparison:'Comparison',product:'Product details',procedure:'Steps',
 'strengths-limitations':'Strengths and limitations',callout:'Note',faq:'Frequently asked questions'
};
function sectionPopulated(s:Section,role:SectionLayoutRole):boolean{
 switch(role){
 case 'prose':return actualProse(s);
 case 'summary':return summaryItems(s).length>0;
 case 'comparison':return meaningfulRows(s).length>0;
 case 'product':return actualProduct(s);
 case 'procedure':return actualSteps(s)>0;
 case 'strengths-limitations':return strings(s.prosList).some(sane)||strings(s.consList).some(sane);
 case 'callout':return sane(text(s.body));
 case 'visual':return sane(text(s.imageUrl));
 case 'faq':return validFAQ(s);
 default:return Boolean(text(s.body));
 }
}
function evidenceFor(article:ArticleData,s:Section):LayoutSourceRef[]{
 const common=sectionSources(article,s);
 if(s.type==='product_pick')return dedupeRefs([...common,...optionalSource(s.productSourceUrl)]);
 if(s.type==='comparison_table')return dedupeRefs([...common,...(s.comparisonRows||[]).flatMap(row=>optionalSource(row?.sourceUrl))]);
 return common;
}
const AD_HEADING_PROTECTED=/^(?:intro(?:duction)?|overview|the short answer|at a glance|table of contents|contents|conclusion|closing thoughts|final (?:thoughts|verdict)|bottom line|our verdict|sources|references|affiliate (?:disclosure|notice)|image credits)\b/i;
const CTA=/\b(?:buy now|shop now|check (?:price|stock|availability)|view (?:deal|offer|product)|add to cart|click here|order now|affiliate disclosure)\b/i;
/** One slot plan per actual section, same original order and anchor. */
export function planArticleLayout(article:ArticleData,override?:unknown):ArticleLayoutPlan{
 const sections=Array.isArray(article?.sections)?article.sections:[];
 const content=signals(sections);
 let requested:ArticleLayoutPreset|undefined, source:ArticleLayoutPlan['selection']='content-fallback';
 if(isPreset(override)){requested=override;source='override';}
 else if(typeof article?.editorialIntent?.format==='string'&&Object.hasOwn(EDITORIAL,article.editorialIntent.format)){requested=EDITORIAL[article.editorialIntent.format];source='editorial-intent';}
 else if(typeof article?.frameworkType==='string'&&Object.hasOwn(FRAMEWORK,article.frameworkType)){requested=FRAMEWORK[article.frameworkType];source='framework';}
 const followsRequest=Boolean(requested&&compatible(requested,content));
 const preset=followsRequest?requested!:fallback(content);
 const selection=followsRequest?source:'content-fallback';
 const planned=sections.map((s,index):PlannedSection=>{
   const role=sectionRole(s);
   const populated=sectionPopulated(s,role);
   const heading=text(s.heading)||(role==='product'?text(s.productName):role==='callout'?text(s.calloutTitle):'')||GENERIC_HEADING[role]||'';
   const evidence=evidenceFor(article,s);
   const purchaseLink=role==='product'?(s.productLinkReview===true?'review-required':recordedUrl(s.productUrl)?'recorded':'missing'):undefined;
   return {index,sectionId:s.id,anchor:'section-'+(index+1),role,heading,headingLevel:role==='visual'||!heading?null:2,presentation:populated?PRESENTATION[role]:'plain',evidence,populated,purchaseLink};
 });
 // Highlight the author's existing cited takeaways first; no AI summaries/facts.
 let atAGlance:AtAGlanceLayout|undefined;
 for(const [index,s] of sections.entries()){
   if(s.type!=='key_takeaways')continue;
   const items=summaryItems(s),evidence=sectionSources(article,s);
   if(items.length&&evidence.length){atAGlance={kind:'authored-summary',sectionId:s.id,index,anchor:planned[index].anchor,items,evidence};break;}
 }
 // If no source-linked summary exists, designate the *existing* sourced table
 // only when at least two distinct substantive rows carry recorded sources.
 if(!atAGlance&&(preset==='comparison'||preset==='buying-guide')){
  for(const [index,s] of sections.entries()){
   if(s.type!=='comparison_table')continue;
   const shared=sectionSources(article,s);
   const supported=meaningfulRows(s).map(x=>({...x,refs:dedupeRefs([...shared,...optionalSource(x.row.sourceUrl)])})).filter(x=>x.refs.length>0);
   if(supported.length>=2){atAGlance={kind:'authored-comparison',sectionId:s.id,index,anchor:planned[index].anchor,rowIndexes:supported.map(x=>x.index),evidence:dedupeRefs(supported.flatMap(x=>x.refs))};break;}
  }
 }
 const protectedSectionIndexes=planned.flatMap((p,index)=>p.role!=='prose'||index===0||index===planned.length-1||AD_HEADING_PROTECTED.test(p.heading)||CTA.test(text(sections[index].body)+' '+p.heading)?[index]:[]);
 return {preset,requestedPreset:requested,selection,reason:followsRequest?'Validated layout selection fits the actual article blocks.':requested?'Requested layout has insufficient matching content; use the actual article structure instead.':'Use the meaningful blocks already present in this article.',
 sections:planned,atAGlance,responsive:{readingWidth:content.comparisons?'wide-table':'standard',mobileFlow:'single-column',tableOverflow:'horizontal-scroll',productCards:'stack',minimumTouchTargetPx:44,respectReducedMotion:true,headingOrder:'document-order'},
 ads:{policy:'preserve-existing-article-opt-in-and-placement',neverInsertAds:true,protectedSectionIndexes}};
}
