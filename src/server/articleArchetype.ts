export type ArticleArchetype =
  | 'product_roundup'
  | 'single_review'
  | 'comparison'
  | 'howto_tutorial'
  | 'explainer_guide'
  | 'listicle_ideas'
  | 'news_analysis';

export interface ArchetypeMeta {
  id: ArticleArchetype;
  label: string;
  frameworkType: 'roundup' | 'review' | 'versus' | 'howto' | 'listicle' | 'pillar';
  defaultIncludesProducts: boolean;
  defaultCategory: string;
  structurePrompt: string;
}

export const ARCHETYPE_METADATA: Record<ArticleArchetype, ArchetypeMeta> = {
  product_roundup: {
    id: 'product_roundup',
    label: 'Product Buying Guide',
    frameworkType: 'roundup',
    defaultIncludesProducts: true,
    defaultCategory: 'Buying Guide',
    structurePrompt:
      '1. "key_takeaways" identify a distinct use case for each option. 2. "heading_text" relatable intro on what matters in this category. 3. "comparison_table" comparing ALL researched products side-by-side. 4. Individual "product_pick" section for EVERY product in research.products with honest pros, cons, and verdict. 5. "heading_text" buying criteria section. 6. "callout" practical buying tip. 7. "faq" answering all People Also Ask questions.',
  },
  single_review: {
    id: 'single_review',
    label: 'In-Depth Review',
    frameworkType: 'review',
    defaultIncludesProducts: true,
    defaultCategory: 'Review',
    structurePrompt:
      '1. "key_takeaways" Quick Verdict summary (who should buy it and who should skip it). 2. "heading_text" overview & real-world positioning. 3. "heading_text" design, features & daily experience. 4. "pros_cons" balanced strengths vs limitations. 5. "product_pick" verdict summary card (if a physical/software product was reviewed). 6. "callout" practical tip or key alternative. 7. "faq" answering all People Also Ask questions.',
  },
  comparison: {
    id: 'comparison',
    label: 'Head-to-Head Comparison',
    frameworkType: 'versus',
    defaultIncludesProducts: false,
    defaultCategory: 'Comparison',
    structurePrompt:
      '1. "key_takeaways" summarize the most important difference without forcing a winner. 2. "heading_text" framing the core choice clearly. 3. "comparison_table" contrasting the options side-by-side across key decision criteria. 4. Two or three "heading_text" sections comparing the decisive differences in plain English. 5. Only include "product_pick" cards if comparing physical purchasable products; otherwise use a "pros_cons" section. 6. "callout" decision rule of thumb. 7. "faq" answering all People Also Ask questions.',
  },
  howto_tutorial: {
    id: 'howto_tutorial',
    label: 'How-To Guide & Tutorial',
    frameworkType: 'howto',
    defaultIncludesProducts: false,
    defaultCategory: 'How-To Guide',
    structurePrompt:
      '1. "key_takeaways" quick summary of the outcome and core approach. 2. "heading_text" why this approach works and what to prepare beforehand. 3. "how_to_steps" with 5-7 clear, concrete sequential steps (each with title, detailed practical instruction, and an actionable tip). 4. "heading_text" common mistakes and how to troubleshoot them. 5. "callout" (calloutType: "tip") expert shortcut or safety/quality reminder. 6. "faq" answering all People Also Ask questions. Do NOT add product_pick cards unless the user specifically asked for gear.',
  },
  explainer_guide: {
    id: 'explainer_guide',
    label: 'Deep-Dive Explainer',
    frameworkType: 'pillar',
    defaultIncludesProducts: false,
    defaultCategory: 'Guide & Explainer',
    structurePrompt:
      '1. "key_takeaways" crisp 45-60 word direct answer plus 3-4 key facts for readers and AI Overviews. 2. "heading_text" clear introduction grounding the topic in real-world relevance. 3. Three to four rich "heading_text" deep-dive sections unpacking how it works, key evidence/facts from the web research, practical implications, and nuances. 4. "callout" (calloutType: "note") clarifying a common myth or misconception. 5. "faq" answering all People Also Ask questions. Do NOT invent or force product cards.',
  },
  listicle_ideas: {
    id: 'listicle_ideas',
    label: 'Curated List & Ideas',
    frameworkType: 'listicle',
    defaultIncludesProducts: false,
    defaultCategory: 'Ideas & Insights',
    structurePrompt:
      '1. "key_takeaways" quick highlights of the top ideas/places/habits covered. 2. "heading_text" engaging opening setting context. 3. Use the requested number of detailed "heading_text" sections — one per numbered idea/tip/destination — each giving real nuance, concrete details, and practical advice (no thin one-liners). 4. "callout" (calloutType: "tip") summarizing how to put these ideas into action. 5. "faq" answering all People Also Ask questions. Do NOT force product cards.',
  },
  news_analysis: {
    id: 'news_analysis',
    label: 'Trends & Analysis',
    frameworkType: 'pillar',
    defaultIncludesProducts: false,
    defaultCategory: 'Analysis & Trends',
    structurePrompt:
      '1. "key_takeaways" summarize the findings for the requested period. 2. "heading_text" explain what happened, with dates and definitions grounded in the sources. 3. Two to three "heading_text" analysis sections breaking down key drivers, trade-offs, and real-world impact. 4. "pros_cons" weighing opportunities vs risks/challenges. 5. "callout" (calloutType: "note") bottom-line takeaway for readers. 6. "faq" answering all People Also Ask questions. Do NOT force product cards.',
  },
};

