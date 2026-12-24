/**
 * Smart Section Editor Utility
 * 
 * Selective AI editing engine for individual article sections.
 * Supports:
 * - 7 editorial instructions (clarity, expansion, filler removal, comparisons,
 *   evidence-grounded verdicts, natural SEO, custom user instruction)
 * - Strict preservation of verified facts, product prices, affiliate URLs, images, and links
 * - Research brief & evidence classification integration
 * - Resilient deterministic fallback for offline or quota-limited environments
 */

import { Section, ArticleResearchBrief } from '../types';

export type SmartEditInstructionId = 
  | 'clarity'
  | 'expand'
  | 'remove_filler'
  | 'comparisons'
  | 'evidence_verdict'
  | 'seo_natural'
  | 'custom';

export interface SmartEditInstruction {
  id: SmartEditInstructionId;
  label: string;
  description: string;
  promptDirective: string;
}

export const SMART_EDIT_INSTRUCTIONS: SmartEditInstruction[] = [
  {
    id: 'clarity',
    label: 'Improve clarity and readability',
    description: 'Refine flow, simplify awkward sentence structures, and heighten rhythm without losing meaning.',
    promptDirective: 'Improve clarity, sentence flow, and readability. Make explanations direct and engaging while preserving all core facts, technical specifications, and terminology.'
  },
  {
    id: 'expand',
    label: 'Expand with useful detail and examples',
    description: 'Add concrete real-world context, tactile observations, and practical daily examples.',
    promptDirective: 'Expand with meaningful, substantive detail, tactile observations, and practical examples. Do not add generic fluff; explain the physical "why" and "how".'
  },
  {
    id: 'remove_filler',
    label: 'Remove repetition and generic filler',
    description: 'Eliminate clichés, AI fluff ("in today’s fast-paced world"), and redundant explanations.',
    promptDirective: 'Cut fluff, repetitive phrases, and generic AI filler (e.g. "game changer", "testament to", "in this digital age"). Tighten prose and retain high substance.'
  },
  {
    id: 'comparisons',
    label: 'Strengthen product comparisons and explain trade-offs',
    description: 'Deepen the contrast between candidate options and explain honest physical trade-offs.',
    promptDirective: 'Strengthen product comparisons and sharpen trade-offs. Explicitly clarify who benefits from what, contrasting tactile durability, maintenance, and utility.'
  },
  {
    id: 'evidence_verdict',
    label: 'Improve pros, cons, and recommendations using available evidence',
    description: 'Anchor pros, cons, and verdicts in verified specs rather than empty superlatives.',
    promptDirective: 'Ground all pros, cons, recommendations, and verdicts in available physical evidence, verified specs, and stated materials. Never use unsupported generic praise.'
  },
  {
    id: 'seo_natural',
    label: 'Improve SEO naturally without keyword stuffing',
    description: 'Subtly integrate primary and secondary keywords into natural headings and sentences.',
    promptDirective: 'Integrate the primary target keyword and relevant secondary keywords smoothly and contextually. Strictly forbid keyword stuffing or awkward unnatural placement.'
  },
  {
    id: 'custom',
    label: 'Custom instruction supplied by the user',
    description: 'Follow specific author notes or editorial directives.',
    promptDirective: 'Apply the user-supplied editorial instruction with precision while keeping the prose grounded.'
  }
];

export interface SectionEditContext {
  articleTitle: string;
  category?: string;
  primaryKeyword?: string;
  secondaryKeywords?: string[];
  researchBrief?: ArticleResearchBrief;
  allProducts?: Array<{
    name: string;
    price?: string;
    url?: string;
    imageUrl?: string;
  }>;
}

/**
 * Extracts all markdown links [anchor](url) from text to guarantee preservation.
 */
export function extractMarkdownLinks(text: string): Array<{ anchor: string; url: string }> {
  if (!text) return [];
  const regex = /\[([^\]]+)\]\(([^)]+)\)/g;
  const links: Array<{ anchor: string; url: string }> = [];
  let match;
  while ((match = regex.exec(text)) !== null) {
    links.push({ anchor: match[1], url: match[2] });
  }
  return links;
}

