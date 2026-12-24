/**
 * Article Research Brief & Editorial Strategy Engine
 * 
 * Pre-generation research brief that informs outline creation and article generation.
 * Enforces explicit evidence classification:
 * 1. Verified Information: Directly supported by provided source material/data.
 * 2. Reasoned Analysis: Interpretations or conclusions logically following from facts.
 * 3. Needs Verification: Claims where sufficient evidence is not yet available.
 * 4. Unknown: Information that cannot currently be established.
 * 
 * Strictly discourages generic AI fluff:
 * - No repeated intros/conclusions
 * - No "in today's fast-paced world" / "in this digital age"
 * - No fabricated firsthand testing ("we tested this in our lab for 3 weeks")
 * - No unsupported superlatives or keyword stuffing
 */

import { ArticleResearchBrief, EvidenceStatus, BriefSectionPlan } from '../types';

export interface ResearchBriefInput {
  topic: string;
  primaryKeyword?: string;
  secondaryKeywords?: string[];
  category?: string;
  niche?: string;
  framework?: string;
  products?: Array<{
    name: string;
    price?: string;
    award?: string;
    bestFor?: string;
    url?: string;
  }>;
  customNotes?: string;
  rawEvidence?: string;
}

/**
 * Builds the comprehensive Article Research Brief prompt for Gemini.
 */
