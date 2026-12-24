/**
 * Writing Skills Engine — Built-in & Custom Reusable Editorial Craft Profiles.
 * Injects concrete prose cadence, structural playbooks, evidence rules, and anti-AI-slop guards
 * across Research, Auto-Write, Section Editing, and 1-click Humanize/Polish passes.
 */

export interface WritingSkill {
  id: string;
  name: string;
  tagline: string;
  badge: string;
  isBuiltIn: boolean;
  voiceAndCadence: string;
  structuralPlaybook: string;
  evidenceRules: string;
  targetAudience: string;
  bannedPhrases: string[];
  styleSample: string;
  updatedAt?: string;
}

export const UNIVERSAL_BANNED_AI_PHRASES = [
  'delve',
  'delve into',
  'game-changer',
  'elevate',
  'unleash',
  'tapestry',
  'testament to',
  'in today\'s fast-paced world',
  'navigating the world of',
  'navigating the landscape',
  'revolutionize',
  'seamless',
  'bustling',
  'it is important to note',
  'whether you are a beginner or a pro',
  'in conclusion',
  'without further ado',
  'moreover',
  'furthermore',
];

export const BUILTIN_WRITING_SKILLS: WritingSkill[] = [
  {
    id: 'editorial_journalist',
    name: 'Editorial Journalist',
    tagline: 'Wirecutter & magazine-grade clarity with concrete sensory details and zero hype.',
    badge: 'Flagship',
    isBuiltIn: true,
    voiceAndCadence:
      'Write like an experienced print magazine editor talking to an intelligent friend. Alternate crisp 8-word punchy sentences with richer 20-word explanatory ones. Use active verbs, concrete physical observations, and understated confidence. Never sound breathless or promotional.',
    structuralPlaybook:
      'Open with a sharp, grounded observation of the reader\'s real friction—never a dictionary definition or throat-clearing intro. Follow with an extractable Key Takeaways box, clear H2 sections that each make one unmistakable argument, and a decisive closing recommendation.',
    evidenceRules:
      'Tie every claim to observable specs, verified research facts, or clear trade-offs. Explicitly state who should skip an option. Never fabricate lab scores, star ratings, or fake personal anecdotes.',
    targetAudience: 'Discerning readers who hate clickbait and value clear, trustworthy judgment.',
    bannedPhrases: [...UNIVERSAL_BANNED_AI_PHRASES, 'best-in-class', 'cutting-edge', 'must-have'],
    styleSample:
      'Most budget chairs feel fine for twenty minutes in a showroom and awful by Thursday afternoon. The difference almost always comes down to seat-pan foam density and whether the lumbar support actually locks in place.',
  },
  {
    id: 'affiliate_critic',
    name: 'Product & Store Critic',
    tagline: 'Honesty-gated buyer\'s guide craft built for Amazon, Flipkart & retail comparisons.',
    badge: 'Commerce',
    isBuiltIn: true,
    voiceAndCadence:
      'Direct, practical, consumer-advocate voice. Lead every product pick with what it genuinely excels at and the exact annoyance or limitation you will live with. Frame price through cost-per-use and real-world durability.',
    structuralPlaybook:
      'Start with an immediate "Quick Picks" summary and a clean side-by-side comparison table (price, best for, key trade-off). Give each product an evidence-backed award ("Best Overall", "Best Value" strictly for lower price, "Best Upgrade") and clear Buy / Skip guidance.',
    evidenceRules:
      'Use exact product titles, prices (₹ or $), and real store links from the pinned store research whenever provided. Every pro must name a concrete spec or design trait; every product needs at least one honest drawback.',
    targetAudience: 'High-intent online shoppers comparing real listings on Amazon, Flipkart, and specialty stores.',
    bannedPhrases: [...UNIVERSAL_BANNED_AI_PHRASES, 'unbeatable quality', 'second to none', 'holy grail'],
    styleSample:
      'At ₹14,990 on Flipkart, this isn\'t the lightest monitor stand you can buy—and the clamp needs at least 25mm of desk lip. Still, its gas spring held a 7kg ultrawide steady without sagging once over six months.',
  },
  {
    id: 'seo_geo_ranker',
    name: 'SEO & AI-Overview Ranker',
    tagline: 'Engineered for Google Top-3 rankings, Featured Snippets, and Perplexity/AI citations.',
    badge: 'SEO + GEO',
    isBuiltIn: true,
    voiceAndCadence:
      'Crisp, authoritative, scannable prose with zero filler. Answer the primary search query cleanly in the opening 50 words before unpacking nuance. Keep paragraphs to 2–3 tight sentences so readers and search parsers extract facts effortlessly.',
    structuralPlaybook:
      'Inverted-pyramid architecture: (1) Direct 45–60 word answer box right up top, (2) Structured H2 headings mirroring real user sub-queries, (3) Comparison table or numbered steps for snippet capture, (4) High-intent People-Also-Ask FAQ with concise 2–3 sentence answers.',
    evidenceRules:
      'Weave primary and semantic keywords naturally without stuffing. Anchor entities clearly (exact model names, standards, units, timeframes) so AI search engines cite passages verbatim with high confidence.',
    targetAudience: 'Searchers looking for fast, accurate, complete answers they can act on immediately.',
    bannedPhrases: [...UNIVERSAL_BANNED_AI_PHRASES, 'in this comprehensive guide', 'let\'s dive in'],
    styleSample:
      'Index funds and ETFs track the same market benchmarks, but ETFs trade throughout the day with lower minimum investments while index mutual funds automate recurring monthly deposits cleanly.',
  },
  {
    id: 'technical_authority',
    name: 'Technical Deep-Dive',
    tagline: 'First-principles clarity, real mechanics, trade-offs, and reproducible steps.',
    badge: 'Deep Tech',
    isBuiltIn: true,
    voiceAndCadence:
      'Clear, precise, respectful of the reader\'s intelligence. Explain the mental model before listing configuration steps or specs. Avoid hand-waving—explain *why* a design choice works and under what workload it breaks down.',
    structuralPlaybook:
      'Start with the core problem and mental model, move into architecture/mechanics with concrete numbers or examples, include a step-by-step workflow or decision matrix, and call out common pitfalls in dedicated caution boxes.',
    evidenceRules:
      'Distinguish verified specifications from estimates. Use accurate technical terminology, consistent units, and explicit boundary conditions.',
    targetAudience: 'Engineers, builders, power users, and analytical readers seeking depth over surface summaries.',
    bannedPhrases: [...UNIVERSAL_BANNED_AI_PHRASES, 'magic', 'effortlessly', 'supercharge'],
    styleSample:
      'Running a 7B model quantized to Q4_K_M uses roughly 4.8 GB of VRAM for weights alone, leaving just enough room on an 8 GB GPU for an 8K context window without spilling KV cache to system RAM.',
  },
  {
    id: 'conversational_essay',
    name: 'Human Storyteller',
    tagline: 'Warm, opinionated Substack-style essay voice with strong hooks and memorable rhythm.',
    badge: 'Essay',
    isBuiltIn: true,
    voiceAndCadence:
      'First-principles thinking delivered with human warmth, sharp observations, and a clear point of view. Use short paragraphs, occasional rhetorical questions, and concrete everyday analogies that stick in the reader\'s head.',
    structuralPlaybook:
      'Open with a relatable moment or counterintuitive truth. Build momentum across 4–5 narrative H2 beats rather than rigid encyclopedia entries. End with a memorable takeaway the reader can test today.',
    evidenceRules:
      'Ground opinions in real patterns, research findings, or everyday examples. Stay honest and nuanced—acknowledge when the conventional wisdom actually has a point.',
    targetAudience: 'Curious readers who subscribe for thoughtful perspective, voice, and practical wisdom.',
    bannedPhrases: [...UNIVERSAL_BANNED_AI_PHRASES, 'unlock your potential', 'take it to the next level'],
    styleSample:
      'Nobody quits a new habit because they forgot how to do it. They quit on day nine because the routine demanded a version of themselves that only exists on Sunday nights.',
  },
];

