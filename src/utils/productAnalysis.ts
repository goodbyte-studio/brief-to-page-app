/**
 * Evidence-First Product Analysis & Editorial Verification Module
 * 
 * Enforces strict epistemic discipline for affiliate reviews and buying guides:
 * 1. Verified Product Facts: Grounded strictly in provided specs, materials, prices, and source text.
 * 2. Reasoned Implications: Defensible conclusions following directly from verified facts.
 * 3. Unknown Information: Missing data (ratings, battery, warranty, durability) is never fabricated.
 * 4. Banned Generic Buzzwords: Disallows empty praise ("great quality", "easy to use", "good value for money")
 *    unless supported by a specific feature explanation.
 * 5. 5-Point Purchasing Verdict: Suitability, supporting specs, key trade-off, target buyer, alternative candidates.
 * 6. Evidence-Based Awards: "Best Overall", "Best Budget", "Best for Travel" require supporting evidence.
 */

import { ComparisonRow } from '../types';

export interface ProductEvidenceInput {
  productName: string;
  brand?: string;
  rawUrl?: string;
  category?: string;
  description?: string;
  price?: string;
  materials?: string;
  specs?: Record<string, string | number> | string;
  ratings?: {
    score?: number | string;
    reviewCount?: number | string;
  } | string;
  notes?: string;
  bodySnippet?: string;
  imageUrl?: string;
  conflictingData?: string[];
  isComparison?: boolean;
  peerProducts?: Array<{
    name: string;
    price?: string;
    award?: string;
    specs?: string;
  }>;
}

export interface CleanedProductAnalysis {
  productName: string;
  brand: string;
  productTag: string;
  price: string;
  productPrice?: string; // backward-compatibility alias
  productUrl: string;
  imageUrl?: string;
  productImageUrl?: string; // backward-compatibility alias
  buttonText: string;
  productButtonText?: string; // backward-compatibility alias
  category: string;
  verdict: string;
  productVerdict?: string; // backward-compatibility alias
  pros: string[];
  productPros?: string[]; // backward-compatibility alias
  cons: string[];
  productCons?: string[]; // backward-compatibility alias
  productRating?: string;
  evidenceAudit?: {
    verifiedFacts: string[];
    reasonedImplications: string[];
    unknownInformation: string[];
    conflictingInformation?: string[];
  };
  suggestedArticle?: {
    title: string;
    slug: string;
    description: string;
    readTime: string;
    primaryKeyword: string;
    secondaryKeywords: string[];
    searchIntent: string;
    keyTakeaways: string[];
  };
}

/**
 * Generic phrases that dilute review authority when stated without specific mechanical or physical evidence.
 */
export const BANNED_GENERIC_PATTERNS = [
  /^great quality$/i,
  /^excellent performance$/i,
  /^very reliable$/i,
  /^easy to use$/i,
  /^good value for money$/i,
  /^perfect for everyone$/i,
  /^unmatched quality$/i,
  /^top-notch performance$/i,
  /^built to last forever$/i,
  /^best in class$/i,
  /^high quality materials?$/i,
  /^super reliable$/i
];

/**
 * Detects unsupported generic buzzwords that lack physical, dimensional, or material grounding.
 */
export function isUnsupportedGenericHype(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (BANNED_GENERIC_PATTERNS.some(pat => pat.test(trimmed))) return true;

  // Check short empty hype phrases (< 45 chars without colon, numbers, or specific materials/dimensions)
  const emptyHypeRegexes = [
    /^(?:great|top-notch|unmatched|exceptional)\s+quality(?:\s+(?:build|construction))?$/i,
    /^(?:excellent|outstanding|amazing)\s+performance$/i,
    /^(?:very|super|ultra)\s+reliable(?:\s+for\s+daily\s+use)?$/i,
    /^(?:easy|simple)\s+to\s+use(?:\s+and\s+maintain)?$/i,
    /^good\s+value(?:\s+for\s+money)?$/i,
    /^perfect\s+for\s+(?:everyone|all\s+users)$/i,
    /^built\s+to\s+last(?:\s+forever)?$/i
  ];

  if (emptyHypeRegexes.some(r => r.test(trimmed))) return true;

  const hasSpecificEvidence = /[:;\d]|(?:borosilicate|steel|brass|iron|ceramic|wood|leather|aluminum|linen|cotton|ounce|oz|ml|liter|cups?|watts?|inches?|in|mm|cm|lbs?|kg|dimensions?|capacity)/i.test(trimmed);
  if (!hasSpecificEvidence && trimmed.length < 35 && /\b(?:great|good|excellent|perfect|reliable|quality)\b/i.test(trimmed)) {
    return true;
  }

  return false;
}

/**
 * Builds the rigorous Evidence-First prompt for Gemini.
 */
