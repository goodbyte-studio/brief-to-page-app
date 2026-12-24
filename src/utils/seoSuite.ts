import { articlePermalink } from './siteProfile';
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
  let imagesWithAlt = article.featuredImageUrl ? 1 : 0;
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
      if (sec.productUrl) affiliateLinkCount += 1;
      if (sec.productImageUrl) {
        imageCount += 1;
        imagesWithAlt += 1;
      }
      sec.productPros?.forEach((p) => { fullText += ` ${p}`; });
      sec.productCons?.forEach((c) => { fullText += ` ${c}`; });
    }
    if (sec.type === 'comparison_table' && sec.comparisonRows?.length) {
      hasComparisonTable = true;
      sec.comparisonRows.forEach((r) => {
        if (r.url) affiliateLinkCount += 1;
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
export function buildAndValidateArticleSchema(article: ArticleData): SchemaValidationReport {
  const base = (article.canonicalBase || '').replace(/\/$/, '');
  const slug = slugify(article.slug || article.title || 'article');
  const articleUrl = `${base}/blog/${slug}.html`;
  const isoDate = article.date || new Date().toISOString().slice(0, 10);
  const isoUpdated = article.updatedAt || isoDate;

  const graph: Record<string, unknown>[] = [];
  const detectedTypes: string[] = [];
  const warnings: string[] = [];
  const passedChecks: string[] = [];

  // 1. BlogPosting / Article Schema
  const articleNode: Record<string, unknown> = {
    '@type': 'BlogPosting',
    '@id': `${articleUrl}#article`,
    headline: article.title || 'Untitled Article',
    description: article.description || '',
    datePublished: isoDate,
    dateModified: isoUpdated,
    author: {
      '@type': 'Person',
      name: article.author || 'Editorial team',
    },
    publisher: {
      '@type': 'Organization',
      name: article.heroLabel || 'Editorial team',
      url: base,
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl,
    },
    articleSection: article.category || 'Editorial',
  };

  if (article.featuredImageUrl) {
    articleNode.image = [article.featuredImageUrl];
    passedChecks.push('BlogPosting includes featured image for rich cards and Google Discover.');
  } else {
    warnings.push('Add a featured image URL to support useful article presentation; rich results are not guaranteed.');
  }

  if (article.primaryKeyword) {
    articleNode.keywords = [
      article.primaryKeyword,
      ...(article.secondaryKeywords || []),
    ].join(', ');
    passedChecks.push(`Keywords property populated with "${article.primaryKeyword}".`);
  } else {
    warnings.push('Set a primary keyword so structured metadata aligns with search intent.');
  }

  if (!article.description || article.description.length < 110) {
    warnings.push('Meta description is brief; add more detail only if useful to readers.');
  } else {
    passedChecks.push(`Meta description length (${article.description.length} chars) is present; actual search snippets may differ.`);
  }

  graph.push(articleNode);
  detectedTypes.push('BlogPosting');

  // 2. BreadcrumbList Schema
  graph.push({
    '@type': 'BreadcrumbList',
    '@id': `${articleUrl}#breadcrumb`,
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: base,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: article.category || 'Journal',
        item: `${base}/blog/`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: article.title || 'Article',
        item: articleUrl,
      },
    ],
  });
  detectedTypes.push('BreadcrumbList');
  passedChecks.push('BreadcrumbList hierarchy generated for clean SERP path display.');

  // 3. FAQPage Schema
  const faqItems = (article.sections || [])
    .filter((s) => s.type === 'faq' && s.faqItems?.length)
    .flatMap((s) => s.faqItems || [])
    .filter((f) => f.question?.trim() && f.answer?.trim());

  if (faqItems.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${articleUrl}#faq`,
      mainEntity: faqItems.map((f) => ({
        '@type': 'Question',
        name: f.question.trim(),
        acceptedAnswer: {
          '@type': 'Answer',
          text: f.answer.trim(),
        },
      })),
    });
    detectedTypes.push('FAQPage');
    passedChecks.push(`FAQPage schema generated with ${faqItems.length} supplied Q&A entries; verify accuracy before publication.`);
  } else {
    warnings.push('No FAQ section found. Add questions only when they benefit readers; rich results are not guaranteed.');
  }

  // 4. ItemList / Product Schema (Honesty Gate: only emit price/rating if explicitly present)
  const productPicks = (article.sections || []).filter(
    (s) => s.type === 'product_pick' && s.productName?.trim()
  );

  if (productPicks.length > 0) {
    graph.push({
      '@type': 'ItemList',
      '@id': `${articleUrl}#products`,
      name: article.title || 'Curated Products',
      numberOfItems: productPicks.length,
      itemListElement: productPicks.map((p, idx) => {
        const prod: Record<string, unknown> = {
          '@type': 'Product',
          name: p.productName,
          description: p.productVerdict || p.body || '',
        };
        if (p.productImageUrl) prod.image = p.productImageUrl;
        const offer = productOffer(p.productPrice, p.productUrl);
        if (offer) prod.offers = offer;
        return {
          '@type': 'ListItem',
          position: idx + 1,
          item: prod,
        };
      }),
    });
    detectedTypes.push('ItemList', 'Product');
    passedChecks.push(`ItemList + Product schema generated for ${productPicks.length} curated picks (Honesty Gate: no fabricated aggregate ratings).`);
  }

  // 5. HowTo Schema
  const howToSteps = (article.sections || [])
    .filter((s) => s.type === 'how_to_steps' && s.tutorialSteps?.length)
    .flatMap((s) => s.tutorialSteps || []);

  if (howToSteps.length > 0) {
    graph.push({
      '@type': 'HowTo',
      '@id': `${articleUrl}#howto`,
      name: article.title,
      description: article.description,
      step: howToSteps.map((st, idx) => ({
        '@type': 'HowToStep',
        position: idx + 1,
        name: st.title,
        text: st.instruction,
      })),
    });
    detectedTypes.push('HowTo');
    passedChecks.push(`HowTo schema generated with ${howToSteps.length} sequential steps.`);
  }

  const jsonLdObject = {
    '@context': 'https://schema.org',
    '@graph': graph,
  };

  const jsonLdScript = `<script type="application/ld+json">\n${JSON.stringify(jsonLdObject, null, 2).replace(/</g, '\\u003c')}\n</script>`;

  return {
    detectedTypes,
    isValid: warnings.length === 0,
    warnings,
    passedChecks,
    jsonLdScript,
    jsonLdObject,
  };
}

/**
 * Generates a clean llms.txt specification for the publication and active article.
 */
export function buildLlmsTxt(article: ArticleData): string {
  const base = (article.canonicalBase || '').replace(/\/$/, '');
  const slug = slugify(article.slug || article.title || 'article');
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
    `> Independent editorial journal, hands-on buying guides, and evidence-grounded product comparisons.`,
    ``,
    `## Featured Publication`,
    `- [${article.title || 'Untitled Guide'}](${base}/blog/${slug}.html): ${article.description || 'Comprehensive buying guide and editorial review.'}`,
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
    `- Canonical URL: ${base}/blog/${slug}.html`,
    `- Author: ${article.author || brand}`,
    `- Affiliate Disclosure: ${article.affiliateDisclosure ? 'Explicit FTC disclosure published; recommendations remain editorially independent.' : 'Editorial content.'}`
  );

  return lines.join('\n');
}
