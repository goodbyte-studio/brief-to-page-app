import { articlePermalink, normalizedSiteBase, foundForwardNavigation } from './siteProfile';
import { safeEditorialImageUrl } from './mediaRights';
import type { ArticleData, SearchIntent, Section } from '../types';
import { productOffer } from './offer';
import { slugify } from './markdown';
import { countArticleWords } from './articleQuality';

export interface SeoPillarScore {
  id: 'technical' | 'eeat' | 'geo' | 'schema' | 'semantic';
  label: string;
  score: number; // 0 - 100
  weight: number; // percentage weight
  status: 'strong' | 'needs_work' | 'critical';
  summary: string;
  findings: string[];
}

export interface SeoActionItem {
  id: string;
  priority: 'critical' | 'high' | 'quick_win';
  category: string;
  title: string;
  explanation: string;
  fixType?: 'optimize_meta' | 'add_geo_summary' | 'add_faq' | 'enable_toc' | 'enable_disclosure' | 'insert_keywords' | 'manual';
  fixPayload?: {
    title?: string;
    description?: string;
    slug?: string;
    primaryKeyword?: string;
    secondaryKeywords?: string[];
    section?: Section;
  };
}

export interface SeoAuditReport {
  targetLabel: string;
  targetType: 'draft' | 'url';
  targetUrl?: string;
  overallScore: number;
  grade: 'A+' | 'A' | 'B' | 'C' | 'D';
  wordCount: number;
  pillars: SeoPillarScore[];
  actionPlan: SeoActionItem[];
  missingSemanticTerms: string[];
  eeatSignals: {
    experience: string;
    expertise: string;
    authoritativeness: string;
    trustworthiness: string;
  };
  geoReadiness: {
    citabilityScore: number;
    directAnswerPresent: boolean;
    structuredDataDetected: string[];
    aiCrawlerNotes: string;
  };
  sources?: Array<{ title: string; uri: string }>;
  generatedAt: string;
}

export interface TopicClusterSpoke {
  id: string;
  title: string;
  primaryKeyword: string;
  secondaryKeywords: string[];
  searchIntent: SearchIntent;
  frameworkType: 'roundup' | 'review' | 'versus' | 'howto' | 'listicle' | 'pillar';
  internalLinkAnchor: string;
  targetWordCount: number;
  angle: string;
}

export interface TopicClusterPlan {
  niche: string;
  pillarPage: {
    title: string;
    primaryKeyword: string;
    slug: string;
    summary: string;
    targetWordCount: number;
  };
  clusters: TopicClusterSpoke[];
  publishingCadence: string;
  internalLinkingStrategy: string;
  sources?: Array<{ title: string; uri: string }>;
}

export interface GeoOptimizationResult {
  citabilityScore: number;
  summaryAssessment: string;
  directAnswerBlock: {
    heading: string;
    body: string;
    takeaways: string[];
  };
  passageImprovements: Array<{
    originalArea: string;
    issue: string;
    rewrittenPassage: string;
    whyItGetsCited: string;
  }>;
  llmsTxt: string;
  entityChecklist: Array<{
    entity: string;
    status: 'present' | 'missing';
    recommendation: string;
  }>;
}

export interface SchemaValidationReport {
  detectedTypes: string[];
  isValid: boolean;
  warnings: string[];
  passedChecks: string[];
  jsonLdScript: string;
  jsonLdObject: Record<string, unknown>;
}

/**
 * Computes deterministic on-page & GEO heuristics for an ArticleData draft.
 * Used both for instant client-side schema generation and as structured ground-truth context for AI audits.
 */