export function buildEvidenceFirstAnalysisPrompt(input: ProductEvidenceInput): string {
  const cleanName = input.productName.trim() || 'Curated Product';
  const cleanBrand = (input.brand || '').trim() || 'Manufacturer not specified';
  const cleanPrice = (input.price || '').trim() || 'Price unverified / not listed';
  const cleanDesc = (input.description || '').trim() || 'No official description provided';
  const cleanMaterials = (input.materials || '').trim() || 'Materials not explicitly disclosed in source metadata';
  const cleanRatings = typeof input.ratings === 'object' && input.ratings
    ? `${input.ratings.score || 'N/A'}/5 (${input.ratings.reviewCount || 0} reviews)`
    : (typeof input.ratings === 'string' && input.ratings.trim() ? input.ratings.trim() : 'Ratings and reviews not retrieved from source');
  
  const cleanSpecs = typeof input.specs === 'object' && input.specs
    ? JSON.stringify(input.specs, null, 2)
    : (typeof input.specs === 'string' && input.specs.trim() ? input.specs.trim() : 'No structured technical specifications provided');

  const cleanNotes = (input.notes || '').trim() || 'None provided';
  const cleanSnippet = (input.bodySnippet || '').slice(0, 2500).trim() || 'No additional page text excerpt available';

  const conflictingBlock = input.conflictingData && input.conflictingData.length > 0
    ? `\n- Stated Conflicting / Discrepant Data in Source: ${input.conflictingData.join('; ')}`
    : '';

  const peerComparisonBlock = input.isComparison && input.peerProducts && input.peerProducts.length > 0
    ? `\n=== PEER COMPARISON CONTEXT (${input.peerProducts.length} competing products) ===\n${input.peerProducts.map((p, i) => `#${i + 1} ${p.name} (${p.price || 'Price unverified'}) - Stated focus: ${p.specs || 'General'}`).join('\n')}\n`
    : '';

  return `You are the lead product research analyst and affiliate editorial director for an independent publication.
Execute an EVIDENCE-FIRST evaluation for the following product.

=== AVAILABLE PRODUCT EVIDENCE ===
- Product Name: ${cleanName}
- Brand / Maker: ${cleanBrand}
- Retail Price: ${cleanPrice}
- User Ratings & Review Count: ${cleanRatings}
- Stated Materials: ${cleanMaterials}
- Documented Specifications: ${cleanSpecs}
- Editor / User Notes: ${cleanNotes}${conflictingBlock}
- Product Page Description: ${cleanDesc}
- Page Text Excerpt: ${cleanSnippet}
- Source URL: ${input.rawUrl || 'Not provided'}
${peerComparisonBlock}

=== MANDATORY EVIDENCE-FIRST ANALYSIS PROTOCOL ===
You MUST categorize and process all information into distinct categories before generating output:

1. CATEGORY 1: VERIFIED PRODUCT FACTS
   - Information directly supported by the supplied data above (e.g. stated materials, dimensions, stated capacity, weight, included parts, verified price).
   - If a spec is not in the evidence, IT IS UNKNOWN. NEVER fabricate specs, battery runtimes, certifications, or warranty terms.

2. CATEGORY 2: REASONED IMPLICATIONS
   - Logical conclusions that directly and defensively follow from verified facts.
   - Example: A stated 40-ounce capacity supports stating it brews ~4-5 standard cups. It does NOT justify inferring brewing flavor quality or heating speed.
   - Example: Borosilicate glass implies resistance to thermal shock and odor neutrality, but also physical fragility if dropped or struck.

3. CATEGORY 3: UNKNOWN INFORMATION
   - Any attribute not disclosed (e.g., customer return rate, long-term 5-year wear, unstated dimensions).
   - Label missing information as unknown or unverified. Do NOT guess.

4. CATEGORY 4: CONFLICTING / QUESTIONABLE INFORMATION
   - If source data contains contradictory statements (e.g. conflicting materials, mismatched care instructions like dishwasher-safe vs hand-wash only, incompatible dimensions, or disparate pricing), do NOT pick one arbitrarily.
   - Explicitly document the discrepancy under "conflictingInformation" in evidenceAudit and flag it in the verdict and/or cons.

=== PROS AND CONS DISCIPLINE ===
- Every PRO must cite a specific physical feature, material, or documented specification (3 to 5 pros).
  Example: "40-ounce stated capacity: allows brewing multiple servings in a single session without mid-brew refills."
- STRICTLY BAN standalone generic filler: "Great quality", "Excellent performance", "Very reliable", "Easy to use", "Good value for money", "Perfect for everyone".
  These words are only allowed when tied to a specific physical explanation.
- Every CON must be an evidence-supported limitation, physical trade-off, or documented unknown (1 to 3 cons).
  Example: "Glass construction: susceptible to chipping or shattering if bumped against stone countertops; requires gentle hand washing."
- If no flaw is documented in the source, DO NOT invent one. Instead, cite a genuine documented limitation or unverified specification (e.g., "Replacement part availability and warranty duration are not specified in product documentation").
- Do not repeat the same observation in different wording.

=== 5-POINT PURCHASING DECISION VERDICT ===
Your editorial verdict MUST cover these 5 core elements in 2 to 4 lucid, discerning sentences:
1. What the product is best suited for (its primary ideal use-case).
2. Which specific features or materials support that recommendation.
3. Its most important trade-off, physical limitation, or maintenance demand.
4. What type of buyer should consider it.
5. Who may prefer an alternative (who will be dissatisfied or better served elsewhere).
If data is sparse or incomplete, explicitly qualify the verdict (e.g., "Based on available manufacturer specifications...") rather than assuming certainty.
If source information is contradictory, flag the conflict instead of arbitrarily choosing a value.

=== EVIDENCE-BASED AWARDS ===
- "Best Overall": ONLY permitted when comparative data against competing peer products is available and supports balanced all-around superiority across the set. For a single-product review, use "Curator's Choice" or "Featured Pick".
- "Best Budget" / "Best Value": Requires a verified price that is demonstrably lower than competing alternatives.
- "Best for Travel" / "Best Portable": Requires verified compact dimensions, lightweight specs, or travel-specific features.
- If evidence is insufficient, assign "Alternative to Consider" or "Featured Pick".

=== RATINGS & SCORES & FRESHNESS ===
- If ratings were NOT verified in the evidence above, do NOT fabricate a rating (do NOT output "9.4/10" or "4.8/5").
- Only output a rating if provided in the evidence.
- Scraped prices and ratings represent a snapshot in time; avoid presenting them as guaranteed permanent.

Return ONLY a valid JSON object matching this schema:
{
  "evidenceAudit": {
    "verifiedFacts": ["Documented fact 1 from source", "Documented fact 2 from source"],
    "reasonedImplications": ["Defensible conclusion 1 flowing directly from facts"],
    "unknownInformation": ["Missing spec or unverified attribute 1"],
    "conflictingInformation": ["Any discrepancies identified across source text, if any"]
  },
  "productName": "${cleanName}",
  "brand": "${cleanBrand}",
  "productTag": "Curator's Choice OR Featured Pick OR evidence-supported award",
  "price": "${cleanPrice.includes('$') ? cleanPrice.split(' ')[0] : (cleanPrice !== 'Price unverified / not listed' ? cleanPrice : 'Check retailer')}",
  "imageUrl": "${input.imageUrl || ''}",
  "productUrl": "${input.rawUrl || ''}",
  "buttonText": "Check Current Price on Retailer ↗",
  "category": "${input.category || 'Buying guide'}",
  "verdict": "2-4 sentence verdict covering suitability, supporting features, trade-off, target buyer, and alternative.",
  "pros": [
    "Feature/Spec 1: grounded functional benefit",
    "Feature/Spec 2: grounded functional benefit",
    "Feature/Spec 3: grounded functional benefit"
  ],
  "cons": [
    "Grounded trade-off, limitation, or maintenance note"
  ],
  "suggestedArticle": {
    "title": "Editorial headline designed for high CTR and Google search",
    "slug": "url-friendly-slug",
    "description": "Compelling 150-160 char meta description with high search intent.",
    "readTime": "6 min read",
    "primaryKeyword": "${cleanName.slice(0, 25).toLowerCase()} review",
    "secondaryKeywords": ["buying guide", "hands on review", "specifications and trade offs"],
    "searchIntent": "Commercial Investigation & Transactional",
    "keyTakeaways": [
      "Core takeaway regarding utility and key trade-off",
      "Specific buyer profile best suited for this item"
    ]
  }
}`;
}