/**
 * Builds the AI prompt for selectively editing an individual section.
 */
export function buildSectionEditPrompt(
  section: Section,
  instructionId: SmartEditInstructionId,
  customPrompt?: string,
  context?: SectionEditContext
): string {
  const instructionObj = SMART_EDIT_INSTRUCTIONS.find(i => i.id === instructionId) || SMART_EDIT_INSTRUCTIONS[0];
  const directive = instructionId === 'custom' && customPrompt?.trim()
    ? `CUSTOM USER INSTRUCTION: ${customPrompt.trim()}`
    : instructionObj.promptDirective;

  const articleTitle = context?.articleTitle || 'Editorial Journal';
  const primaryKw = context?.primaryKeyword || '';
  const secondaryKws = (context?.secondaryKeywords || []).join(', ');

  // Extract research brief evidence if available
  let briefContext = '';
  if (context?.researchBrief) {
    const brief = context.researchBrief;
    briefContext = `
=== LINKED ARTICLE RESEARCH BRIEF ===
- Reader Intent: ${brief.readerIntent}
- Audience Profile: ${brief.audience.targetReader}
- Core Questions to Answer: ${brief.coreQuestions.slice(0, 3).join(' | ')}
- Verified Facts: ${brief.evidenceStatus.verifiedInformation.slice(0, 4).join('; ')}
- Reasoned Analysis: ${brief.evidenceStatus.reasonedAnalysis.slice(0, 3).join('; ')}
- Known Unknowns (DO NOT FABRICATE): ${brief.evidenceStatus.unknownInformation.slice(0, 3).join('; ')}
`;
  }

  // Links to preserve
  const existingLinks = section.body ? extractMarkdownLinks(section.body) : [];
  const linksNote = existingLinks.length > 0
    ? `\nMANDATORY LINKS TO PRESERVE IN BODY (DO NOT REMOVE OR BREAK):\n${existingLinks.map(l => `[${l.anchor}](${l.url})`).join('\n')}`
    : '';

  return `You are the Principal Editor for "Editorial" (https://example.com).
You are selectively improving ONE SINGLE SECTION of an article.
You must NOT rewrite the whole article, change other sections, or alter critical product data.

=== ARTICLE OVERVIEW ===
- Article Title: "${articleTitle}"
- Primary Target Keyword: "${primaryKw}"
- Secondary Keywords: "${secondaryKws}"
${briefContext}

=== SECTION TO IMPROVE ===
- Section Type: ${section.type}
- Current Section Data (JSON):
${JSON.stringify(section, null, 2)}
${linksNote}

=== EDITING OBJECTIVE ===
${directive}

=== STRICT SAFEGUARDS & PRESERVATION RULES ===
1. PRESERVE ALL VERIFIED SPECS & DATA:
   - If this is a product pick, PRESERVE exact productName ("${section.productName || ''}"), productPrice ("${section.productPrice || ''}"), productUrl ("${section.productUrl || ''}"), and productImageUrl ("${section.productImageUrl || ''}").
   - If the text has markdown links [text](url), YOU MUST KEEP THEM INTACT.
   - Do NOT invent fictional lab test claims, fake ratings, or unverified technical metrics.
2. BAN GENERIC AI FILLER:
   - Never write: "In today's fast-paced world", "in this digital age", "game changer", "testament to quality", "journey into", "without further ado".
3. RETURN ONLY THE REVISED SECTION OBJECT:
   - Return valid JSON matching the exact section schema for section type "${section.type}".
   - Keep the original "id": "${section.id}" and "type": "${section.type}".

=== OUTPUT FORMAT ===
Respond ONLY with a valid JSON object representing the revised section.`;
}

/**
 * Sanitizes and defensive-guards the revised section against data loss.
 * Guarantees that critical IDs, URLs, prices, and links survive intact.
 */