export function extractArticleMetrics(article: ArticleData) {
  const title = (article.title || '').trim();
  const description = (article.description || '').trim();
  const slug = (article.slug || slugify(title)).trim();
  const keyword = (article.primaryKeyword || '').trim().toLowerCase();

  let fullText = `${title} ${description}`;
  const headings: string[] = [];
  let faqCount = 0;
  let productCount = 0;
  let hasComparisonTable = false;
  let hasTakeaways = false;
  let hasHowToSteps = false;
  let imageCount = article.featuredImageUrl ? 1 : 0;
  let imagesWithAlt = article.featuredImageUrl && article.featuredImageAlt?.trim() ? 1 : 0;
  let affiliateLinkCount = 0;

  for (const sec of article.sections || []) {
    const h = (sec.heading || sec.productName || sec.calloutTitle || '').trim();
    if (h) headings.push(h);

    const body = (sec.body || sec.productVerdict || '').trim();
    fullText += ` ${h} ${body}`;

    if (sec.type === 'faq' && sec.faqItems?.length) {
      faqCount += sec.faqItems.length;
      sec.faqItems.forEach((f) => {
        fullText += ` ${f.question} ${f.answer}`;
      });
    }
    if (sec.type === 'product_pick') {
      productCount += 1;
      if (safePublicationLink(sec.productUrl)) affiliateLinkCount += 1;
      if (sec.productImageUrl) {
        imageCount += 1;
        if (sec.productName?.trim()) imagesWithAlt += 1;
      }
      sec.productPros?.forEach((p) => { fullText += ` ${p}`; });
      sec.productCons?.forEach((c) => { fullText += ` ${c}`; });
    }
    if (sec.type === 'comparison_table' && sec.comparisonRows?.length) {
      hasComparisonTable = true;
      sec.comparisonRows.forEach((r) => {
        if (safePublicationLink(r.url)) affiliateLinkCount += 1;
        if (r.imageUrl) { imageCount += 1; if (r.item?.trim()) imagesWithAlt += 1; }
        fullText += ` ${r.item} ${r.bestFor} ${r.verdict} ${r.specs || ''}`;
      });
    }
    if (sec.type === 'key_takeaways' && sec.takeaways?.length) {
      hasTakeaways = true;
      sec.takeaways.forEach((t) => { fullText += ` ${t}`; });
    }
    if (sec.type === 'how_to_steps' && sec.tutorialSteps?.length) {
      hasHowToSteps = true;
      sec.tutorialSteps.forEach((st) => { fullText += ` ${st.title} ${st.instruction}`; });
    }
    if (sec.type === 'image_caption' && sec.imageUrl) {
      imageCount += 1;
      if (sec.imageAlt?.trim()) imagesWithAlt += 1;
    }
  }

  const wordCount = countArticleWords(article);

  let keywordOccurrences = 0;
  if (keyword) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matches = fullText.toLowerCase().match(new RegExp(escaped, 'g'));
    keywordOccurrences = matches ? matches.length : 0;
  }

  return {
    title,
    titleLength: title.length,
    description,
    descriptionLength: description.length,
    slug,
    keyword,
    keywordOccurrences,
    keywordInTitle: Boolean(keyword && title.toLowerCase().includes(keyword)),
    keywordInDescription: Boolean(keyword && description.toLowerCase().includes(keyword)),
    keywordInSlug: Boolean(keyword && slug.toLowerCase().includes(slugify(keyword))),
    wordCount,
    headingsCount: headings.length,
    headings,
    faqCount,
    productCount,
    hasComparisonTable,
    hasTakeaways,
    hasHowToSteps,
    imageCount,
    imagesWithAlt,
    affiliateLinkCount,
    hasDisclosure: Boolean(article.affiliateDisclosure),
    hasToc: Boolean(article.showTableOfContents),
  };
}

/**
 * Builds and validates a complete Schema.org @graph JSON-LD bundle for an ArticleData draft.
 * Mirrors claude-seo's `/seo schema` validator with Honesty Gate checks (never fabricates ratings).
 */
/** Safe HTTP(S) link, with no credentials or controls. No network request. */
export function safePublicationLink(value?: string): string {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) return '';
  try {
    const u = new URL(value.trim());
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password ? u.href : '';
  } catch { return ''; }
}

/** Absolute network image only for search/social metadata; data images remain in the article. */
export function publicationImageUrl(value?: string): string {
  return safePublicationLink(safeEditorialImageUrl(value));
}
export function publicationDate(value?: string): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const calendar = new Date(value.slice(0, 10) + 'T00:00:00Z');
  return calendar.toISOString().slice(0, 10) === value.slice(0, 10) ? value : '';
}