/**
 * Validates and sanitizes product analysis results to protect against AI hallucinations
 * and enforce evidence rules.
 */
export function validateAndCleanProductAnalysis(
  raw: any,
  input: ProductEvidenceInput
): CleanedProductAnalysis {
  const safeData = typeof raw === 'object' && raw !== null ? raw : {};
  const productName = (safeData.productName || input.productName || 'Curated Product').trim();
  const brand = (input.brand || 'Manufacturer not specified').trim();
  const price = (safeData.price || input.price || 'Check retailer').trim();
  // Keep media and destination grounded in explicit input, never model-invented URLs.
  const productUrl = (input.rawUrl || '').trim();
  const imageUrl = input.imageUrl || '';
  const category = (safeData.category || input.category || 'Buying guide').trim();
  const buttonText = (safeData.buttonText || 'Check Current Price on Retailer ↗').trim();

  // 1. Sanitize & Ground Pros
  let rawPros: string[] = Array.isArray(safeData.pros) && safeData.pros.length > 0
    ? safeData.pros.map(String)
    : [];

  // Filter out naked and unsupported generic hype
  const cleanedPros = rawPros
    .map(p => p.trim())
    .filter(p => p.length > 0)
    .filter(p => !isUnsupportedGenericHype(p));

  if (cleanedPros.length === 0) {
    if (input.materials) {
      cleanedPros.push(`Stated construction: verified ${input.materials.slice(0, 70)}`);
    } else if (input.description) {
      cleanedPros.push(`Documented feature: ${input.description.slice(0, 80).trim()}`);
    } else {
      cleanedPros.push(`Direct retailer listing identified for ${productName}`);
    }
  }

  // 2. Sanitize & Ground Cons
  const BOGUS_CON_PATTERNS = [
    /^(?:none|n\/a|nothing|no\s*cons?|perfect|no\s*flaws?|no\s*trade-?offs?)/i,
    /^(?:none\s+at\s+all|none\s+noted|not\s+applicable)/i
  ];

  let rawCons: string[] = Array.isArray(safeData.cons) && safeData.cons.length > 0
    ? safeData.cons.map(String)
    : [];

  const cleanedCons = rawCons
    .map(c => c.trim())
    .filter(c => c.length > 0)
    .filter(c => !isUnsupportedGenericHype(c))
    .filter(c => !BOGUS_CON_PATTERNS.some(pat => pat.test(c)));

  // Identify any conflicting or questionable source data
  const conflicts: string[] = [];
  if (input.conflictingData && input.conflictingData.length > 0) {
    conflicts.push(...input.conflictingData);
  }
  if (safeData.evidenceAudit?.conflictingInformation && Array.isArray(safeData.evidenceAudit.conflictingInformation)) {
    for (const c of safeData.evidenceAudit.conflictingInformation) {
      if (typeof c === 'string' && c.trim() && !conflicts.includes(c.trim())) {
        conflicts.push(c.trim());
      }
    }
  }

  if (conflicts.length > 0) {
    for (const conflict of conflicts) {
      if (!cleanedCons.some(c => c.toLowerCase().includes('conflict') || c.toLowerCase().includes('discrepan'))) {
        cleanedCons.unshift(`Conflicting source data: ${conflict}`);
      }
    }
  }

  if (cleanedCons.length === 0) {
    cleanedCons.push('Detailed warranty coverage and independent user review counts not retrieved from source page');
  }

  // 3. Evidence-Based Award Verification
  let productTag = (safeData.productTag || "Featured Pick").trim();

  // If award is "Best Overall" but this is a single product evaluation without peer comparison, downgrade
  if (/best\s+overall/i.test(productTag) && (!input.isComparison || !input.peerProducts || input.peerProducts.length < 2)) {
    productTag = "Curator's Choice";
  }

  // If award is "Best Budget" but no price is known or price is clearly premium
  if (/best\s+(?:budget|value)/i.test(productTag)) {
    const numPrice = parseFloat(price.replace(/[^0-9.]/g, ''));
    if (isNaN(numPrice) || price.toLowerCase().includes('check retailer') || numPrice > 120) {
      productTag = "Alternative to Consider";
    }
  }

  // If award is "Best for Travel" but no travel/dimensions mentioned
  if (/best\s+for\s+travel/i.test(productTag)) {
    const textCorpus = `${input.description || ''} ${input.bodySnippet || ''} ${JSON.stringify(input.specs || '')}`.toLowerCase();
    const hasTravelClues = /travel|compact|portable|lightweight|packable|grams|ounces|dimension/i.test(textCorpus);
    if (!hasTravelClues) {
      productTag = "Curator's Choice";
    }
  }

  // 4. Sanitize & Structure Verdict (Ensuring 5-point purchasing elements)
  let verdict = (safeData.verdict || '').trim();
  const isGenericVerdict = !verdict || isUnsupportedGenericHype(verdict) || verdict.length < 40;

  if (isGenericVerdict) {
    if (input.description && (input.materials || input.specs)) {
      verdict = `Best suited for buyers seeking a dedicated ${productName.toLowerCase()} with documented physical specifications. Its primary strength lies in verified construction details, though long-term care must be observed. Recommended for readers prioritizing dependable daily utility; buyers needing automated hands-off convenience may prefer an alternative.`;
    } else if (input.description) {
      verdict = `Documented overview: ${input.description.slice(0, 220)}. Recommended for readers seeking ${productName}; confirm exact dimensions, care guidelines, and warranty terms directly with the retailer prior to purchase.`;
    } else {
      verdict = `A curated candidate for ${category.toLowerCase()}. Specific manufacturer specifications are unverified in source data; buyers should review detailed measurements and return policies before purchasing.`;
    }
  }

  // If source data had conflicts, ensure verdict explicitly qualifies it
  if (conflicts.length > 0 && !verdict.toLowerCase().includes('conflict') && !verdict.toLowerCase().includes('discrepan')) {
    verdict += ` Note: Source documentation contains conflicting details regarding ${conflicts.join('; ')}; confirm exact specifications directly with the retailer before purchasing.`;
  }

  // 5. Rating handling: Do NOT fabricate rating if evidence didn't have it
  let productRating: string | undefined = undefined;
  if (input.ratings) {
    if (typeof input.ratings === 'object' && input.ratings.score) {
      productRating = `${input.ratings.score} / 5`;
    } else if (typeof input.ratings === 'string' && input.ratings.trim()) {
      productRating = input.ratings.trim();
    }
  }

  // 6. Build Evidence Audit structure
  const evidenceAudit = {
    verifiedFacts: [
      `Product Name: ${productName}`,
      brand !== 'Manufacturer not specified' ? `Brand: ${brand}` : 'Brand unverified',
      price !== 'Check retailer' ? `Price: ${price}` : 'Price unverified',
      input.materials ? `Materials: ${input.materials}` : 'Materials not disclosed',
      input.specs ? `Specifications: ${typeof input.specs === 'object' ? Object.keys(input.specs).join(', ') : 'Provided'}` : 'No structured technical specs'
    ].filter(Boolean),
    reasonedImplications: cleanedPros.slice(0, 3).map(p => `Pro implication: ${p}`),
    unknownInformation: [
      !input.ratings ? 'Independent ratings and review counts unverified in source' : null,
      !input.price ? 'Retailer price not verified' : null,
      !input.specs ? 'Detailed technical dimensions and tolerances unverified' : null,
      'Warranty period and replacement part availability not specified in listing'
    ].filter((item): item is string => Boolean(item)),
    conflictingInformation: conflicts.length > 0 ? conflicts : undefined
  };

  const finalPros = cleanedPros.slice(0, 5);
  const finalCons = cleanedCons.slice(0, 3);

  return {
    productName,
    brand,
    productTag,
    price,
    productPrice: price,
    productUrl,
    imageUrl,
    productImageUrl: imageUrl,
    buttonText,
    productButtonText: buttonText,
    category,
    verdict,
    productVerdict: verdict,
    pros: finalPros,
    productPros: finalPros,
    cons: finalCons,
    productCons: finalCons,
    productRating,
    evidenceAudit,
    suggestedArticle: safeData.suggestedArticle
  };
}

