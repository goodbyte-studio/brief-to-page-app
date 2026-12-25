import type { ArticleData, Section } from '../types';

export function sectionText(section: Section): string {
  const s = section;
  const content = [
    s.type === 'product_pick' ? s.productName : s.type === 'callout' ? s.calloutTitle : s.heading,
    s.type === 'product_pick' ? s.productVerdict || s.body : s.body, s.imageCaption,
    ...[s.takeaways, s.productPros, s.productCons, s.prosList, s.consList].flatMap(items => Array.isArray(items) ? items : []),
    ...(Array.isArray(s.faqItems) ? s.faqItems.flatMap(f => [f?.question, f?.answer]) : []),
    ...(Array.isArray(s.comparisonRows) ? s.comparisonRows.flatMap(r =>
      [r?.item, r?.bestFor, r?.strength || r?.specs, r?.weakness, r?.verdict]) : []),
    ...(Array.isArray(s.tutorialSteps) ? s.tutorialSteps.flatMap(t => [t?.title, t?.instruction, t?.tip]) : []),
  ];
  return content.filter(v => typeof v === 'string' && v).join(' ')
    .replace(/\[([^\]]+)\]\(https?:\/\/[^\s)]+\)/g, '$1');
}

export function countArticleWords(article: Pick<ArticleData, 'sections'>): number {
  if (!Array.isArray(article.sections)) return 0;
  const prose = article.sections.filter(Boolean).map(sectionText).join(' ');
  return prose.split(/\s+/).filter(token => /[\p{L}\p{N}]/u.test(token)).length;
}

function hasSubstantiveContent(section:Section):boolean {
  switch(section.type) {
    case 'heading_text': case 'callout': return Boolean(section.body?.trim());
    case 'comparison_table': return Boolean(section.comparisonRows?.some(row=>row.item?.trim()&&(row.bestFor?.trim()||row.verdict?.trim()||row.specs?.trim()||row.strength?.trim()||row.weakness?.trim())));
    case 'product_pick': return Boolean(section.productVerdict?.trim()||section.body?.trim()||section.productPros?.some(p=>p.trim())||section.productCons?.some(p=>p.trim()));
    case 'faq': return Boolean(section.faqItems?.some(f=>f.question?.trim()&&f.answer?.trim()));
    case 'key_takeaways': return Boolean(section.takeaways?.some(t=>t.trim()));
    case 'how_to_steps': return Boolean(section.tutorialSteps?.some(t=>t.instruction?.trim()));
    case 'pros_cons': return Boolean(section.prosList?.some(p=>p.trim())||section.consList?.some(p=>p.trim()));
    default:return false;
  }
}

export function reviewDraft(article: ArticleData) {
  const sections = article.sections;
  const wordCount = countArticleWords(article);
  const issues: string[] = [];
  const notes: string[] = [];
  if(article.researchReview?.warning)notes.push(article.researchReview.warning);
  const supplied = article.publicationOrigin === 'supplied';
  const target = article.targetWordCount || 0;
  const has = (type: Section['type']) => sections.some(s => s.type === type);
  if (supplied) {
    // Finished author-provided articles are not model responses to pad to
    // a template. Short posts, essays and announcements can be complete.
    if (!wordCount || !sections.some(hasSubstantiveContent)) issues.push('Add substantive article content before publishing.');
  } else {
    if (sections.length < 4 || wordCount < 350) issues.push('The response is incomplete.');
    if (target && wordCount < target * 0.75) issues.push('The draft is short for the requested length. Add a worked example or explain a missing step.');
    if (target && wordCount > target * 1.4) notes.push('Check for repetition. The draft is longer than requested.');
    if (!has('key_takeaways')) issues.push('Provide a direct answer in a short takeaways section.');
    if (!has('heading_text')) issues.push('Add explanatory prose.');
    if (!has('faq')) issues.push('Include reader questions with useful answers.');
    if (article.frameworkType === 'howto' && !sections.some(s => (s.tutorialSteps?.length ?? 0) >= 3)) issues.push('Give at least three actionable steps in a how_to_steps section.');
    if (['versus', 'roundup'].includes(article.frameworkType || '') &&
        !sections.some(s => (s.comparisonRows?.length ?? 0) >= 2)) issues.push('Compare at least two options in a comparison_table.');
    if (['review', 'roundup'].includes(article.frameworkType || '') && !has('product_pick')) issues.push('Include a verdict for each researched product.');
    if (article.frameworkType === 'listicle') {
      const requested = Number(article.title.match(/^(\d{1,2})\b/)?.[1]);
      const count = sections.filter(s => s.type === 'heading_text' && /^\d+[.)\s:-]/.test(s.heading || '')).length;
      if (requested && count !== requested) issues.push('Number the ideas individually and match the number promised by the headline.');
    }
  }
  const text = sections.map(sectionText).join('\n');
  if (/\[(?:insert|placeholder|product name|add link)|\b(?:lorem ipsum|as an AI|TODO|TBD)\b|\$XX|example\.com/i.test(text)) issues.push('Remove unfinished placeholders.');
  if (/\b(?:we|I)\s+(?:tested|personally|measured|found in (?:our|my) tests)\b/i.test(text)) {
    if(supplied) notes.push('Confirm personal testing or measurements really occurred and retain their evidence.');
    else issues.push('Remove unsupported first-person testing claims.');
  }
  if (/\b(?:I|we)(?:['’]ve| have)?\s+(?:seen|tried|noticed|remember|watched|spent|used|learned|discovered|found|once)\b|\b(?:in my experience|in our tests|research shows|studies (?:show|suggest))\b/i.test(text))
    notes.push('Verify personal anecdotes and study claims against an identifiable source.');
  if (/\b(?:always|never|guaranteed|everyone|only acceptable|all major|every browser)\b/i.test(text))
    notes.push('Check blanket claims for exceptions and explain where the advice changes.');
  if (/\d\s*(?:%|percent\b|times smaller)/i.test(text))
    notes.push('Check each figure against the source, including what was measured and when.');
  const paragraphs = sections.flatMap(s => s.body?.split(/\n+/).map(p => p.trim().toLowerCase()) || []).filter(p => p.length > 90);
  if (new Set(paragraphs).size !== paragraphs.length) issues.push('Replace repeated paragraphs with distinct evidence.');
  if (!article.description || article.description.length < 60 || article.description.length > 180) notes.push('Check the search description length.');
  if (!article.sources?.length) notes.push('No source pages were used. Verify factual claims before publishing.');
  else if (!sections.some(s => s.sourceIds?.length)) notes.push('The draft lists sources without linking them to individual sections.');
  else if (sections.some(s => s.type === 'heading_text' && !s.sourceIds?.length))
    notes.push('Check uncited paragraphs for factual claims. Original examples may need no source.');
  return { wordCount, issues, notes };
}