export function buildAndValidateArticleSchema(article: ArticleData, nativeFoundForwardBreadcrumb=article.themeId==='found-forward-live'): SchemaValidationReport {
  const base = normalizedSiteBase(article.canonicalBase);
  const articleUrl = articlePermalink(article);
  const isoDate = publicationDate(article.date);
  const isoUpdated = publicationDate(article.updatedAt);
  const graph: Record<string, unknown>[] = [];
  const detectedTypes: string[] = [];
  const warnings: string[] = [];
  const passedChecks: string[] = [];
  const title = article.title?.trim();
  const node: Record<string, unknown> = {
    '@type': 'BlogPosting',
    ...(articleUrl ? { '@id': articleUrl + '#article', mainEntityOfPage: {'@type':'WebPage','@id':articleUrl} } : {}),
    ...(title ? { headline: title } : {}),
    ...(article.description?.trim() ? {description: article.description.trim()} : {}),
    ...(isoDate ? {datePublished:isoDate} : {}),
    ...(isoUpdated ? {dateModified:isoUpdated} : {}),
    ...(article.author?.trim() ? {author:{'@type':'Person',name:article.author.trim()}} : {}),
    ...(article.heroLabel?.trim() ? {publisher:{'@type':'Organization',name:article.heroLabel.trim(),...(base?{url:base}:{})}} : {}),
    ...(article.category?.trim() ? {articleSection:article.category.trim()} : {}),
  };
  const image = publicationImageUrl(article.featuredImageUrl);
  if (image) {
    node.image = [image];
    passedChecks.push('BlogPosting has a public image URL; verify image rights and crawler access.');
  } else warnings.push('No absolute public featured image URL for search metadata. Embedded images are still visible in the article.');
  const keywords = [article.primaryKeyword, ...(article.secondaryKeywords || [])].filter(k=>typeof k==='string'&&k.trim()).map(k=>k!.trim());
  if (keywords.length) node.keywords = [...new Set(keywords)].join(', ');
  if (!articleUrl) warnings.push('Set a valid website and article URL before publication; canonical and page identifiers are omitted.');
  if (!title) warnings.push('Title is missing.');
  if (!isoDate) warnings.push('Publication date is missing or invalid.');
  if (!article.author?.trim()) warnings.push('Add the actual author name if available.');
  if (!article.description?.trim() || article.description.length < 60 || article.description.length > 180) warnings.push('Review the search description for accurate, readable coverage.');
  const citation = [...new Set((article.sources || []).map(s=>safePublicationLink(s.uri)).filter(Boolean))];
  if(citation.length) node.citation = citation;
  graph.push(node);
  detectedTypes.push('BlogPosting');

  // Only a native shell with a valid site profile renders these visible breadcrumbs.
  const nav=nativeFoundForwardBreadcrumb?foundForwardNavigation(article):null;
  if(nav && articleUrl && title){
    graph.push({'@type':'BreadcrumbList','@id':articleUrl+'#breadcrumb',itemListElement:[
      {'@type':'ListItem',position:1,name:'Home',item:nav.home},
      {'@type':'ListItem',position:2,name:'Journal',item:nav.journal},
      {'@type':'ListItem',position:3,name:title,item:articleUrl}]});
    detectedTypes.push('BreadcrumbList');
  }
  const faqItems = (article.sections || []).filter(s=>s.type==='faq').flatMap(s=>s.faqItems||[]).filter(f=>f.question?.trim()&&f.answer?.trim());
  if (faqItems.length) {
    graph.push({'@type':'FAQPage',...(articleUrl?{'@id':articleUrl+'#faq'}:{}),mainEntity:faqItems.map(f=>({'@type':'Question',name:f.question.trim(),acceptedAnswer:{'@type':'Answer',text:f.answer.trim()}}))});
    detectedTypes.push('FAQPage');
    passedChecks.push('FAQ schema mirrors supplied questions and answers; eligibility for rich results is not guaranteed.');
  }
  const picks=(article.sections||[]).filter(s=>s.type==='product_pick'&&s.productName?.trim());
  if(picks.length){
    graph.push({'@type':'ItemList',...(articleUrl?{'@id':articleUrl+'#products'}:{}),...(title?{name:title}:{}),numberOfItems:picks.length,
      itemListElement:picks.map((p,idx)=>{
        const prod:Record<string,unknown>={'@type':'Product',name:p.productName!.trim()};
        const verdict=(p.productVerdict||p.body||'').trim();
        if(verdict)prod.description=verdict;
        const productImage=publicationImageUrl(p.productImageUrl);
        if(productImage)prod.image=productImage;
        const link=safePublicationLink(p.productUrl);
        // Offer claims need an explicit eligible source record, not an
        // unverified listing lead or price guessed from article prose.
        const offer=!p.productLinkReview&&p.productSourceType&&p.productSourceType!=='merchant-lead'&&safePublicationLink(p.productSourceUrl)&&publicationDate(p.productSourceDate)&&link?productOffer(p.productPrice,link):undefined;
        if(offer)prod.offers=offer;
        return {'@type':'ListItem',position:idx+1,item:prod};
      })});
    detectedTypes.push('ItemList','Product');
    passedChecks.push('Product schema mirrors supplied product cards; no invented ratings, stock or substitute images.');
  }
  const steps=(article.sections||[]).filter(s=>s.type==='how_to_steps').flatMap(s=>s.tutorialSteps||[]).filter(s=>s.title?.trim()&&s.instruction?.trim());
  if(steps.length){
    graph.push({'@type':'HowTo',...(articleUrl?{'@id':articleUrl+'#howto'}:{}),...(title?{name:title}:{}),step:steps.map((st,idx)=>({'@type':'HowToStep',position:idx+1,name:st.title.trim(),text:st.instruction.trim()}))});
    detectedTypes.push('HowTo');
    passedChecks.push('HowTo mirrors supplied instructions, not automatic search eligibility.');
  }
  const jsonLdObject={'@context':'https://schema.org','@graph':graph};
  const jsonLdScript='<script type="application/ld+json">\n'+JSON.stringify(jsonLdObject,null,2).replace(/</g,'\\u003c')+'\n</script>';
  return {detectedTypes,isValid:Boolean(title),warnings,passedChecks,jsonLdScript,jsonLdObject};
}