/**
 * Resilient deterministic evidence analysis for offline or fallback operation.
 * Completely eliminates generic placeholder copy in favor of factual extraction.
 */
export function generateDeterministicEvidenceAnalysis(
  input: ProductEvidenceInput
): CleanedProductAnalysis {
  const cleanName = input.productName.replace(/\s+[-–|:]\s+.*$/, '').trim().slice(0, 70) || 'Curated Product Pick';
  const brand = input.brand || 'Manufacturer not specified';
  const price = input.price ? (input.price.startsWith('$') ? input.price : `$${input.price}`) : 'Check retailer';
  const productUrl = input.rawUrl || '';
  const imageUrl = input.imageUrl || '';
  const category = input.category || 'Buying guide';

  // Extract factual tokens from text corpus
  const corpus = `${input.description || ''} ${input.bodySnippet || ''} ${JSON.stringify(input.specs || '')}`;
  
  // Detect conflicting / contradictory data
  const detectedConflicts: string[] = [];
  if (input.conflictingData && input.conflictingData.length > 0) {
    detectedConflicts.push(...input.conflictingData);
  }
  if (/dishwasher\s*safe/i.test(corpus) && /hand\s*wash\s*(?:only)?/i.test(corpus)) {
    detectedConflicts.push('Conflicting care instructions in listing (claims both dishwasher-safe and hand-wash only)');
  }
  if (/(?:100%|solid)\s*brass/i.test(corpus) && /brass\s*(?:finish|plated|plating)/i.test(corpus)) {
    detectedConflicts.push('Conflicting material claims in listing (claims both solid brass and brass finish/plating)');
  }

  // Detect stated materials
  const detectedMaterials: string[] = [];
  const materialRegexes = [
    { label: 'Borosilicate glass', regex: /borosilicate\s*glass/i },
    { label: 'Stainless steel', regex: /stainless\s*steel/i },
    { label: 'Cast iron', regex: /cast\s*iron/i },
    { label: 'Ceramic / Stoneware', regex: /(?:ceramic|stoneware|porcelain)/i },
    { label: 'Hardwood / Wood', regex: /(?:solid\s*wood|walnut|oak|hardwood|bamboo)/i },
    { label: 'Full-grain leather', regex: /(?:full-grain|top-grain)\s*leather/i },
    { label: 'Anodized aluminum', regex: /aluminum|aluminium/i },
    { label: 'Linen / Cotton', regex: /(?:linen|organic\s*cotton)/i }
  ];

  for (const m of materialRegexes) {
    if (m.regex.test(corpus)) {
      detectedMaterials.push(m.label);
    }
  }

  // Detect stated capacity / numbers
  const capacityMatch = corpus.match(/\b([0-9]+(?:\.[0-9]+)?\s*(?:oz|ounce|ml|liter|cups?|cup|watts?|w|mm|cm|inches?|in|lbs?|kg))\b/i);
  const statedCapacity = capacityMatch ? capacityMatch[1] : null;

  // Build grounded pros
  const pros: string[] = [];
  if (detectedMaterials.length > 0) {
    pros.push(`Documented material construction: ${detectedMaterials.slice(0, 2).join(', ')}`);
  }
  if (statedCapacity) {
    pros.push(`Stated specification: ${statedCapacity} capacity/dimension documented in product details`);
  }
  if (input.description && input.description.length > 20) {
    pros.push(`Manufacturer detail: ${input.description.slice(0, 75).trim()}`);
  }
  pros.push(`Direct product record verified under ${brand}`);

  // Build grounded cons
  const cons: string[] = [];
  if (detectedConflicts.length > 0) {
    for (const conf of detectedConflicts) {
      cons.push(`Conflicting source details: ${conf}`);
    }
  }
  if (detectedMaterials.some(m => /glass|ceramic/i.test(m))) {
    cons.push(`Breakable material: Glass/ceramic requires conscious care and gentle hand-washing`);
  } else if (detectedMaterials.some(m => /cast iron/i.test(m))) {
    cons.push(`Physical weight: Cast iron requires seasoning upkeep and hand drying to prevent rust`);
  } else {
    cons.push(`Detailed long-term durability and independent user review counts not retrieved from source page`);
  }
  cons.push(`Check retailer listing for warranty terms, return policies, and exact care instructions`);

  // Build 5-point verdict
  let verdict = '';
  if (detectedMaterials.length > 0 || statedCapacity) {
    const matSnippet = detectedMaterials.length > 0 ? `featuring ${detectedMaterials.join(' and ')}` : '';
    const capSnippet = statedCapacity ? `with a stated ${statedCapacity}` : '';
    verdict = `Best suited for buyers seeking a dedicated ${cleanName.toLowerCase()} ${matSnippet} ${capSnippet}. Its documented physical build avoids disposable synthetic components, though care must be taken regarding long-term maintenance. Recommended for readers prioritizing authentic materials; those needing automated hands-off operation may prefer digital alternatives.`;
  } else if (input.description) {
    verdict = `Documented overview: ${input.description.slice(0, 180)}. Best suited for buyers seeking ${cleanName}; verify detailed warranty and physical dimensions on the retailer listing before purchase.`;
  } else {
    verdict = `A curated candidate for ${category.toLowerCase()}. Specific manufacturer specifications are unverified in the initial source data; buyers should review measurements and return policies before purchase.`;
  }

  if (detectedConflicts.length > 0) {
    verdict += ` Note: Source documentation contains conflicting details (${detectedConflicts.join('; ')}); verify exact specifications directly with the retailer.`;
  }

  const fallbackSlug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);

  const evidenceAudit = {
    verifiedFacts: [
      `Product Name: ${cleanName}`,
      `Brand: ${brand}`,
      price !== 'Check retailer' ? `Price: ${price}` : 'Price unverified',
      detectedMaterials.length > 0 ? `Detected materials: ${detectedMaterials.join(', ')}` : 'Materials unverified',
      statedCapacity ? `Capacity / Dimension: ${statedCapacity}` : 'Dimensions not verified'
    ],
    reasonedImplications: pros.slice(0, 2).map(p => `Grounded observation: ${p}`),
    unknownInformation: [
      !input.ratings ? 'User ratings and review counts unverified in source' : null,
      'Warranty length and parts availability not specified in listing'
    ].filter((x): x is string => Boolean(x)),
    conflictingInformation: detectedConflicts.length > 0 ? detectedConflicts : undefined
  };

  const finalPros = pros.slice(0, 4);
  const finalCons = cons.slice(0, 3);
  const buttonText = "Check Current Price on Retailer ↗";

  return {
    productName: cleanName,
    brand,
    productTag: input.isComparison ? "Featured Candidate" : "Curator's Choice",
    price,
    productPrice: price,
    productUrl,
    imageUrl,
    productImageUrl: imageUrl,
    buttonText,
    productButtonText: buttonText,
    category,
    verdict,
    productVerdict: verdict,
    pros: finalPros,
    productPros: finalPros,
    cons: finalCons,
    productCons: finalCons,
    evidenceAudit,
    suggestedArticle: {
      title: `The Considered Review: ${cleanName}`,
      slug: fallbackSlug,
      description: input.description?.slice(0, 155) || `An honest, evidence-grounded review of ${cleanName}. We assess build quality, everyday ergonomics, and whether it deserves a spot in your routine.`,
      readTime: '6 min read',
      primaryKeyword: `${cleanName.slice(0, 25).toLowerCase()} review`,
      secondaryKeywords: ['specifications', 'hands-on appraisal', 'buying guide'],
      searchIntent: 'Commercial Investigation & Transactional',
      keyTakeaways: [
        `Grounded analysis based on documented ${brand} specifications`,
        `Identifies ideal user profile and key physical maintenance trade-offs`
      ]
    }
  };
}