export function buildResearchBriefPrompt(input: ResearchBriefInput): string {
  const cleanTopic = (input.topic || 'Curated Editorial Guide').trim();
  const cleanPrimaryKw = (input.primaryKeyword || cleanTopic).trim();
  const secondaryKws = Array.isArray(input.secondaryKeywords) && input.secondaryKeywords.length > 0
    ? input.secondaryKeywords.map(k => String(k).trim()).filter(Boolean)
    : ['honest review', 'buying guide', 'specifications', 'trade-offs'];
  const cleanCategory = (input.category || 'Buying guide').trim();
  const cleanNiche = (input.niche || 'Everyday Utility').trim();
  const cleanFramework = (input.framework || 'roundup').trim();
  const cleanNotes = (input.customNotes || '').trim();

  const productContext = Array.isArray(input.products) && input.products.length > 0
    ? input.products.map((p, idx) => `  ${idx + 1}. ${p.name} (${p.price || 'Price unverified'}) - Stated focus: ${p.bestFor || 'General'} | Award: ${p.award || 'Candidate'}`).join('\n')
    : 'None provided - general informational / tutorial or non-affiliate topic';

  return `You are the Editorial Director and Principal Content Strategist for "Editorial" (https://example.com).
Editorial is an aesthetic, discerning, and honest publication dedicated to intentional design, durable daily essentials, and zero-clickbait buying guides.

Generate an EVIDENCE-FIRST ARTICLE RESEARCH BRIEF for the following upcoming piece:

=== ARTICLE TOPIC & INPUT DATA ===
- Title / Working Topic: "${cleanTopic}"
- Primary Target Search Keyword: "${cleanPrimaryKw}"
- Secondary Keywords: ${JSON.stringify(secondaryKws)}
- Niche: "${cleanNiche}"
- Category: "${cleanCategory}"
- Editorial Framework: "${cleanFramework}"
- Available Products / Items:
${productContext}
- Author / Editor Custom Notes: "${cleanNotes || 'None'}"

=== STRICT EVIDENCE CLASSIFICATION PROTOCOL ===
You MUST categorize all knowledge into 4 distinct evidentiary tiers:
1. "verifiedInformation": Facts directly backed by the input data above (e.g. stated product names, stated prices, confirmed materials, verified search terms).
2. "reasonedAnalysis": Logical deductions that directly follow from verified facts (e.g. comparing two stated prices, assessing maintenance implications of stated materials).
3. "needsVerification": Claims that require independent verification before being stated as fact (e.g. manufacturer warranty duration, customer return rate, specific dimensional tolerances).
4. "unknownInformation": Knowledge that cannot currently be established from available data (e.g. long-term 5-year reliability, unretrieved user review counts, unverified battery cycles).

DO NOT fabricate sources, citations, statistical studies, competitor ranking metrics, or product specifications that were not supplied.

=== ANTI-GENERIC AI SLOP DISCIPLINE ===
The brief MUST actively prevent generic AI writing:
- BANNED CLICHES: "In today's fast-paced world", "in this digital age", "game changer", "testament to quality", "journey into", "dive right in", "without further ado".
- BANNED FABRICATIONS: Never claim firsthand lab testing or personal studio trials ("our testing team spent 4 weeks in the lab").
- BANNED EMPTY PRAISE: Avoid vacuous praise ("great quality", "easy to use", "good value for money") unless supported by a specific mechanical or physical explanation.
- REQUIRE EXPLANATIONS: Require the article to explain concepts (e.g. thermal mass, pour-over agitation, mechanical switch debounce) rather than merely dropping buzzwords.

=== OUTPUT JSON STRUCTURE ===
Return ONLY a valid JSON object matching this schema:
{
  "topic": "${cleanTopic}",
  "primaryKeyword": "${cleanPrimaryKw}",
  "secondaryKeywords": ${JSON.stringify(secondaryKws)},
  "category": "${cleanCategory}",
  "readerIntent": "Detailed explanation of what the reader is trying to accomplish, solve, or decide right now.",
  "audience": {
    "targetReader": "Profile of the ideal reader (lifestyle, values, discernment).",
    "existingKnowledge": "What they likely already know and where their frustration or knowledge gap begins.",
    "primaryGoal": "The specific outcome or decision they need by the time they finish reading."
  },
  "coreQuestions": [
    "Most urgent question reader asks (must be answered in early section)",
    "Second essential question addressing comparisons or trade-offs",
    "Third practical question regarding longevity, care, or cost-per-use",
    "Fourth decision-making question"
  ],
  "requiredCoverage": [
    "Subject 1: Concrete explanation of foundational concepts",
    "Subject 2: Specific comparison criteria and physical trade-offs",
    "Subject 3: Practical maintenance or operational guidelines",
    "Subject 4: Concrete decision framework for different reader budgets or use-cases"
  ],
  "differentiation": "What makes this article distinctive, authoritative, and more useful than generic top-10 search results.",
  "evidenceStatus": {
    "verifiedInformation": [
      "Stated item names and listed prices from input",
      "Specified search terms and category focus"
    ],
    "reasonedAnalysis": [
      "Logical deduction comparing form factor or material utility",
      "Analysis of cost-per-use vs disposable mass-market alternatives"
    ],
    "needsVerification": [
      "Exact warranty terms, manufacturer return policies, and spare part availability"
    ],
    "unknownInformation": [
      "Long-term 5-year failure rates and independent aggregated customer review scores"
    ]
  },
  "potentialMisconceptions": [
    "Common misconception or myth buyers assume that must be debunked with facts",
    "Marketing gimmick or misleading specification in this niche"
  ],
  "recommendedStructure": [
    {
      "sectionName": "Opening & Immediate Answer",
      "purpose": "Address reader intent early without generic rambling",
      "keyPoints": ["Direct answer to primary question", "Summary matrix / quick takeaway"]
    },
    {
      "sectionName": "In-Depth Evaluation & Comparison",
      "purpose": "Substantive analysis based on real criteria",
      "keyPoints": ["Material honesty", "Ergonomics & daily friction", "Trade-offs"]
    },
    {
      "sectionName": "Buyer Decision Guide & Longevity Advice",
      "purpose": "Provide concrete purchasing guidance",
      "keyPoints": ["Who should choose what", "Maintenance for enduring service"]
    }
  ],
  "affiliateOpportunities": [
    "Natural point to recommend verified tools or accessories that genuinely help the reader without forced selling"
  ],
  "summaryTakeaway": "1-2 sentence core thesis that anchors the entire article."
}`;
}

/**
 * Validates, cleans, and defensively normalizes the research brief output.
 */