export const DEFAULT_WRITING_SKILL_ID = 'editorial_journalist';

const CUSTOM_SKILLS_STORAGE_KEY = 'ff_studio_custom_writing_skills_v1';
const ACTIVE_SKILL_STORAGE_KEY = 'ff_studio_active_writing_skill_v1';

export function loadCustomWritingSkills(): WritingSkill[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SKILLS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string')
      .map((s) => ({
        ...s,
        isBuiltIn: false,
        bannedPhrases: Array.isArray(s.bannedPhrases) ? s.bannedPhrases.map(String) : [...UNIVERSAL_BANNED_AI_PHRASES],
      }));
  } catch (error) { console.error('Error in src.utils.writingSkills.ts:', error);
    return [];
  }
}

export function saveCustomWritingSkills(skills: WritingSkill[]): void {
  try {
    const customOnly = skills.filter((s) => !s.isBuiltIn);
    localStorage.setItem(CUSTOM_SKILLS_STORAGE_KEY, JSON.stringify(customOnly));
  } catch (error) { console.error('Error in src.utils.writingSkills.ts:', error);
    // ignore quota errors
  }
}

export function loadActiveWritingSkillId(): string {
  try {
    return localStorage.getItem(ACTIVE_SKILL_STORAGE_KEY) || DEFAULT_WRITING_SKILL_ID;
  } catch (error) { console.error('Error in src.utils.writingSkills.ts:', error);
    return DEFAULT_WRITING_SKILL_ID;
  }
}