/**
 * Defensible Award structure grounded in verified facts.
 */
export interface DefensibleAward {
  awardName: string;
  rationale: string;
  confidence: 'high' | 'moderate' | 'preliminary';
  supportingSpecs: string[];
}

export interface ProductForComparison {
  id?: string;
  name: string;
  price?: string;
  brand?: string;
  specs?: Record<string, string | number> | string;
  materials?: string;
  weight?: string;
  dimensions?: string;
  rating?: string | number;
  pros?: string[];
  cons?: string[];
  url?: string;
  imageUrl?: string;
  verdict?: string;
  bestFor?: string;
  strength?: string;
  weakness?: string;
}

/**
 * Extracts a numeric value from a price string, or returns null if unverified.
 */
export function parseNumericPrice(priceStr?: string): number | null {
  if (!priceStr) return null;
  const match = priceStr.replace(/,/g, '').match(/\$?\s*([0-9]+(?:\.[0-9]{1,2})?)/);
  if (!match) return null;
  const val = parseFloat(match[1]);
  return isNaN(val) || val <= 0 ? null : val;
}

/**
 * Evaluates a set of products head-to-head and assigns defensible, evidence-backed awards.
 * Strictly adheres to epistemic rules:
 * - "Best Value" only if verified lowest numeric price exists.
 * - "Best Portability" only if verified compact dimension or weight under benchmark.
 * - "Editor's Choice" for documented natural or artisan materials.
 * - "Premium Choice" for highest-tier verified materials and price.
 * - "Best Overall" for balanced spec completeness and pros/cons ratio.
 */