export function validateAndCleanResearchBrief(
  raw: any,
  input: ResearchBriefInput
): ArticleResearchBrief {
  const safe = typeof raw === 'object' && raw !== null ? raw : {};
  const topic = (safe.topic || input.topic || 'Curated Editorial Guide').trim();
  const primaryKeyword = (safe.primaryKeyword || input.primaryKeyword || topic).trim();
  const secondaryKeywords = Array.isArray(safe.secondaryKeywords) && safe.secondaryKeywords.length > 0
    ? safe.secondaryKeywords.map(String).filter(Boolean)
    : (input.secondaryKeywords || ['buying guide', 'specifications', 'hands-on appraisal']);
  const category = (safe.category || input.category || 'Buying guide').trim();

  // 1. Reader Intent & Audience
  const readerIntent = (safe.readerIntent || '').trim() ||
    `Evaluate ${topic.toLowerCase()} with emphasis on material longevity, practical daily ergonomics, and cost-per-use before making an investment.`;

  const audience = {
    targetReader: (safe.audience?.targetReader || 'Discerning consumers who prioritize durable, repairable, and tactile daily essentials.').trim(),
    existingKnowledge: (safe.audience?.existingKnowledge || 'Familiar with basic product concepts, but overwhelmed by mass-market options and marketing buzzwords.').trim(),
    primaryGoal: (safe.audience?.primaryGoal || `Identify the single best ${topic.toLowerCase()} for their routine without regret.`).trim()
  };

  // 2. Core Questions
  let coreQuestions: string[] = Array.isArray(safe.coreQuestions) && safe.coreQuestions.length > 0
    ? safe.coreQuestions.map(String).map((q: string) => q.trim()).filter(Boolean)
    : [];

  if (coreQuestions.length === 0) {
    coreQuestions = [
      `What is the most reliable ${topic.toLowerCase()} for daily use?`,
      `Which key features, materials, and specifications genuinely matter versus marketing gimmicks?`,
      `What are the most common trade-offs and maintenance demands to expect?`,
      `How does price correlate with real-world build quality and longevity?`
    ];
  }

  // 3. Required Coverage
  let requiredCoverage: string[] = Array.isArray(safe.requiredCoverage) && safe.requiredCoverage.length > 0
    ? safe.requiredCoverage.map(String).map((c: string) => c.trim()).filter(Boolean)
    : [];

  if (requiredCoverage.length === 0) {
    requiredCoverage = [
      `Immediate answer to the reader's primary buying dilemma`,
      `Objective analysis of materials (porcelain, glass, wood, brass, steel) and mechanical tolerances`,
      `Direct comparison of candidate options with clear distinction of who each is for`,
      `Straightforward care and maintenance guidelines for generational use`
    ];
  }

  // 4. Differentiation
  const differentiation = (safe.differentiation || '').trim() ||
    `Transparent, tactile evaluation focusing on physical repairability and honest trade-offs rather than generic superlatives or sponsored hype.`;

  // 5. Evidence Status
  const verifiedInfo: string[] = [];
  if (Array.isArray(safe.evidenceStatus?.verifiedInformation) && safe.evidenceStatus.verifiedInformation.length > 0) {
    verifiedInfo.push(...safe.evidenceStatus.verifiedInformation.map(String));
  } else {
    verifiedInfo.push(`Target search topic: ${topic}`);
    if (input.primaryKeyword) verifiedInfo.push(`Primary keyword: ${input.primaryKeyword}`);
    if (input.products && input.products.length > 0) {
      verifiedInfo.push(`Candidate models documented: ${input.products.map(p => p.name).join(', ')}`);
      const prices = input.products.filter(p => p.price && !p.price.includes('Check')).map(p => `${p.name} (${p.price})`);
      if (prices.length > 0) verifiedInfo.push(`Documented listing prices: ${prices.join(', ')}`);
    }
  }

  const reasonedAnalysis: string[] = [];
  if (Array.isArray(safe.evidenceStatus?.reasonedAnalysis) && safe.evidenceStatus.reasonedAnalysis.length > 0) {
    reasonedAnalysis.push(...safe.evidenceStatus.reasonedAnalysis.map(String));
  } else {
    reasonedAnalysis.push(`Cost-per-use comparison between heirloom-grade options and disposable alternatives.`);
    reasonedAnalysis.push(`Ergonomic trade-offs between manual simplicity and automated digital features.`);
  }

  const needsVerification: string[] = [];
  if (Array.isArray(safe.evidenceStatus?.needsVerification) && safe.evidenceStatus.needsVerification.length > 0) {
    needsVerification.push(...safe.evidenceStatus.needsVerification.map(String));
  } else {
    needsVerification.push(`Exact manufacturer warranty durations and return policies for each retailer listing.`);
    needsVerification.push(`Replacement part availability and third-party accessory compatibility.`);
  }

  const unknownInfo: string[] = [];
  if (Array.isArray(safe.evidenceStatus?.unknownInformation) && safe.evidenceStatus.unknownInformation.length > 0) {
    unknownInfo.push(...safe.evidenceStatus.unknownInformation.map(String));
  } else {
    unknownInfo.push(`Unretrieved user return statistics and multi-year material degradation rates under extreme conditions.`);
  }

  const evidenceStatus: EvidenceStatus = {
    verifiedInformation: verifiedInfo.filter(Boolean),
    reasonedAnalysis: reasonedAnalysis.filter(Boolean),
    needsVerification: needsVerification.filter(Boolean),
    unknownInformation: unknownInfo.filter(Boolean)
  };

  // 6. Potential Misconceptions
  let potentialMisconceptions: string[] = Array.isArray(safe.potentialMisconceptions) && safe.potentialMisconceptions.length > 0
    ? safe.potentialMisconceptions.map(String).map((m: string) => m.trim()).filter(Boolean)
    : [];

  if (potentialMisconceptions.length === 0) {
    potentialMisconceptions = [
      `Higher price always guarantees superior materials (many luxury items use cosmetic plating over zinc alloy).`,
      `Feature count correlates with everyday satisfaction (complex appliances often introduce additional points of failure).`
    ];
  }

  // 7. Recommended Structure
  let recommendedStructure: BriefSectionPlan[] = Array.isArray(safe.recommendedStructure) && safe.recommendedStructure.length > 0
    ? safe.recommendedStructure.map((s: any) => ({
        sectionTitle: String(s.sectionTitle || s.sectionName || 'Key Section').trim(),
        purpose: String(s.purpose || 'Deliver reader insight').trim(),
        keyPoints: Array.isArray(s.keyPoints) ? s.keyPoints.map(String).filter(Boolean) : []
      }))
    : [];

  if (recommendedStructure.length === 0) {
    recommendedStructure = [
      {
        sectionTitle: 'Immediate Verdict & Key Takeaways',
        purpose: 'Answer the primary question early so readers do not have to scroll endlessly.',
        keyPoints: ['Core recommendation', 'Top trade-off to consider', 'Quick summary table']
      },
      {
        sectionTitle: 'Hands-On Evaluation & Material Analysis',
        purpose: 'Provide rigorous, evidence-based appraisal of each candidate option.',
        keyPoints: ['Tactile build quality', 'Everyday ergonomic friction', 'Specific pro/con breakdown']
      },
      {
        sectionTitle: 'Buying Methodology & Maintenance for Longevity',
        purpose: 'Empower the reader to make an enduring decision.',
        keyPoints: ['Checklist before buying', 'Care tips to preserve materials', 'High-intent buyer FAQs']
      }
    ];
  }

  // 8. Affiliate Opportunities
  let affiliateOpportunities: string[] = Array.isArray(safe.affiliateOpportunities) && safe.affiliateOpportunities.length > 0
    ? safe.affiliateOpportunities.map(String).map((a: string) => a.trim()).filter(Boolean)
    : [];

  if (affiliateOpportunities.length === 0) {
    if (input.products && input.products.length > 0) {
      affiliateOpportunities = [
        `Direct retailer comparison table linking to ${input.products.length} vetted models.`,
        `Recommendation cards featuring honest pros and cons with transparent affiliate notices.`
      ];
    } else {
      affiliateOpportunities = [
        `Recommended essential accessories and maintenance supplies directly supporting the primary topic.`
      ];
    }
  }

  const summaryTakeaway = (safe.summaryTakeaway || '').trim() ||
    `Choose objects designed for repair and daily pleasure rather than trend-driven disposability.`;

  return {
    id: 'brief_' + Date.now(),
    topic,
    primaryKeyword,
    secondaryKeywords,
    category,
    readerIntent,
    audience,
    coreQuestions,
    requiredCoverage,
    differentiation,
    evidenceStatus,
    potentialMisconceptions,
    recommendedStructure,
    affiliateOpportunities,
    summaryTakeaway,
    createdAt: new Date().toISOString()
  };
}

