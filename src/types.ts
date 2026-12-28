export type SectionType = 
  | 'heading_text' 
  | 'product_pick' 
  | 'callout' 
  | 'faq' 
  | 'key_takeaways' 
  | 'image_caption'
  | 'comparison_table'
  | 'how_to_steps'
  | 'pros_cons';

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface ComparisonRow {
  id: string;
  item: string;
  bestFor: string;
  price: string;
  verdict: string;
  url?: string;
  imageUrl?: string;
  award?: string;
  awardRationale?: string;
  specs?: string;
  rating?: string;
  strength?: string;
  weakness?: string;
  sourceUrl?:string;
  sourceDate?:string;
  sourceType?:string;
  linkReview?:boolean;
}

export type WorkspaceViewMode = 'guided' | 'split' | 'editor' | 'preview';

export interface TutorialStep {
  id: string;
  stepNumber: number;
  title: string;
  instruction: string;
  tip?: string;
}

export interface MediaCredit { author: string; license: string; licenseUrl: string; sourceUrl: string }

export interface Section {
  id: string;
  type: SectionType;
  sourceIds?: number[]; // One-based references to ArticleData.sources
  heading?: string;
  body?: string;
  
  // Product pick fields
  productName?: string;
  productTag?: string; // e.g. "Best Overall", "Curator's Choice", "Best Value"
  productPrice?: string;
  productUrl?: string;
  productButtonText?: string;
  productImageUrl?: string;
  productImageCredit?: MediaCredit;
  productVerdict?: string;
  productPros?: string[];
  productCons?: string[];
  productRating?: string;
  productSourceDate?: string;
  productSourceUrl?: string;
  productLinkReview?: boolean;
  productSourceType?: string;

  // Standalone Pros & Cons
  prosList?: string[];
  consList?: string[];

  // How-To Steps
  tutorialSteps?: TutorialStep[];

  // Callout fields
  calloutType?: 'note' | 'tip' | 'quote' | 'caution';
  calloutTitle?: string;

  // FAQ fields
  faqItems?: FaqItem[];

  // Key Takeaways fields
  takeaways?: string[];

  // Image & Caption fields
  imageUrl?: string;
  imageAlt?: string;
  imageCaption?: string;
  imageCredit?: MediaCredit;

  // Comparison Table
  comparisonRows?: ComparisonRow[];
}

export const SEARCH_INTENTS = ['commercial', 'informational', 'transactional', 'navigational', 'local'] as const;
export type SearchIntent = typeof SEARCH_INTENTS[number];

export interface ArticleData {
  publicationOrigin?: 'supplied';
  /** Author notes stay local; not printed as article prose or sent for automatic research. */
  publicationNotes?: string;
  id: string;
  themeId?: string;
  editorialIntent?: { format: string; styleId: string; styleLabel: string; formatSource: 'manual'|'ai'|'fallback'; styleSource: 'manual'|'ai'|'fallback'; originalTopic?:string; workingTitle?:string; titleSource?:'manual'|'ai'|'fallback'; targetWords?:number; lengthSource?:'manual'|'ai'|'fallback' };
  researchEvidence?: {topic:string;sources:Array<{title:string;uri:string;excerpt:string;role?:import("./server/researchQuality").EvidenceRole;publishedAt?:string;retrievedAt?:string}>;sourceImageLeads?:import("./server/sourceImageLeads").SourceImageLead[]};
  sources?: Array<{ title: string; uri: string }>;
  researchReview?: { warning?:string; references:Array<{url:string;status:string}> };
  title: string;
  slug: string;
  category: string;
  readTime: string;
  date: string;
  author: string;
  description: string;
  heroLabel: string;
  canonicalBase: string;
  articleDirectory?: string;
  featuredImageUrl?: string;
  featuredImageAlt?: string;
  featuredImageCaption?: string;
  featuredImageCredit?: MediaCredit;
  videoReferences?: Array<{ title: string; url: string }>;
  reserveAdSlots?: boolean;
  adSlotsOverride?: import("./utils/adLayout").ArticleAdOverride;
  layoutOverride?: import("./utils/articleLayoutPlan").ArticleLayoutPreset;
  pendingArticleMedia?: import("./utils/pendingArticleMedia").PendingArticleMedia;
  pendingSourceImage?: import("./server/sourceImageLeads").SourceImageLead;
  rejectedSourceImageUrls?: string[];
  mediaSearchSummary?: {status:"ready"|"unavailable";searchedAt:string;reviewable:number;pending:number;unfilled:number;detail?:string};
  tags?: string[];
  sections: Section[];
  affiliateDisclosure: boolean;
  standaloneCss: boolean; // whether to inline CSS in exported HTML
  showTableOfContents: boolean; // Clickable numbered index navigation
  tableOfContentsTitle?: string;
  floatingAffiliateBar?: boolean; // Floating bottom conversion buy bar on scroll
  affiliateTag?: string; // User-supplied associate ID only.
  primaryKeyword?: string;
  secondaryKeywords?: string[];
  targetAudience?: string;
  searchIntent?: SearchIntent;
  targetWordCount?: number;
  toneOfVoice?: string;
  frameworkType?: 'roundup' | 'review' | 'versus' | 'howto' | 'listicle' | 'pillar' | 'serp_feature' | 'ecommerce_category' | 'seo_hub' | 'service_pages' | 'local_landing' | 'brand_page';
  updatedAt: string;