const PRODUCT_NOUN_HINTS =
  /\b(headphones|earbuds|chair|chairs|desk|keyboard|mouse|monitor|laptop|phone|camera|lens|coffee maker|espresso|grinder|kettle|blender|vacuum|mattress|pillow|backpack|luggage|shoes|sneakers|watch|smartwatch|microphone|speaker|router|tablet|printer|blender|cookware|skillet|pan|knife|knives|bottle|tumbler|lamp|projector|drone|scooter|bike|treadmill|air purifier|humidifier|app|apps|software|crm|vpn|hosting|tool|tools|gear|gadget|gadgets|under \$\d+)\b/i;

/**
 * Fast, deterministic article archetype detector used as an accurate baseline and fallback
 * whenever the user leaves Article Format on "Auto-Detect".
 */
export function inferArticleArchetype(topic: string): {
  archetype: ArticleArchetype;
  includesProducts: boolean;
  reason: string;
} {
  const t = String(topic || '').trim();
  const lower = t.toLowerCase();

  // 1. Explicit How-To / Tutorial
  if (
    /^(how to|step[- ]by[- ]step|guide to learning|beginner'?s? guide to (building|starting|learning|making|fixing|setting up)|ways to fix|tutorial)/i.test(
      lower
    ) ||
    /\b(how to|step-by-step|walkthrough|tutorial|diy|routine that|for beginners to learn)\b/i.test(lower)
  ) {
    // Unless it's clearly "how to buy/choose the best <product>"
    if (/\b(best|top \d+)\b/i.test(lower) && PRODUCT_NOUN_HINTS.test(lower)) {
      return {
        archetype: 'product_roundup',
        includesProducts: true,
        reason: 'Buying-intent query mentioning specific products/gear.',
      };
    }
    return {
      archetype: 'howto_tutorial',
      includesProducts: false,
      reason: 'Instructional "how-to" query focused on actionable steps rather than shopping.',
    };
  }

  // 2. Explicit Head-to-Head Comparison ("X vs Y", "compare X and Y", "difference between")
  if (/\b(vs\.?|versus|compared to|difference between|which is better)\b/i.test(lower)) {
    const hasProduct = PRODUCT_NOUN_HINTS.test(lower);
    return {
      archetype: 'comparison',
      includesProducts: hasProduct,
      reason: hasProduct
        ? 'Direct head-to-head comparison between products/tools.'
        : 'Conceptual head-to-head comparison between two approaches or options.',
    };
  }

  // 3. Single Product / Service Review
  if (/\b(review|worth it|worth buying|hands-on|pros and cons of)\b/i.test(lower)) {
    return {
      archetype: 'single_review',
      includesProducts: true,
      reason: 'Focused evaluation of a single product, service, or offering.',
    };
  }

  // 4. Product Buying Guide / Roundup ("best X", "top 5 X" WITH product/commercial signals)
  const hasBestOrTop = /\b(best|top\s+\d+|buying guide|roundup|recommendations|under \$\d+|budget)\b/i.test(lower);
  if (hasBestOrTop && PRODUCT_NOUN_HINTS.test(lower)) {
    return {
      archetype: 'product_roundup',
      includesProducts: true,
      reason: 'Commercial buying-guide intent comparing real products or tools.',
    };
  }

  // 5. News / Trends / Industry Analysis
  if (/\b(trends?|news|update|future of|state of|explained|announcement|impact of|market|industry|report|202\d)\b/i.test(lower) && !hasBestOrTop) {
    return {
      archetype: 'news_analysis',
      includesProducts: false,
      reason: 'Timely trend or industry analysis grounded in current web coverage.',
    };
  }

  // 6. Non-Product Curated Listicle ("7 weekend trips...", "10 habits...", "12 ways to...")
  if (
    /^\d+\s+/.test(lower) ||
    /\b(\d+\s+(tips|ways|habits|ideas|reasons|mistakes|places|trips|books|strategies|lessons|rules|signs|principles|examples))\b/i.test(
      lower
    ) ||
    (hasBestOrTop && /\b(places|trips|cities|destinations|habits|tips|ways|strategies|ideas|exercises|foods|recipes|books|movies|podcasts)\b/i.test(lower))
  ) {
    return {
      archetype: 'listicle_ideas',
      includesProducts: false,
      reason: 'Curated editorial list of ideas, places, or habits (non-product).',
    };
  }

  // 7. Generic "Best X" without clear non-product noun — default to product roundup if shopping-like, else explainer
  if (hasBestOrTop) {
    return {
      archetype: 'product_roundup',
      includesProducts: true,
      reason: 'Best-of recommendation query.',
    };
  }

  // 8. Default: Deep-Dive Explainer / Editorial Guide
  return {
    archetype: 'explainer_guide',
    includesProducts: false,
    reason: 'Informational or editorial topic best served by an in-depth structured guide.',
  };
}

export function normalizeArchetype(value: unknown, fallback: ArticleArchetype): ArticleArchetype {
  const s = String(value || '').trim().toLowerCase();
  if (s in ARCHETYPE_METADATA) {
    return s as ArticleArchetype;
  }
  // Map older UI dropdown values gracefully
  if (s === 'buying_guide' || s === 'roundup') return 'product_roundup';
  if (s === 'review') return 'single_review';
  if (s === 'versus') return 'comparison';
  if (s === 'howto') return 'howto_tutorial';
  if (s === 'deep_dive' || s === 'pillar') return 'explainer_guide';
  if (s === 'listicle') return 'listicle_ideas';
  return fallback;
}