/**
 * Resilient deterministic research brief generator for fast, offline, or fallback execution.
 */
export function generateDeterministicResearchBrief(
  input: ResearchBriefInput
): ArticleResearchBrief {
  const topic = (input.topic || 'Curated Editorial Guide').trim();
  const primaryKeyword = (input.primaryKeyword || topic).trim();
  const category = (input.category || 'Buying guide').trim();
  const framework = (input.framework || 'roundup').toLowerCase();
  const products = Array.isArray(input.products) ? input.products : [];

  // Tailor intent and questions based on framework type
  let readerIntent = '';
  let coreQuestions: string[] = [];
  let requiredCoverage: string[] = [];
  let potentialMisconceptions: string[] = [];

  if (framework === 'howto' || topic.toLowerCase().startsWith('how to')) {
    readerIntent = `Learn the exact, repeatable method to accomplish ${topic.toLowerCase()} safely, efficiently, and without damaging tools or materials.`;
    coreQuestions = [
      `What are the essential tools and preparations required before starting?`,
      `What is the step-by-step technique to achieve consistent results?`,
      `What common mistakes cause failures or premature wear?`,
      `How do you maintain and preserve the finished outcome over time?`
    ];
    requiredCoverage = [
      `Clear prerequisite checklist with safe materials`,
      `Sequential, numbered procedural instructions with sensory cues`,
      `Troubleshooting edge cases and common mistakes`,
      `Preventative maintenance and long-term care guidelines`
    ];
    potentialMisconceptions = [
      `Assuming harsher cleaning chemicals or aggressive heat produce faster results (they often strip natural patinas or damage seals).`,
      `Skipping preparatory surface prep (prep work accounts for 80% of long-term finish endurance).`
    ];
  } else if (framework === 'versus' || topic.toLowerCase().includes(' vs ') || topic.toLowerCase().includes(' versus ')) {
    readerIntent = `Decide definitively between competing approaches or models in ${topic} based on real lifestyle fit, material durability, and total cost-per-use.`;
    coreQuestions = [
      `What is the primary mechanical or design difference between these options?`,
      `Which reader profile or daily routine benefits most from each approach?`,
      `What are the subtle everyday trade-offs that standard spec sheets conceal?`,
      `Which option represents the superior long-term investment?`
    ];
    requiredCoverage = [
      `Head-to-head comparison matrix highlighting decisive differentiators`,
      `Tactile workflow comparison showing everyday routine friction`,
      `Total cost-of-ownership analysis including upkeep and consumables`,
      `Clear final verdict identifying who should pick Option A vs Option B`
    ];
    potentialMisconceptions = [
      `Believing the more expensive choice is universally better (often one model excels at precision while the other offers easier daily maintenance).`,
      `Treating technical specs as equivalent to real-world ergonomics.`
    ];
  } else {
    // Roundup or buying guide
    readerIntent = `Identify the single best ${topic.toLowerCase()} that provides enduring daily performance, tactile pleasure, and honest material value.`;
    coreQuestions = [
      `Which option offers the best overall balance of build quality and utility?`,
      `What physical features (materials, dimensions, mechanical design) truly justify the price?`,
      `What are the critical trade-offs or maintenance requirements for each candidate?`,
      `Who should choose the budget option versus the premium heirloom model?`
    ];
    requiredCoverage = [
      `Immediate answer and comparison table early in the article`,
      `Individual product evaluations with concrete pros, cons, and award badges`,
      `Tactile buying methodology explaining what sets apart enduring gear`,
      `Buyer FAQs addressing longevity, care, and warranty policies`
    ];
    potentialMisconceptions = [
      `Assuming higher price always equates to durability (many designer brands use identical internal assemblies as mid-tier models).`,
      `Believing digital bells and whistles improve an analog ritual (manual tools often outlast electronic counterparts by decades).`
    ];
  }

  // Build evidence status
  const verifiedInfo: string[] = [
    `Editorial topic: ${topic}`,
    `Primary search phrase: ${primaryKeyword}`
  ];

  if (products.length > 0) {
    verifiedInfo.push(`Candidate models: ${products.map(p => p.name).join(', ')}`);
    const priced = products.filter(p => p.price && !p.price.includes('Check')).map(p => `${p.name} (${p.price})`);
    if (priced.length > 0) verifiedInfo.push(`Documented listing prices: ${priced.join(', ')}`);
  }

  const reasonedAnalysis: string[] = [
    `Analysis of material lifespan: authentic brass, glass, cast iron, and solid wood age gracefully with care, while synthetic coatings peel.`,
    `Comparative value calculation: measuring cost-per-use over years of reliable service.`
  ];

  const needsVerification: string[] = [
    `Exact warranty terms, manufacturer return periods, and replacement part availability directly from retailers.`,
    `Current price freshness (prices fluctuate based on promotions and vendor stock).`
  ];

  const unknownInfo: string[] = [
    `Independent long-term repairability scores and 5-year customer defect return rates.`
  ];

  const recommendedStructure: BriefSectionPlan[] = [
    {
      sectionTitle: 'Immediate Answer & Summary Findings',
      purpose: 'Satisfy reader search intent immediately without preamble.',
      keyPoints: ['Core recommendation', 'Key takeaways', 'Comparison matrix']
    },
    {
      sectionTitle: 'Detailed In-Depth Analysis',
      purpose: 'Examine each option thoroughly with transparent evidence.',
      keyPoints: ['Material craftsmanship', 'Daily operational friction', 'Evidence-grounded pros and cons']
    },
    {
      sectionTitle: 'Buying Methodology & Maintenance for Life',
      purpose: 'Provide lasting value and practical decision framework.',
      keyPoints: ['Selection checklist', 'Care instructions to prevent wear', 'SEO buyer FAQs']
    }
  ];

  const affiliateOpportunities = products.length > 0
    ? [
        `Side-by-side comparison matrix with direct retailer buttons`,
        `Individual product review cards with grounded pros, cons, and award badges`
      ]
    : [
        `Recommended care tools, accessories, or consumables directly required for the process`
      ];

  return {
    id: 'brief_det_' + Date.now(),
    topic,
    primaryKeyword,
    secondaryKeywords: input.secondaryKeywords || ['buying guide', 'hands-on appraisal', 'specifications'],
    category,
    readerIntent,
    audience: {
      targetReader: 'Intentional readers who value craftsmanship, calm living, and durable everyday goods.',
      existingKnowledge: 'Understands basic terms, but seeks honest, un-hyped advice to avoid wasteful purchases.',
      primaryGoal: `Choose the ideal ${topic.toLowerCase()} with confidence and clarity.`
    },
    coreQuestions,
    requiredCoverage,
    differentiation: 'Honest material appraisal with zero sponsored hyperbole; explicitly separates verified specs from unknowns.',
    evidenceStatus: {
      verifiedInformation: verifiedInfo,
      reasonedAnalysis,
      needsVerification,
      unknownInformation: unknownInfo
    },
    potentialMisconceptions,
    recommendedStructure,
    affiliateOpportunities,
    summaryTakeaway: `Invest in tools that perform quietly and reward daily interaction, rather than disposable mass-market trends.`,
    createdAt: new Date().toISOString()
  };
}