  // SEM & Keyword Strategy (Backward-compatible, optional fields)
  semStrategy?: SemStrategy;
  searchVolumeBucket?: SearchVolumeBucket;
  keywordDifficulty?: number; // 0 - 100
  keywordDifficultyTier?: KeywordDifficultyTier;
  cpcTier?: CpcTier;
  estimatedCpc?: string;
  keywordDataSource?: KeywordDataSource;
  isKeywordVerified?: boolean;

  // Article Research Brief & Editorial Strategy (Phase 2)
  researchBrief?: ArticleResearchBrief;
}

export interface EvidenceStatus {
  verifiedInformation: string[]; // Supported directly by source material or extracted data
  reasonedAnalysis: string[];    // Logical inferences and reasoned interpretations based on facts
  needsVerification: string[];   // Important claims lacking conclusive evidence
  unknownInformation: string[];  // Known unknowns, unretrieved metrics, unverified specs
}

export interface BriefSectionPlan {
  sectionTitle: string;
  purpose: string;
  keyPoints: string[];
}

export interface ArticleResearchBrief {
  id?: string;
  topic: string;
  primaryKeyword: string;
  secondaryKeywords?: string[];
  category?: string;
  readerIntent: string; // What the reader is trying to accomplish or decide
  audience: {
    targetReader: string;
    existingKnowledge: string;
    primaryGoal: string;
  };
  coreQuestions: string[]; // Most important questions the article must answer early and thoroughly
  requiredCoverage: string[]; // Subjects, explanations, comparisons, practical advice
  differentiation: string; // What makes this piece authoritative and valuable compared to generic AI slop
  evidenceStatus: EvidenceStatus;
  potentialMisconceptions: string[]; // Assumptions/myths that must be checked
  recommendedStructure: BriefSectionPlan[]; // Logical progression from initial question to conclusion
  affiliateOpportunities: string[]; // Natural, unforced integration points for products/tools
  summaryTakeaway?: string;
  createdAt?: string;
}

export type KeywordDataSource = 
  | 'verified_provider'      // Direct API data from Google Ads / Ahrefs / SEMrush
  | 'ai_estimated'           // Heuristic AI model estimations (Gemini)
  | 'deterministic_fallback' // Rule-based local heuristic matrix
  | 'manual_entry';          // Manually entered by author

export type SearchVolumeBucket = 
  | '0-100'
  | '100-1K'
  | '1K-10K'
  | '10K-50K'
  | '50K+'
  | string;

export type KeywordDifficultyTier = 'easy' | 'medium' | 'hard' | 'very_hard';

export type CpcTier = 'low' | 'moderate' | 'high' | 'very_high';

export interface KeywordMetric {
  keyword: string;
  intent?: SearchIntent;
  volumeBucket?: SearchVolumeBucket;
  difficulty?: number; // 0 - 100 score
  difficultyTier?: KeywordDifficultyTier;
  cpcTier?: CpcTier;
  estimatedCpc?: string; // e.g. "$1.50 - $3.20"
  source: KeywordDataSource;
  verified: boolean; // True ONLY if connected to a verified third-party keyword data provider
}

export interface SemStrategy {
  primaryKeyword?: string;
  primaryMetric?: KeywordMetric;
  secondaryKeywords?: string[];
  secondaryMetrics?: KeywordMetric[];
  searchIntent?: SearchIntent;
  dataSource?: KeywordDataSource;
  notes?: string;
}

export interface BlogFrameworkInfo {
  id: string;
  name: string;
  badge: string;
  description: string;
  bestFor: string;
  estimatedWords: string;
  intent: SearchIntent;
  frameworkType: 'roundup' | 'review' | 'versus' | 'howto' | 'listicle' | 'pillar' | 'serp_feature' | 'ecommerce_category' | 'seo_hub' | 'service_pages' | 'local_landing' | 'brand_page';
}

export type PreviewDevice = 'desktop' | 'tablet' | 'mobile';
export type PreviewMode = 'desktop' | 'mobile' | 'card' | 'serp' | 'audit' | 'code';

export interface ArticleTheme {
  id: string;
  layoutVariant?: 'found-forward-v5';
  siteName?: string;
  siteBaseUrl?: string;
  siteArticleDirectory?: string;
  siteAdSlotsDefault?: boolean;
  siteAuthor?: string;
  name: string;
  description: string;
  isBuiltIn?: boolean;
  htmlTemplate: string;
  customCss: string;
  fontSummary?: string;
  swatches: {
    bg: string;
    surface: string;
    ink: string;
    accent: string;
  };
  createdAt: string;
  updatedAt: string;
}