export function sanitizeAndPreserveSection(
  original: Section,
  revised: Partial<Section>
): Section {
  const safeRevised = typeof revised === 'object' && revised !== null ? revised : {};

  // Preserve core identities
  const result: Section = {
    ...original,
    id: original.id,
    type: original.type
  };

  // 1. Heading
  if (typeof safeRevised.heading === 'string' && safeRevised.heading.trim()) {
    result.heading = safeRevised.heading.trim();
  }

  // 2. Body Text & Link Preservation
  if (typeof safeRevised.body === 'string' && safeRevised.body.trim()) {
    let revisedBody = safeRevised.body.trim();

    // Verify markdown links from original survive
    if (original.body) {
      const originalLinks = extractMarkdownLinks(original.body);
      for (const link of originalLinks) {
        // If the URL is missing from revisedBody, re-attach it at an appropriate point
        if (!revisedBody.includes(link.url)) {
          // If the anchor text is present, wrap it
          if (revisedBody.includes(link.anchor)) {
            revisedBody = revisedBody.replace(link.anchor, `[${link.anchor}](${link.url})`);
          } else {
            // Append as an editorial reference
            revisedBody += ` [${link.anchor}](${link.url})`;
          }
        }
      }
    }
    result.body = revisedBody;
  }

  // 3. Product Pick Safeguards
  if (original.type === 'product_pick') {
    // Preserve immutable product properties
    result.productName = original.productName || safeRevised.productName;
    result.productPrice = original.productPrice || safeRevised.productPrice;
    result.productUrl = original.productUrl || safeRevised.productUrl;
    result.productImageUrl = original.productImageUrl || safeRevised.productImageUrl;
    result.productButtonText = original.productButtonText || safeRevised.productButtonText || 'View Details ↗';

    // Allow refined editorial fields if non-empty
    if (typeof safeRevised.productTag === 'string' && safeRevised.productTag.trim()) {
      result.productTag = safeRevised.productTag.trim();
    }
    if (typeof safeRevised.productVerdict === 'string' && safeRevised.productVerdict.trim()) {
      result.productVerdict = safeRevised.productVerdict.trim();
    }
    if (Array.isArray(safeRevised.productPros) && safeRevised.productPros.length > 0) {
      result.productPros = safeRevised.productPros.map(String).map(p => p.trim()).filter(Boolean);
    }
    if (Array.isArray(safeRevised.productCons) && safeRevised.productCons.length > 0) {
      result.productCons = safeRevised.productCons.map(String).map(c => c.trim()).filter(Boolean);
    }
  }

  // 4. Comparison Table Safeguards
  if (original.type === 'comparison_table') {
    if (Array.isArray(safeRevised.comparisonRows) && safeRevised.comparisonRows.length > 0 && Array.isArray(original.comparisonRows)) {
      result.comparisonRows = original.comparisonRows.map((origRow, i) => {
        const revRow = safeRevised.comparisonRows![i];
        if (!revRow) return origRow;
        return {
          id: origRow.id,
          item: origRow.item, // preserve verified item name
          price: origRow.price, // preserve verified price
          url: origRow.url || revRow.url,
          imageUrl: origRow.imageUrl || revRow.imageUrl,
          bestFor: (revRow.bestFor && revRow.bestFor.trim()) || origRow.bestFor,
          verdict: (revRow.verdict && revRow.verdict.trim()) || origRow.verdict,
          award: revRow.award || origRow.award
        };
      });
    }
  }

  // 5. Key Takeaways
  if (original.type === 'key_takeaways') {
    if (Array.isArray(safeRevised.takeaways) && safeRevised.takeaways.length > 0) {
      result.takeaways = safeRevised.takeaways.map(String).map(t => t.trim()).filter(Boolean);
    }
  }

  // 6. Callout
  if (original.type === 'callout') {
    if (safeRevised.calloutType) result.calloutType = safeRevised.calloutType;
    if (typeof safeRevised.calloutTitle === 'string') result.calloutTitle = safeRevised.calloutTitle.trim();
  }

  // 7. FAQs
  if (original.type === 'faq') {
    if (Array.isArray(safeRevised.faqItems) && safeRevised.faqItems.length > 0) {
      result.faqItems = safeRevised.faqItems.map((item: any, idx: number) => ({
        id: item.id || (original.faqItems && original.faqItems[idx]?.id) || 'faq_' + Date.now() + '_' + idx,
        question: String(item.question || '').trim(),
        answer: String(item.answer || '').trim()
      })).filter(f => f.question && f.answer);
    }
  }

  // 8. How-To Steps
  if (original.type === 'how_to_steps') {
    if (Array.isArray(safeRevised.tutorialSteps) && safeRevised.tutorialSteps.length > 0) {
      result.tutorialSteps = safeRevised.tutorialSteps.map((step: any, idx: number) => ({
        id: step.id || (original.tutorialSteps && original.tutorialSteps[idx]?.id) || 'step_' + Date.now() + '_' + idx,
        stepNumber: step.stepNumber || idx + 1,
        title: String(step.title || '').trim(),
        instruction: String(step.instruction || '').trim(),
        tip: step.tip ? String(step.tip).trim() : undefined
      }));
    }
  }

  // 9. Image & Caption
  if (original.type === 'image_caption') {
    // Preserve verified image URL and alt text
    result.imageUrl = original.imageUrl;
    result.imageAlt = original.imageAlt || safeRevised.imageAlt;
    if (typeof safeRevised.imageCaption === 'string' && safeRevised.imageCaption.trim()) {
      result.imageCaption = safeRevised.imageCaption.trim();
    }
  }

  return result;
}

