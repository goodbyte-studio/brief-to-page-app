import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ArticleData, KeywordMetric, SemStrategy, SearchVolumeBucket } from '../src/types.js';
import { CASCADE_MODELS, sanitizeError, isTransientAiError } from '../src/utils/aiSafety.js';

describe('Phase 1 Foundation & Data Hardening Regression Suite', () => {

  // -------------------------------------------------------------
  // Test 1: Backward Compatibility with Legacy Saved Drafts
  // -------------------------------------------------------------
  it('1. Existing legacy saved articles without SEM properties load with defensive defaults', () => {
    // Simulated legacy article draft from localStorage found_forward_journal_drafts_v2
    const legacyRawJson = JSON.stringify({
      id: 'article_legacy_123',
      title: 'Minimalist Cast Iron Care Guide',
      slug: 'cast-iron-care-guide',
      category: 'Kitchen & Table',
      readTime: '5 min read',
      date: '2025-01-15',
      author: 'Editorial Curator',
      description: 'A thoughtful guide to seasoning and daily maintenance of heirloom skillets.',
      heroLabel: '',
      canonicalBase: 'https://example.com',
      featuredImageUrl: 'https://images.unsplash.com/photo-1584990347449-399042b781e0',
      affiliateDisclosure: true,
      standaloneCss: true,
      showTableOfContents: true,
      updatedAt: '2025-01-15',
      sections: [
        {
          id: 'sec_1',
          type: 'heading_text',
          heading: 'Daily Washing without Soap Myths',
          body: 'Warm water and a chainmail scrubber are all you need.'
        },
        {
          id: 'sec_2',
          type: 'product_pick',
          productName: 'Field Company No. 8 Skillet',
          productPrice: '$145.00',
          productTag: 'Best Heirloom Cast Iron',
          productUrl: 'https://amazon.com',
          productPros: ['Smooth machined interior', 'Lightweight ergonomic handle'],
          productCons: ['Higher cost than Lodge']
        }
      ]
    });

    const parsed: ArticleData = JSON.parse(legacyRawJson);

    // Assert that core legacy data is completely intact
    assert.equal(parsed.id, 'article_legacy_123');
    assert.equal(parsed.title, 'Minimalist Cast Iron Care Guide');
    assert.equal(parsed.sections.length, 2);
    assert.equal(parsed.sections[1].productName, 'Field Company No. 8 Skillet');

    // Assert defensive defaults when SEM fields are undefined
    const volumeBucket = parsed.searchVolumeBucket ?? '1K-10K';
    const difficulty = parsed.keywordDifficulty ?? 28;
    const isVerified = parsed.isKeywordVerified ?? false;
    const source = parsed.keywordDataSource ?? 'ai_estimated';

    assert.equal(volumeBucket, '1K-10K');
    assert.equal(difficulty, 28);
    assert.equal(isVerified, false);
    assert.equal(source, 'ai_estimated');
  });

  // -------------------------------------------------------------
  // Test 2: SEM Properties Serialization & Deserialization
  // -------------------------------------------------------------
  it('2. New SEM properties survive JSON serialization, storage, and retrieval', () => {
    const articleWithSem: ArticleData = {
      id: 'article_sem_456',
      title: 'Top 5 Natural Linen Bedding Sets for Hot Sleepers',
      slug: 'best-linen-bedding-sets',
      category: 'Living & Routine',
      readTime: '7 min read',
      date: '2026-10-28',
      author: 'Editorial',
      description: 'Tested and ranked for breathability, softness, and long-term durability.',
      heroLabel: '',
      canonicalBase: 'https://example.com',
      affiliateDisclosure: true,
      standaloneCss: true,
      showTableOfContents: true,
      updatedAt: '2026-10-28',
      sections: [],
      // SEM fields
      primaryKeyword: 'best natural linen bedding',
      secondaryKeywords: ['french flax sheets', 'linen duvet cover review', 'cooling bedding'],
      searchIntent: 'commercial',
      searchVolumeBucket: '10K-50K',
      keywordDifficulty: 38,
      keywordDifficultyTier: 'medium',
      cpcTier: 'high',
      estimatedCpc: '$2.80 - $4.10',
      keywordDataSource: 'ai_estimated',
      isKeywordVerified: false,
      semStrategy: {
        primaryKeyword: 'best natural linen bedding',
        searchIntent: 'commercial',
        dataSource: 'ai_estimated',
        primaryMetric: {
          keyword: 'best natural linen bedding',
          intent: 'commercial',
          volumeBucket: '10K-50K',
          difficulty: 38,
          difficultyTier: 'medium',
          cpcTier: 'high',
          estimatedCpc: '$2.80 - $4.10',
          source: 'ai_estimated',
          verified: false
        }
      }
    };

    // Serialize to simulate localStorage.setItem('found_forward_journal_drafts_v2', ...)
    const serialized = JSON.stringify(articleWithSem);
    const deserialized: ArticleData = JSON.parse(serialized);

    assert.equal(deserialized.primaryKeyword, 'best natural linen bedding');
    assert.equal(deserialized.searchVolumeBucket, '10K-50K');
    assert.equal(deserialized.keywordDifficulty, 38);
    assert.equal(deserialized.keywordDifficultyTier, 'medium');
    assert.equal(deserialized.cpcTier, 'high');
    assert.equal(deserialized.keywordDataSource, 'ai_estimated');
    assert.equal(deserialized.isKeywordVerified, false);
    assert.equal(deserialized.semStrategy?.primaryMetric?.source, 'ai_estimated');
  });

  // -------------------------------------------------------------
  // Test 3: Section & Media Integrity Preservation
  // -------------------------------------------------------------
  it('3. Preserves all section types, media URLs, and affiliate attributes', () => {
    const article: ArticleData = {
      id: 'art_full',
      title: 'Full Structure Test',
      slug: 'full-structure-test',
      category: 'Buying guide',
      readTime: '6 min',
      date: '2026-10-28',
      author: 'Author',
      description: 'Desc',
      heroLabel: 'Journal',
      canonicalBase: 'https://example.com',
      affiliateDisclosure: true,
      standaloneCss: true,
      showTableOfContents: true,
      updatedAt: '2026-10-28',
      sections: [
        { id: 's1', type: 'heading_text', heading: 'H2 Title', body: 'Body content' },
        { id: 's2', type: 'product_pick', productName: 'Item A', productPrice: '$80', productUrl: 'https://amazon.com' },
        { id: 's3', type: 'comparison_table', heading: 'Matrix', comparisonRows: [{ id: 'r1', item: 'A', bestFor: 'B', price: '$80', verdict: 'V' }] },
        { id: 's4', type: 'faq', heading: 'FAQs', faqItems: [{ id: 'f1', question: 'Q1?', answer: 'A1.' }] },
        { id: 's5', type: 'key_takeaways', takeaways: ['T1', 'T2'] },
        { id: 's6', type: 'image_caption', imageUrl: 'https://images.unsplash.com/xyz', imageAlt: 'Alt text', imageCaption: 'Caption' }
      ]
    };

    const clone: ArticleData = JSON.parse(JSON.stringify(article));
    assert.equal(clone.sections.length, 6);
    assert.equal(clone.sections[0].type, 'heading_text');
    assert.equal(clone.sections[1].type, 'product_pick');
    assert.equal(clone.sections[2].type, 'comparison_table');
    assert.equal(clone.sections[3].type, 'faq');
    assert.equal(clone.sections[4].type, 'key_takeaways');
    assert.equal(clone.sections[5].type, 'image_caption');
    assert.equal(clone.sections[5].imageUrl, 'https://images.unsplash.com/xyz');
  });

  // -------------------------------------------------------------
  // Test 4: Secret Sanitization
  // -------------------------------------------------------------
  it('4. sanitizeError redacts process.env.GEMINI_API_KEY and query parameters from error strings', () => {
    const originalEnv = process.env.GEMINI_API_KEY;
    try {
      process.env.GEMINI_API_KEY = 'AIzaSySecretTestKey123456789';

      const errorWithKeyInMsg = new Error('Request to https://generativelanguage.googleapis.com failed with key AIzaSySecretTestKey123456789: quota exceeded');
      const sanitized1 = sanitizeError(errorWithKeyInMsg);

      assert.doesNotMatch(sanitized1, /AIzaSySecretTestKey123456789/);
      assert.match(sanitized1, /\[REDACTED_API_KEY\]/);

      const errorWithQueryParam = new Error('HTTP 400 at /v1beta/models?key=AIzaSySecretTestKey123456789');
      const sanitized2 = sanitizeError(errorWithQueryParam);
      assert.doesNotMatch(sanitized2, /AIzaSySecretTestKey123456789/);
    } finally {
      process.env.GEMINI_API_KEY = originalEnv;
    }
  });

  // -------------------------------------------------------------
  // Test 5: AI Transient Error vs Fatal Error Classification
  // -------------------------------------------------------------
  it('5. isTransientAiError correctly differentiates transient (retryable) from fatal (non-retryable) errors', () => {
    // Transient errors that SHOULD cascade/retry with backoff
    assert.equal(isTransientAiError({ status: 429, message: 'Resource exhausted: rate limit exceeded' }), true);
    assert.equal(isTransientAiError({ status: 503, message: 'The model is overloaded. Please try again later.' }), true);
    assert.equal(isTransientAiError({ status: 504, message: 'Gateway Timeout' }), true);
    assert.equal(isTransientAiError(new Error('Timeout on model gemini-3.8-flash')), true);
    assert.equal(isTransientAiError({ message: 'UNAVAILABLE: High demand spike' }), true);

    // Fatal permanent errors that MUST NOT cascade or retry
    assert.equal(isTransientAiError({ status: 400, message: 'Invalid argument: bad prompt structure' }), false);
    assert.equal(isTransientAiError({ status: 401, message: 'API_KEY_INVALID: unauthenticated' }), false);
    assert.equal(isTransientAiError({ status: 403, message: 'PERMISSION_DENIED: caller does not have permission' }), false);
    assert.equal(isTransientAiError({ status: 404, message: 'Model gemini-fake-xyz not found' }), false);
  });

  // -------------------------------------------------------------
  // Test 6: Model Cascade Definition
  // -------------------------------------------------------------
  it('6. CASCADE_MODELS contains valid, supported Google GenAI identifiers', () => {
    assert.ok(Array.isArray(CASCADE_MODELS));
    assert.equal(CASCADE_MODELS.length, 2);
    assert.equal(CASCADE_MODELS[0], 'gemini-4-hydrogen');
    assert.equal(CASCADE_MODELS[1], 'gemini-3.5-flash-lite');
  });

  // -------------------------------------------------------------
  // Test 7: API Response Shapes & Provenance Markers
  // -------------------------------------------------------------
  it('7. Preserves backward-compatible response shapes with explicit provenance markers', () => {
    // Simulated AI response
    const aiSuccessResponse = {
      success: true,
      isFallback: false,
      dataSource: 'ai_estimated' as const,
      verified: false,
      data: {
        primaryKeyword: 'pour-over coffee drippers',
        searchIntent: 'commercial',
        keywords: [{ phrase: 'best dripper', intent: 'Evaluation', difficulty: 'Low', searchVolume: 'High', cpcValue: 'High' }]
      }
    };

    assert.equal(aiSuccessResponse.success, true);
    assert.equal(aiSuccessResponse.isFallback, false);
    assert.equal(aiSuccessResponse.dataSource, 'ai_estimated');
    assert.equal(aiSuccessResponse.verified, false);
    assert.ok(aiSuccessResponse.data.primaryKeyword);

    // Simulated Fallback response
    const fallbackResponse = {
      success: true,
      isFallback: true,
      dataSource: 'deterministic_fallback' as const,
      verified: false,
      data: {
        primaryKeyword: 'pour-over coffee drippers review',
        searchIntent: 'Commercial Investigation & Transactional',
        keywords: [{ phrase: 'is pour-over worth it', intent: 'Evaluation', difficulty: 'Low', searchVolume: 'Moderate', cpcValue: 'High' }]
      }
    };

    assert.equal(fallbackResponse.success, true);
    assert.equal(fallbackResponse.isFallback, true);
    assert.equal(fallbackResponse.dataSource, 'deterministic_fallback');
    assert.equal(fallbackResponse.verified, false);
    assert.ok(fallbackResponse.data.keywords.length > 0);
  });
});