/**
 * Formats an ArticleResearchBrief into a concise, high-impact instruction block
 * for the AI article generator and outline engine.
 */
export function formatBriefForArticlePrompt(brief: ArticleResearchBrief): string {
  return `=== APPROVED ARTICLE RESEARCH BRIEF & EDITORIAL STRATEGY ===
TOPIC: ${brief.topic}
PRIMARY KEYWORD: ${brief.primaryKeyword}
SECONDARY KEYWORDS: ${(brief.secondaryKeywords || []).join(', ')}

1. READER INTENT & GOAL:
   - What the reader is trying to accomplish: ${brief.readerIntent}
   - Target Reader: ${brief.audience.targetReader}
   - Primary Goal: ${brief.audience.primaryGoal}

2. CORE QUESTIONS TO ANSWER EARLY & DIRECTLY:
${brief.coreQuestions.map((q, i) => `   ${i + 1}. ${q}`).join('\n')}

3. REQUIRED SUBSTANTIVE COVERAGE:
${brief.requiredCoverage.map((c, i) => `   - ${c}`).join('\n')}

4. EDITORIAL DIFFERENTIATION:
   ${brief.differentiation}

5. EVIDENCE CLASSIFICATION:
   - Verified Facts: ${brief.evidenceStatus.verifiedInformation.join('; ')}
   - Reasoned Implications: ${brief.evidenceStatus.reasonedAnalysis.join('; ')}
   - Needs Verification / Limitations: ${brief.evidenceStatus.needsVerification.join('; ')}
   - Explicit Unknowns (DO NOT FABRICATE): ${brief.evidenceStatus.unknownInformation.join('; ')}

6. MISCONCEPTIONS TO ADDRESS & CLARIFY:
${brief.potentialMisconceptions.map(m => `   * ${m}`).join('\n')}

7. RECOMMENDED LOGICAL PROGRESSION:
${brief.recommendedStructure.map((s, i) => `   Step ${i + 1} [${s.sectionTitle}]: ${s.purpose} (Covers: ${s.keyPoints.join(', ')})`).join('\n')}

8. ORGANIC AFFILIATE INTEGRATION:
   ${brief.affiliateOpportunities.join('; ')}

=== MANDATORY ANTI-AI-SLOP DIRECTIVES ===
- Answer the reader's primary question EARLY (in the introductory sections).
- Explain concepts with concrete examples rather than merely naming them.
- NEVER use generic fluff: "In today's fast-paced world", "in this digital age", "game changer", "testament to quality".
- NEVER invent firsthand testing claims ("we spent 3 weeks testing this in our lab"). Write from a transparent, discerning editorial review perspective.
- Avoid keyword stuffing; integrate keywords smoothly and naturally.
- Ensure every section has a descriptive, content-rich heading and a distinct reader purpose.
- Conclude with actionable advice helping the reader decide their next step.`;
}