export function saveActiveWritingSkillId(id: string): void {
  try {
    localStorage.setItem(ACTIVE_SKILL_STORAGE_KEY, id);
  } catch (error) { console.error('Error in src.utils.writingSkills.ts:', error);
    // ignore
  }
}

export function getAllWritingSkills(customSkills: WritingSkill[] = []): WritingSkill[] {
  return [...BUILTIN_WRITING_SKILLS, ...customSkills.filter((s) => !s.isBuiltIn)];
}

export function resolveWritingSkill(
  skillOrId?: Partial<WritingSkill> | string | null,
  customSkills: WritingSkill[] = []
): WritingSkill {
  if (skillOrId && typeof skillOrId === 'object' && typeof skillOrId.name === 'string') {
    const base = BUILTIN_WRITING_SKILLS[0];
    return {
      id: String(skillOrId.id || 'custom_skill'),
      name: String(skillOrId.name).trim() || base.name,
      tagline: String(skillOrId.tagline || '').trim(),
      badge: String(skillOrId.badge || 'Custom'),
      isBuiltIn: Boolean(skillOrId.isBuiltIn),
      voiceAndCadence: String(skillOrId.voiceAndCadence || base.voiceAndCadence).trim(),
      structuralPlaybook: String(skillOrId.structuralPlaybook || base.structuralPlaybook).trim(),
      evidenceRules: String(skillOrId.evidenceRules || base.evidenceRules).trim(),
      targetAudience: String(skillOrId.targetAudience || base.targetAudience).trim(),
      bannedPhrases:
        Array.isArray(skillOrId.bannedPhrases) && skillOrId.bannedPhrases.length > 0
          ? skillOrId.bannedPhrases.map(String).filter(Boolean)
          : base.bannedPhrases,
      styleSample: String(skillOrId.styleSample || '').trim(),
    };
  }
  const all = getAllWritingSkills(customSkills);
  if (typeof skillOrId === 'string') {
    const found = all.find((s) => s.id === skillOrId);
    if (found) return found;
  }
  return BUILTIN_WRITING_SKILLS[0];
}

/**
 * Compiles a WritingSkill into a crisp, high-leverage editorial prompt block for any LLM (Local, Custom, or Gemini).
 */
export function buildWritingSkillPromptBlock(skill?: Partial<WritingSkill> | null): string {
  const s = resolveWritingSkill(skill);
  const banned = Array.from(new Set([...UNIVERSAL_BANNED_AI_PHRASES, ...(s.bannedPhrases || [])])).slice(0, 26);

  return `ACTIVE WRITING SKILL: "${s.name}"
- TARGET READER: ${s.targetAudience}
- VOICE & PROSE CADENCE: ${s.voiceAndCadence}
- STRUCTURAL PLAYBOOK: ${s.structuralPlaybook}
- EDITORIAL QUALITY: Answer the reader’s actual question early. Compare exact models, dates, regions and use cases; explain meaningful tradeoffs in plain language. Attribute claims to supplied sources, distinguish observed facts from inference, preserve useful source links, disclose unknowns. Never imply hands-on tests, unearned ratings or guaranteed rankings. Cut filler; each paragraph earns its place.
- EVIDENCE & HONESTY RULES: ${s.evidenceRules}
- STRICTLY BANNED AI CLICHÉS (NEVER USE): ${banned.map((p) => `"${p}"`).join(', ')}
${s.styleSample ? `- REFERENCE STYLE CADENCE EXAMPLE (match this level of crispness, never copy verbatim): "${s.styleSample}"` : ''}`;
}