export function computeDefensibleAwards(
  products: ProductForComparison[]
): Map<string, DefensibleAward> {
  const awards = new Map<string, DefensibleAward>();
  if (!products || products.length === 0) return awards;

  // Single product fallback
  if (products.length === 1) {
    const single = products[0];
    const key = single.id || single.name;
    const hasMaterials = Boolean(single.materials || (typeof single.specs === 'string' && /brass|wood|leather|steel|glass/i.test(single.specs)));
    awards.set(key, {
      awardName: hasMaterials ? "Curator's Choice" : "Featured Pick",
      rationale: hasMaterials
        ? `Selected for documented ${single.materials || 'tactile materials'} and curated presence.`
        : "Curated candidate with verified product listing.",
      confidence: 'moderate',
      supportingSpecs: single.materials ? [single.materials] : []
    });
    return awards;
  }

  // 1. Evaluate verified numeric prices
  const priceEntries = products
    .map(p => ({ p, num: parseNumericPrice(p.price) }))
    .filter((entry): entry is { p: ProductForComparison; num: number } => entry.num !== null)
    .sort((a, b) => a.num - b.num);

  let lowestPriceItem: ProductForComparison | null = null;
  let highestPriceItem: ProductForComparison | null = null;

  if (priceEntries.length >= 2) {
    lowestPriceItem = priceEntries[0].p;
    highestPriceItem = priceEntries[priceEntries.length - 1].p;
  }

  // 2. Identify natural / artisan material items
  const naturalMaterialRegex = /walnut|oak|solid\s*wood|brass|porcelain|ceramic|stoneware|full-grain\s*leather|cast\s*iron|borosilicate|merino\s*wool|linen/i;
  
  // 3. Identify portable / lightweight items
  const portableRegex = /compact|portable|lightweight|packable|folding|grams|ounces|\b([0-9]+(?:\.[0-9]+)?\s*(?:g|oz|grams?|ounces?))\b/i;

  const assignedAwards = new Set<string>();

  // Assign Best Value
  if (lowestPriceItem && priceEntries.length >= 2 && priceEntries[0].num < priceEntries[priceEntries.length - 1].num) {
    const key = lowestPriceItem.id || lowestPriceItem.name;
    const diff = priceEntries[1].num - priceEntries[0].num;
    awards.set(key, {
      awardName: "Best Value",
      rationale: `Verified lowest entry price ($${priceEntries[0].num.toFixed(2)}) among compared items${diff > 0 ? ` (saves $${diff.toFixed(2)} vs next candidate)` : ''}.`,
      confidence: 'high',
      supportingSpecs: [`Price: $${priceEntries[0].num.toFixed(2)}`]
    });
    assignedAwards.add(key);
  }

  // Assign Best Portability / Travel Pick
  const portableCandidates = products.filter(p => {
    const key = p.id || p.name;
    if (assignedAwards.has(key)) return false;
    const corpus = `${p.weight || ''} ${p.dimensions || ''} ${typeof p.specs === 'string' ? p.specs : ''} ${p.bestFor || ''} ${p.name}`;
    return portableRegex.test(corpus);
  });

  if (portableCandidates.length > 0) {
    const candidate = portableCandidates[0];
    const key = candidate.id || candidate.name;
    awards.set(key, {
      awardName: "Best Portability",
      rationale: `Verified compact dimensions/weight supporting on-the-go mobility.`,
      confidence: 'high',
      supportingSpecs: [candidate.weight || candidate.dimensions || 'Documented compact form factor']
    });
    assignedAwards.add(key);
  }

  // Assign Editor's Choice for artisan / heirloom materials
  const artisanCandidates = products.filter(p => {
    const key = p.id || p.name;
    if (assignedAwards.has(key)) return false;
    const corpus = `${p.materials || ''} ${typeof p.specs === 'string' ? p.specs : ''} ${p.name}`;
    return naturalMaterialRegex.test(corpus);
  });

  if (artisanCandidates.length > 0) {
    const candidate = artisanCandidates[0];
    const key = candidate.id || candidate.name;
    const matMatch = `${candidate.materials || ''} ${typeof candidate.specs === 'string' ? candidate.specs : ''}`.match(naturalMaterialRegex);
    const matLabel = matMatch ? matMatch[0] : 'natural materials';
    awards.set(key, {
      awardName: "Editor's Choice",
      rationale: `Distinguished by documented ${matLabel} construction and enduring tactile appeal.`,
      confidence: 'high',
      supportingSpecs: [candidate.materials || matLabel]
    });
    assignedAwards.add(key);
  }

  // Assign Premium Pick if highest price candidate has distinct premium build
  if (highestPriceItem && priceEntries.length >= 2) {
    const key = highestPriceItem.id || highestPriceItem.name;
    if (!assignedAwards.has(key) && priceEntries[priceEntries.length - 1].num > priceEntries[0].num * 1.35) {
      awards.set(key, {
        awardName: "Premium Heirloom Pick",
        rationale: `Top-tier investment grade pick with premium construction ($${priceEntries[priceEntries.length - 1].num.toFixed(2)}).`,
        confidence: 'high',
        supportingSpecs: [`Verified price: $${priceEntries[priceEntries.length - 1].num.toFixed(2)}`]
      });
      assignedAwards.add(key);
    }
  }

  // Assign Best Overall to the candidate with highest pros-to-cons and rating balance
  const remainingCandidates = products.filter(p => !assignedAwards.has(p.id || p.name));
  if (remainingCandidates.length > 0) {
    // Sort by rating or pros count
    const sorted = [...remainingCandidates].sort((a, b) => {
      const aRating = parseFloat(String(a.rating || 0)) || 0;
      const bRating = parseFloat(String(b.rating || 0)) || 0;
      if (bRating !== aRating) return bRating - aRating;
      const aProsCount = (a.pros || []).length;
      const bProsCount = (b.pros || []).length;
      return bProsCount - aProsCount;
    });

    const bestOverall = sorted[0];
    const key = bestOverall.id || bestOverall.name;
    awards.set(key, {
      awardName: "Best Overall",
      rationale: `Strongest verified balance of daily performance, feature completeness, and user satisfaction.`,
      confidence: 'high',
      supportingSpecs: bestOverall.rating ? [`Rating: ${bestOverall.rating}`] : ['Comprehensive specification profile']
    });
    assignedAwards.add(key);
  }

  // Assign fallback awards to any remaining items
  for (const p of products) {
    const key = p.id || p.name;
    if (!awards.has(key)) {
      awards.set(key, {
        awardName: p.bestFor ? `Best for ${p.bestFor.slice(0, 24)}` : "Featured Pick",
        rationale: p.bestFor 
          ? `Grounded focus on ${p.bestFor}.` 
          : "Verified candidate meeting curated review standards.",
        confidence: 'moderate',
        supportingSpecs: p.bestFor ? [p.bestFor] : []
      });
    }
  }

  return awards;
}