/**
 * Generates a clean llms.txt specification for the publication and active article.
 */
export function buildLlmsTxt(article: ArticleData): string {
  const canonical = articlePermalink(article);
  const brand = article.heroLabel || 'Editorial team';
  const takeaways = (article.sections || [])
    .filter((s) => s.type === 'key_takeaways' && s.takeaways?.length)
    .flatMap((s) => s.takeaways || []);

  const products = (article.sections || [])
    .filter((s) => s.type === 'product_pick' && s.productName)
    .map((s) => `- ${s.productName}${s.productTag ? ` (${s.productTag})` : ''}${s.productPrice ? ` — ${s.productPrice}` : ''}: ${s.productVerdict || ''}`);

  const lines = [
    `# ${brand}`,
    ``,
    `> Editorial publication. Review source links and claims before publication.`,
    ``,
    `## Featured Publication`,
    canonical ? `- [${article.title}](${canonical}): ${article.description || ''}` : `- ${article.title}: ${article.description || ''}`,
    ``,
    `## Key Facts & Summary`,
    ...(takeaways.length > 0
      ? takeaways.map((t) => `- ${t}`)
      : [`- Primary topic: ${article.primaryKeyword || article.title}`, `- Category: ${article.category || 'Editorial'}`, `- Last updated: ${article.updatedAt || article.date}`]),
  ];

  if (products.length > 0) {
    lines.push(``, `## Evaluated Recommendations`, ...products);
  }

  lines.push(
    ``,
    `## Citation & Editorial Policy`,
    `- Canonical URL: ${canonical || 'Not configured'}`,
    `- Author: ${article.author || brand}`,
    `- Affiliate Disclosure: ${article.affiliateDisclosure ? 'Affiliate disclosure included; verify adequacy for your publication.' : 'Editorial content.'}`
  );

  return lines.join('\n');
}
