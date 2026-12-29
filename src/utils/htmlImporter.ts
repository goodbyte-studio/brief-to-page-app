import { SEARCH_INTENTS, ArticleData, Section, SectionType, FaqItem, ComparisonRow, TutorialStep } from '../types';
import { slugify } from './markdown';
import { safePublicationLink } from './seoSuite';

/**
 * Intelligent HTML Importer for Editorial
 * 
 * Supports:
 * 1. Native Editorial generated HTML files (full fidelity reconstruction of
 *    product picks, comparison tables, FAQ accordions, takeaways, tutorials, pros/cons).
 * 2. Generic / unfamiliar HTML articles (best-effort structural extraction of title,
 *    meta description, headings, paragraphs, images, tables, lists, and links).
 */
export function importHtmlToArticle(htmlContent: string, fileName: string = 'imported-article.html'): { article: ArticleData; warnings: string[] } {
  const warnings: string[] = [];
  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlContent, 'text/html');

  // Check for DOM parse errors
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    warnings.push('The HTML file contained XML/HTML syntax issues, but best-effort extraction was performed.');
  }

  // -----------------------------------------------------------------
  // 1. EXTRACT METADATA (Title, Description, Canonical, Category, Date)
  // -----------------------------------------------------------------
  
  // Title
  let rawTitle = 
    doc.querySelector('meta[property="og:title"]')?.getAttribute('content') ||
    doc.querySelector('meta[name="twitter:title"]')?.getAttribute('content') ||
    doc.querySelector('title')?.textContent ||
    doc.querySelector('h1')?.textContent ||
    fileName.replace(/\.(html?|txt)$/i, '').replace(/[-_]/g, ' ');

  // Clean title (strip site branding suffixes like " | Editorial")
  const title = rawTitle.replace(/\s*\|\s*(?:Blog|Journal).*$/i, '').trim() || 'Imported Article';

  // Slug from filename or canonical URL
  let slug = fileName.replace(/\.(html?|txt)$/i, '').trim();
  const canonicalHref = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
  let canonicalBase = '';

  if (canonicalHref) {
    try {
      const parsedUrl = new URL(canonicalHref);
      canonicalBase = parsedUrl.origin;
      const pathname = parsedUrl.pathname.replace(/\/$/, '');
      const lastSegment = pathname.split('/').pop();
      if (lastSegment) {
        slug = lastSegment.replace(/\.html?$/i, '');
      }
    } catch (error) { console.error('Error in src.utils.htmlImporter.ts:', error);}
  }
  if (!slug) slug = slugify(title);

  // Meta Description
  const description = 
    doc.querySelector('meta[name="description"]')?.getAttribute('content') ||
    doc.querySelector('meta[property="og:description"]')?.getAttribute('content') ||
    doc.querySelector('.article-meta')?.textContent?.trim() ||
    doc.querySelector('.lede')?.textContent?.trim() ||
    doc.querySelector('article p')?.textContent?.trim() ||
    doc.querySelector('main p')?.textContent?.trim() ||
    'Curated article imported from HTML file.';

  // Eyebrow / Category & Read Time
  let category = 'Buying guide';
  let readTime = '5 min read';
  const eyebrowText = doc.querySelector('.eyebrow')?.textContent?.trim();
  if (eyebrowText) {
    const parts = eyebrowText.split('·').map(p => p.trim());
    if (parts[0]) category = parts[0];
    if (parts[1]) readTime = parts[1];
  } else {
    const secMeta = doc.querySelector('meta[property="article:section"]')?.getAttribute('content');
    if (secMeta) category = secMeta;
  }

  // Author & Date
  let author = 'Editorial team';
  let date = new Date().toISOString().slice(0, 10);

  const byline = doc.querySelector('.article-byline');
  if (byline) {
    const timeEl = byline.querySelector('time');
    if (timeEl) {
      date = timeEl.getAttribute('datetime') || timeEl.textContent?.trim() || date;
    }
    const bylineText = byline.textContent || '';
    const authorMatch = bylineText.match(/By\s+([^•\n\r]+)/i);
    if (authorMatch && authorMatch[1]) {
      author = authorMatch[1].trim();
    }
  } else {
    const metaAuthor = doc.querySelector('meta[name="author"]')?.getAttribute('content');
    if (metaAuthor) author = metaAuthor;
    const metaDate = doc.querySelector('meta[property="article:published_time"]')?.getAttribute('content');
    if (metaDate) date = metaDate.slice(0, 10);
  }

  // Featured Image
  const featuredImageUrl = 
    doc.querySelector('meta[property="og:image"]')?.getAttribute('content') ||
    doc.querySelector('meta[name="twitter:image"]')?.getAttribute('content') ||
    doc.querySelector('.product-card-media img')?.getAttribute('src') ||
    doc.querySelector('article img')?.getAttribute('src') ||
    '';

  // Affiliate Disclosure detection
  const affiliateDisclosure = Boolean(
    doc.querySelector('.disclosure') || 
    doc.body.textContent?.toLowerCase().includes('affiliate disclosure')
  );

  // Table of contents detection
  const showTableOfContents = Boolean(doc.querySelector('.article-toc'));

  // -----------------------------------------------------------------
  // 2. EXTRACT SECTIONS
  // -----------------------------------------------------------------
  const sections: Section[] = [];

  // Inspect if this is a native Editorial generated document
  const articleContent = doc.querySelector('.article-content') || doc.querySelector('article') || doc.querySelector('main') || doc.body;

  // Query native Recognized Editorial blocks first
  const nativeBlocks = articleContent.querySelectorAll(
    '.product-card, .takeaways-box, .comparison-wrap, .faq-wrap, .article-figure, .tutorial-wrap, .pros-cons-matrix, .article-note, .content-block'
  );

  if (nativeBlocks && nativeBlocks.length > 0) {
    // --- NATIVE RECONSTRUCTION PATH ---
    nativeBlocks.forEach((el, bIdx) => {
      const id = el.getAttribute('data-section-id') || el.id || `sec_imported_${Date.now()}_${bIdx}`;

      // A. Product Pick Card
      if (el.classList.contains('product-card')) {
        const productTag = el.querySelector('.product-card-badge')?.textContent?.trim() || '';
        const productName = el.querySelector('.product-card-title')?.textContent?.trim() || 'Curated Recommendation';
        const productPrice = el.querySelector('.product-card-price')?.textContent?.trim() || '';
        const productVerdict = el.querySelector('.product-card-verdict')?.textContent?.trim() || '';
        
        const pros: string[] = [];
        el.querySelectorAll('.product-pros li').forEach(li => {
          if (li.textContent) pros.push(li.textContent.trim());
        });

        const cons: string[] = [];
        el.querySelectorAll('.product-cons li').forEach(li => {
          if (li.textContent) cons.push(li.textContent.trim());
        });

        const btnEl = el.querySelector('.product-btn') as HTMLAnchorElement | null;
        const productUrl = btnEl?.getAttribute('href') || '';
        const productButtonText = btnEl?.textContent?.trim() || 'Check Current Price ↗';
        const productImageUrl = el.querySelector('.product-card-media img')?.getAttribute('src') || '';

        sections.push({
          id,
          type: 'product_pick',
          heading: `#0${sections.filter(s => s.type === 'product_pick').length + 1}. ${productName}`,
          productName,
          productTag,
          productPrice,
          productVerdict,
          productPros: pros,
          productCons: cons,
          productUrl,
          productButtonText,
          productImageUrl,productSourceUrl:(/^https?:\/\//i.test(el.getAttribute('data-product-source-url')||'')?el.getAttribute('data-product-source-url')||'':undefined),productSourceDate:el.getAttribute('data-product-source-date')||undefined,productSourceType:el.getAttribute('data-product-source-type')||undefined,productLinkReview:el.getAttribute('data-product-link-review')==='true'
        });
        return;
      }

      // B. Key Takeaways
      if (el.classList.contains('takeaways-box')) {
        const heading = el.querySelector('h2,h3')?.textContent?.trim() || 'At a Glance';
        const takeaways: string[] = [];
        el.querySelectorAll('li').forEach(li => {
          if (li.textContent) takeaways.push(li.textContent.trim());
        });

        sections.push({
          id,
          type: 'key_takeaways',
          heading,
          takeaways: takeaways.length > 0 ? takeaways : ['Key insight extracted from article.']
        });
        return;
      }

      // C. Comparison Matrix Table
      if (el.classList.contains('comparison-wrap')) {
        // Look for preceding heading
        const prevEl = el.previousElementSibling;
        const heading = el.querySelector('h2')?.textContent?.trim() || (prevEl?.tagName === 'H2' ? prevEl.textContent?.trim() : '') || 'Curated Comparison Matrix';
        
        const rows: ComparisonRow[] = [];
        el.querySelectorAll('tbody tr').forEach((tr, rIdx) => {
          const cells = tr.querySelectorAll('td');
          if (cells.length >= 3) {
            const itemStrong = cells[0].querySelector('strong')?.textContent?.trim();
            const item = itemStrong || cells[0].textContent?.trim() || `Option ${rIdx + 1}`;
            const award = cells[0].querySelector('span')?.textContent?.trim() || '';
            const thumbImg = cells[0].querySelector('img')?.getAttribute('src') || '';
            const bestFor = cells[1]?.textContent?.trim() || '';
            const modern = tr.querySelector('[data-field="verdict"]');
            const detailed = modern || cells.length >= 6;
            const strength = detailed ? cells[2]?.textContent?.trim().replace(/^✓\s*/, '') : undefined;
            const weakness = detailed ? cells[3]?.textContent?.trim().replace(/^✕\s*/, '') : undefined;
            const price = (modern ? tr.querySelector('[data-field="price"]') : cells[detailed ? 4 : 2])?.textContent?.trim() || '';
            const verdict = modern?.textContent?.trim() || (!detailed ? cells[3]?.textContent?.trim() : '') || '';
            const buyBtn = (tr.querySelector('a.table-buy-btn')||tr.querySelector('a'))?.getAttribute('href') || '';

            rows.push({
              id: `row_${Date.now()}_${rIdx}`,
              item,
              award: award || undefined,
              imageUrl: thumbImg || undefined,
              bestFor, strength, weakness,
              price,
              verdict,
              url: buyBtn || undefined,sourceUrl:/^https?:\/\//i.test(tr.getAttribute('data-product-source-url')||'')?tr.getAttribute('data-product-source-url')||undefined:undefined,sourceDate:tr.getAttribute('data-product-source-date')||undefined,sourceType:tr.getAttribute('data-product-source-type')||undefined,linkReview:tr.getAttribute('data-product-link-review')==='true'
            });
          }
        });

        sections.push({
          id,
          type: 'comparison_table',
          heading,
          comparisonRows: rows
        });
        return;
      }

      // D. FAQ Accordion
      if (el.classList.contains('faq-wrap')) {
        const heading = el.querySelector('h2')?.textContent?.trim() || 'Frequently Asked Questions';
        const faqItems: FaqItem[] = [];

        el.querySelectorAll('.faq-item, details').forEach((itemEl, fIdx) => {
          const question = itemEl.querySelector('.faq-question, summary')?.textContent?.trim() || `Question ${fIdx + 1}`;
          const answer = itemEl.querySelector('.faq-answer')?.textContent?.trim() || itemEl.textContent?.replace(question, '').trim() || '';
          faqItems.push({
            id: `faq_${Date.now()}_${fIdx}`,
            question,
            answer
          });
        });

        sections.push({
          id,
          type: 'faq',
          heading,
          faqItems
        });
        return;
      }

      // E. Figure / Image Caption
      if (el.classList.contains('article-figure')) {
        const img = el.querySelector('img');
        const caption = el.querySelector('figcaption')?.textContent?.trim() || '';
        sections.push({
          id,
          type: 'image_caption',
          imageUrl: img?.getAttribute('src') || '',
          imageAlt: img?.getAttribute('alt') || 'Article image',
          imageCaption: caption
        });
        return;
      }

      // F. How-To Steps
      if (el.classList.contains('tutorial-wrap')) {
        const heading = el.querySelector('h2')?.textContent?.trim() || 'Step-by-Step Instructions';
        const intro = el.querySelector('.tutorial-intro')?.textContent?.trim() || '';
        const steps: TutorialStep[] = [];

        el.querySelectorAll('.tutorial-step-card').forEach((card, sIdx) => {
          const stepBadgeText = card.querySelector('.step-badge')?.textContent?.trim() || `${sIdx + 1}`;
          const stepNum = parseInt(stepBadgeText.replace(/[^0-9]/g, '')) || sIdx + 1;
          const stepTitle = card.querySelector('.step-title')?.textContent?.trim() || `Step ${stepNum}`;
          const stepInstruction = card.querySelector('.step-instruction')?.textContent?.trim() || '';
          const tip = card.querySelector('.step-tip')?.textContent?.replace(/💡\s*Pro Tip:\s*/i, '').trim();

          steps.push({
            id: `step_${Date.now()}_${sIdx}`,
            stepNumber: stepNum,
            title: stepTitle,
            instruction: stepInstruction,
            tip: tip || undefined
          });
        });

        sections.push({
          id,
          type: 'how_to_steps',
          heading,
          body: intro,
          tutorialSteps: steps
        });
        return;
      }

      // G. Standalone Pros & Cons
      if (el.classList.contains('pros-cons-matrix')) {
        const heading = el.querySelector('h2')?.textContent?.trim() || 'The Good & The Bad';
        const pros: string[] = [];
        el.querySelectorAll('.product-pros li').forEach(li => {
          if (li.textContent) pros.push(li.textContent.trim());
        });
        const cons: string[] = [];
        el.querySelectorAll('.product-cons li').forEach(li => {
          if (li.textContent) cons.push(li.textContent.trim());
        });

        sections.push({
          id,
          type: 'pros_cons',
          heading,
          prosList: pros,
          consList: cons
        });
        return;
      }

      // H. Editorial Note / Callout
      if (el.classList.contains('article-note')) {
        const titleEl = el.querySelector('strong');
        const calloutTitle = titleEl?.textContent?.trim() || 'A Editorial Principle';
        const body = el.textContent?.replace(calloutTitle, '').trim() || '';
        sections.push({
          id,
          type: 'callout',
          calloutType: 'note',
          calloutTitle,
          body
        });
        return;
      }

      // I. Content Block / Narrative Paragraph
      if (el.classList.contains('content-block')) {
        const heading = el.querySelector('h2, h3')?.textContent?.trim() || '';
        // Extract paragraph text excluding headings
        const paragraphs: string[] = [];
        el.querySelectorAll('p').forEach(p => {
          if (p.textContent) paragraphs.push(p.textContent.trim());
        });

        sections.push({
          id,
          type: 'heading_text',
          heading: heading || 'Editorial Perspective',
          body: paragraphs.join('\n\n') || el.textContent?.replace(heading, '').trim() || ''
        });
      }
    });
  } else {
    // --- GENERIC / UNFAMILIAR HTML IMPORT PATH ---
    warnings.push('Imported generic HTML. Headings, paragraphs, tables, and images were converted into structured blocks.');

    // Look for all H2s or H3s, tables, and images
    const children = Array.from(articleContent.querySelectorAll('h2, h3, table, figure, details, p, img'));
    
    let currentHeading = 'Overview';
    let currentParagraphs: string[] = [];

    const flushTextSection = () => {
      if (currentParagraphs.length > 0) {
        sections.push({
          id: `sec_imported_${Date.now()}_${sections.length}`,
          type: 'heading_text',
          heading: currentHeading,
          body: currentParagraphs.join('\n\n')
        });
        currentParagraphs = [];
      }
    };

    children.forEach((el, idx) => {
      if (el.tagName === 'H2' || el.tagName === 'H3') {
        flushTextSection();
        currentHeading = el.textContent?.trim() || `Section ${sections.length + 1}`;
      } else if (el.tagName === 'P') {
        const text = el.textContent?.trim();
        if (text && text.length > 10) {
          currentParagraphs.push(text);
        }
      } else if (el.tagName === 'TABLE') {
        flushTextSection();
        const rows: ComparisonRow[] = [];
        el.querySelectorAll('tbody tr, tr').forEach((tr, rIdx) => {
          const cells = tr.querySelectorAll('td');
          if (cells.length >= 2) {
            rows.push({
              id: `row_${Date.now()}_${rIdx}`,
              item: cells[0]?.textContent?.trim() || `Item ${rIdx + 1}`,
              bestFor: cells[1]?.textContent?.trim() || 'General use',
              price: cells[2]?.textContent?.trim() || '$0.00',
              verdict: cells[3]?.textContent?.trim() || 'Standard option'
            });
          }
        });
        if (rows.length > 0) {
          sections.push({
            id: `sec_table_${Date.now()}_${idx}`,
            type: 'comparison_table',
            heading: currentHeading || 'Comparison Table',
            comparisonRows: rows
          });
          currentHeading = 'Details';
        }
      } else if (el.tagName === 'FIGURE' || (el.tagName === 'IMG' && el.parentElement?.tagName !== 'FIGURE')) {
        const img = el.tagName === 'IMG' ? (el as HTMLImageElement) : el.querySelector('img');
        const caption = el.querySelector('figcaption')?.textContent?.trim() || img?.getAttribute('alt') || '';
        if (img?.getAttribute('src')) {
          sections.push({
            id: `sec_img_${Date.now()}_${idx}`,
            type: 'image_caption',
            imageUrl: img.getAttribute('src') || '',
            imageAlt: img.getAttribute('alt') || caption || 'Imported photo',
            imageCaption: caption
          });
        }
      } else if (el.tagName === 'DETAILS') {
        const summary = el.querySelector('summary')?.textContent?.trim() || 'Question?';
        const answer = el.textContent?.replace(summary, '').trim() || '';
        
        // Find existing FAQ section or create one
        let existingFaq = sections.find(s => s.type === 'faq');
        if (!existingFaq) {
          existingFaq = {
            id: `sec_faq_${Date.now()}_${idx}`,
            type: 'faq',
            heading: 'Frequently Asked Questions',
            faqItems: []
          };
          sections.push(existingFaq);
        }
        existingFaq.faqItems?.push({
          id: `faq_${Date.now()}_${existingFaq.faqItems.length}`,
          question: summary,
          answer
        });
      }
    });

    flushTextSection();
  }

  // Fallback if no sections were parsed
  if (sections.length === 0) {
    sections.push({
      id: `sec_fallback_${Date.now()}`,
      type: 'heading_text',
      heading: title,
      body: articleContent.textContent?.trim().slice(0, 1500) || 'Imported content.'
    });
  }

  // -----------------------------------------------------------------
  // 3. CONSTRUCT REHYDRATED ARTICLE DATA
  // -----------------------------------------------------------------
  const sources: NonNullable<ArticleData['sources']> = [];
  const sourceIndex = new Map<number, number>();
  // Keep the exported reference identity, including gaps from filtered unsafe links.
  Array.from(doc.querySelectorAll('.article-sources li')).forEach(li => {
    const el = li.querySelector('a');
    const uri = safePublicationLink(el?.getAttribute('href') || '');
    if (!el || !uri) return;
    sources.push({ title: el.textContent?.trim() || uri, uri });
    const original = /^source-(\d+)$/.exec(li.id);
    if (original && !sourceIndex.has(Number(original[1]))) sourceIndex.set(Number(original[1]), sources.length);
  });
  nativeBlocks.forEach((block, i) => {
    const ids = block.nextElementSibling?.getAttribute('data-source-ids')?.split(',').map(Number)
      .flatMap(id => sourceIndex.has(id) ? [sourceIndex.get(id)!] : []);
    if (ids?.length && sections[i]) sections[i].sourceIds = [...new Set(ids)];
  });
  const intent = doc.querySelector('meta[name="ff-intent"]')?.getAttribute('content');
  const article: ArticleData = {
    sources,
    ...(doc.querySelector('[data-ad-contract="brief-static-ad-v1"][data-ad-slot]')?{reserveAdSlots:true,adSlotsOverride:"on" as const}:{}),
    frameworkType: doc.querySelector('meta[name="ff-framework"]')?.getAttribute('content') as ArticleData['frameworkType'] || undefined,
    id: 'imported_' + Date.now(),
    title,
    slug,
    category,
    readTime,
    date,
    author,
    description,
    heroLabel: '',
    canonicalBase,
    featuredImageUrl,
    sections,
    affiliateDisclosure,
    standaloneCss: true, // Preserve standalone single-file readiness
    showTableOfContents,
    tableOfContentsTitle: 'In This Guide',
    floatingAffiliateBar: Boolean(doc.querySelector('.ff-floating-cta')),
    primaryKeyword: doc.querySelector('meta[name="keywords"]')?.getAttribute('content')?.split(',')[0]?.trim() || slug.replace(/-/g, ' '),
    secondaryKeywords: doc.querySelector('meta[name="keywords"]')?.getAttribute('content')?.split(',').slice(1).map(s => s.trim()).filter(Boolean),
    targetAudience: 'Discerning readers seeking high-utility goods and intentional routines',
    searchIntent: SEARCH_INTENTS.find(i => i === intent) || (affiliateDisclosure ? 'commercial' : 'informational'),
    targetWordCount: 1800,
    toneOfVoice: 'Authoritative, calm, objective, and deeply practical',
    keywordDataSource: 'manual_entry',
    isKeywordVerified: false,
    updatedAt: new Date().toISOString().slice(0, 10)
  };

  return { article, warnings };
}

/**
 * Downloads arbitrary string content as a local file in browser.
 */
export function triggerFileDownload(content: string, filename: string, mimeType: string = 'text/html'): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