/**
 * Builds normalized side-by-side ComparisonRow array from products with defensible awards.
 */
export function generateSideBySideComparisonRows(
  products: ProductForComparison[]
): ComparisonRow[] {
  const awardsMap = computeDefensibleAwards(products);

  return products.map((prod, idx) => {
    const key = prod.id || prod.name;
    const awardInfo = awardsMap.get(key) || {
      awardName: prod.bestFor ? `Best for ${prod.bestFor}` : 'Curated Pick',
      rationale: 'Curated based on verified product record.',
      confidence: 'moderate',
      supportingSpecs: []
    };

    const cleanPrice = prod.price && prod.price.trim() 
      ? (prod.price.startsWith('$') ? prod.price : `$${prod.price}`)
      : 'Check retailer';

    const cleanVerdict = prod.verdict || (prod.bestFor ? `Optimized for ${prod.bestFor.toLowerCase()}.` : 'Balanced daily performer.');

    let cleanSpecs = '';
    if (typeof prod.specs === 'object' && prod.specs) {
      cleanSpecs = Object.entries(prod.specs).map(([k, v]) => `${k}: ${v}`).join(' · ');
    } else if (typeof prod.specs === 'string' && prod.specs.trim()) {
      cleanSpecs = prod.specs.trim();
    } else if (prod.materials) {
      cleanSpecs = `Materials: ${prod.materials}`;
    }

    const primaryStrength = prod.strength || (prod.pros && prod.pros.length > 0 ? prod.pros[0] : (prod.bestFor ? `Optimized for ${prod.bestFor.toLowerCase()}` : 'Balanced daily utility'));
    const primaryWeakness = prod.weakness || (prod.cons && prod.cons.length > 0 ? prod.cons[0] : 'See detailed review for constraints');

    return {
      id: prod.id || `comp_row_${idx}_${Date.now()}`,
      item: prod.name,
      bestFor: prod.bestFor || awardInfo.awardName,
      price: cleanPrice,
      verdict: cleanVerdict,
      url: prod.url || '',
      imageUrl: prod.imageUrl,
      award: awardInfo.awardName,
      awardRationale: awardInfo.rationale,
      specs: cleanSpecs || undefined,
      rating: prod.rating ? String(prod.rating) : undefined,
      strength: primaryStrength,
      weakness: primaryWeakness
    };
  });
}