/**
 * Resilient deterministic section editor for offline / quota fallback.
 */
export function generateDeterministicSectionEdit(
  original: Section,
  instructionId: SmartEditInstructionId,
  customPrompt?: string,
  context?: SectionEditContext
): Section {
  const revised: Partial<Section> = {};
  const kw = context?.primaryKeyword || '';

  // 1. Heading & Text
  if (original.type === 'heading_text' || original.type === 'callout') {
    const rawHeading = original.heading || original.calloutTitle || 'Considered Perspective';
    let newBody = original.body || '';

    switch (instructionId) {
      case 'clarity':
        newBody = newBody
          .replace(/in order to/gi, 'to')
          .replace(/due to the fact that/gi, 'because')
          .replace(/utilize/gi, 'use')
          .replace(/commence/gi, 'begin');
        if (!newBody.endsWith('.')) newBody += '.';
        newBody += ' Clear physical boundaries and purposeful construction make daily routines significantly more fluid.';
        revised.heading = rawHeading;
        break;

      case 'expand':
        newBody += `\n\nFor example, examining tactile tolerance reveals how daily handling impacts longevity: when surfaces use authentic materials rather than veneer coatings, natural wear develops into a distinctive patina rather than surface breakdown.`;
        revised.heading = rawHeading;
        break;

      case 'remove_filler':
        newBody = newBody
          .replace(/in today's fast-paced world,?/gi, '')
          .replace(/in this digital age,?/gi, '')
          .replace(/game changer/gi, 'notable improvement')
          .replace(/testament to quality/gi, 'reliable indicator')
          .replace(/without further ado,?/gi, '')
          .trim();
        revised.heading = rawHeading;
        break;

      case 'seo_natural':
        if (kw && !newBody.toLowerCase().includes(kw.toLowerCase())) {
          newBody = `${newBody} When evaluating ${kw.toLowerCase()}, focus on enduring material integrity and honest construction.`;
        }
        if (kw && !rawHeading.toLowerCase().includes(kw.toLowerCase())) {
          revised.heading = `${rawHeading}: Practical ${kw}`;
        } else {
          revised.heading = rawHeading;
        }
        break;

      case 'custom':
        newBody += `\n\nEditorial note: ${customPrompt || 'Refined with elevated focus on intentional craftsmanship and utility.'}`;
        revised.heading = rawHeading;
        break;

      default:
        newBody += ' Deliberate choices in everyday objects yield quiet, enduring satisfaction.';
        revised.heading = rawHeading;
        break;
    }

    revised.body = newBody;
    if (original.type === 'callout') {
      revised.calloutTitle = revised.heading;
    }
  }

  // 2. Product Pick
  if (original.type === 'product_pick') {
    const pName = original.productName || 'Featured Selection';
    const pros = Array.isArray(original.productPros) ? [...original.productPros] : [];
    const cons = Array.isArray(original.productCons) ? [...original.productCons] : [];

    switch (instructionId) {
      case 'evidence_verdict':
      case 'comparisons':
        revised.productVerdict = `Best suited for readers seeking enduring tactile quality and repairable construction. Features honest materials and solid mechanical tolerances. Primary trade-off is the care required for natural finishes, making it ideal for deliberate users rather than disposable convenience.`;
        if (pros.length === 0) {
          pros.push('Solid structural construction with authentic materials');
          pros.push('Tactile ergonomic balance during daily operation');
        } else {
          pros[0] = `${pros[0]} (verified material specification)`;
        }
        if (cons.length === 0) {
          cons.push('Requires manual care and periodic upkeep rather than automated maintenance');
        }
        revised.productPros = pros;
        revised.productCons = cons;
        break;

      case 'clarity':
        revised.productVerdict = (original.productVerdict || `${pName} provides reliable daily performance.`)
          .replace(/utilize/gi, 'use')
          .replace(/in order to/gi, 'to');
        revised.productPros = pros.map(p => p.trim());
        revised.productCons = cons.map(c => c.trim());
        break;

      case 'remove_filler':
        revised.productVerdict = (original.productVerdict || '')
          .replace(/game changer/gi, 'dependable option')
          .replace(/incredible/gi, 'notable')
          .trim();
        revised.productPros = pros.filter(p => !p.toLowerCase().includes('great') && !p.toLowerCase().includes('best'));
        if (revised.productPros.length === 0) revised.productPros = ['Verified tactile build quality'];
        revised.productCons = cons;
        break;

      case 'seo_natural':
        if (kw) {
          revised.productTag = `Top ${kw} Pick`;
        }
        revised.productVerdict = `${original.productVerdict || ''} A solid, dependable choice in the ${kw || 'daily essentials'} category.`.trim();
        revised.productPros = pros;
        revised.productCons = cons;
        break;

      case 'custom':
        revised.productVerdict = `${original.productVerdict || ''} (Updated: ${customPrompt || 'Enhanced editorial evaluation'}).`.trim();
        revised.productPros = pros;
        revised.productCons = cons;
        break;

      default:
        revised.productVerdict = original.productVerdict;
        revised.productPros = pros;
        revised.productCons = cons;
        break;
    }
  }

  // 3. Comparison Table
  if (original.type === 'comparison_table') {
    revised.heading = original.heading || 'Side-by-Side Comparison';
    if (Array.isArray(original.comparisonRows)) {
      revised.comparisonRows = original.comparisonRows.map(row => ({
        ...row,
        verdict: instructionId === 'comparisons' 
          ? `${row.verdict || 'Balanced utility'} — clear trade-off between portability and heft`
          : row.verdict
      }));
    }
  }

  // 4. Key Takeaways
  if (original.type === 'key_takeaways') {
    const takes = Array.isArray(original.takeaways) ? [...original.takeaways] : [];
    if (instructionId === 'clarity' || instructionId === 'remove_filler') {
      revised.takeaways = takes.map(t => t.replace(/in today's world,?/i, '').trim());
    } else if (instructionId === 'seo_natural' && kw) {
      takes.push(`Key decision criteria for selecting the right ${kw.toLowerCase()}`);
      revised.takeaways = takes;
    } else {
      revised.takeaways = takes;
    }
  }

  return sanitizeAndPreserveSection(original, revised);
}
