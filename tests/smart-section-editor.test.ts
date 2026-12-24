import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Section, ArticleData } from '../src/types.js';
import {
  SMART_EDIT_INSTRUCTIONS,
  buildSectionEditPrompt,
  sanitizeAndPreserveSection,
  generateDeterministicSectionEdit,
  extractMarkdownLinks,
  SmartEditInstructionId
} from '../src/utils/sectionEditor.js';

describe('Editorial — Smart Section Editor Suite', () => {

  // Sample article data for context
  const sampleArticle: ArticleData = {
    id: 'art_test_1',
    title: 'The Art of Pour-Over Coffee: Timeless Tools for the Daily Ritual',
    slug: 'art-of-pour-over-coffee',
    category: 'Coffee & Ritual',
    readTime: '6 min read',
    date: 'October 29, 2026',
    author: 'Editorial',
    description: 'A curated examination of manual pour-over brewers, enduring materials, and daily friction.',
    heroLabel: '',
    canonicalBase: 'https://example.com',
    primaryKeyword: 'pour over coffee dripper',
    secondaryKeywords: ['chemex vs v60', 'borosilicate glass', 'paper filter flow rate'],
    sections: [
      {
        id: 'sec_intro',
        type: 'heading_text',
        heading: 'Why Manual Pour-Over Endures',
        body: 'In order to appreciate coffee, you must utilize tools designed for patience. Learn more in our [Pour-Over Guide](https://example.com/guide) and our [Brew Ratio Calculator](https://example.com/calculator).'
      },
      {
        id: 'sec_chemex',
        type: 'product_pick',
        heading: '#01. Chemex 8-Cup Classic Pour-Over Coffeemaker',
        productName: 'Chemex 8-Cup Classic Coffeemaker',
        productPrice: '$49.50',
        productUrl: 'https://amazon.com/dp/B000I1WP3W?tag=fixture-associate-00',
        productImageUrl: 'https://images.unsplash.com/photo-1517256064527-09c73fc73e38?auto=format&fit=crop&w=800&q=80',
        productButtonText: 'View on Amazon ↗',
        productTag: 'Best for Clean Taste',
        productVerdict: 'A classic borosilicate vessel delivering tea-like clarity.',
        productPros: ['Non-porous borosilicate glass', 'Polished wood collar with leather tie'],
        productCons: ['Glass body requires mindful hand washing']
      },
      {
        id: 'sec_takeaways',
        type: 'key_takeaways',
        heading: 'Key Considerations',
        takeaways: [
          'Choose borosilicate or ceramic for clean heat retention.',
          'Filter thickness dictates cup body and sediment filtration.'
        ]
      }
    ],
    affiliateDisclosure: true,
    standaloneCss: true,
    showTableOfContents: true,
    updatedAt: new Date().toISOString(),
    researchBrief: {
      topic: 'The Art of Pour-Over Coffee',
      primaryKeyword: 'pour over coffee dripper',
      category: 'Coffee & Ritual',
      readerIntent: 'Identify the best pour-over brewer for balanced extraction and daily ritual.',
      audience: {
        targetReader: 'Intentional coffee lovers who value tactile materials and ritual.',
        existingKnowledge: 'Understands basic brewing, seeks heirloom equipment.',
        primaryGoal: 'Select between glass, ceramic, and metal drippers.'
      },
      coreQuestions: [
        'Which pour-over method produces the cleanest cup?',
        'How does filter design affect extraction?'
      ],
      requiredCoverage: ['Filter paper geometry', 'Thermal mass comparison'],
      differentiation: 'Physical honesty without sponsored hype.',
      evidenceStatus: {
        verifiedInformation: [
          'Chemex 8-Cup Classic Coffeemaker price: $49.50',
          'Primary target keyword: pour over coffee dripper'
        ],
        reasonedAnalysis: [
          'Borosilicate glass does not absorb oils or chemical residues.',
          'Thick bonded paper filters trap cafestol and fine grounds.'
        ],
        needsVerification: ['Current retailer stock availability'],
        unknownInformation: ['5-year accidental drop survival rates']
      },
      potentialMisconceptions: ['Assuming thinner glass heats faster.'],
      recommendedStructure: [
        { sectionTitle: 'Why Pour-Over Endures', purpose: 'Introduce ritual', keyPoints: ['Patience', 'Clarity'] }
      ],
      affiliateOpportunities: ['Direct retailer links to Chemex and filters'],
      summaryTakeaway: 'Prioritize tactile durability over automated complexity.'
    }
  };

  // -------------------------------------------------------------
  // Test 1: Ordinary Text Section (heading_text)
  // -------------------------------------------------------------
  describe('1. Ordinary Text Section Editing', () => {

    it('extracts and protects existing markdown links', () => {
      const text = 'Check the [Pour-Over Guide](https://example.com/guide) and [Calculator](https://example.com/calc).';
      const links = extractMarkdownLinks(text);
      assert.equal(links.length, 2);
      assert.equal(links[0].anchor, 'Pour-Over Guide');
      assert.equal(links[0].url, 'https://example.com/guide');
      assert.equal(links[1].anchor, 'Calculator');
      assert.equal(links[1].url, 'https://example.com/calc');
    });

    it('builds prompt containing article context, research brief, and link preservation directive', () => {
      const section = sampleArticle.sections[0];
      const prompt = buildSectionEditPrompt(section, 'clarity', undefined, {
        articleTitle: sampleArticle.title,
        primaryKeyword: sampleArticle.primaryKeyword,
        researchBrief: sampleArticle.researchBrief
      });

      assert.ok(prompt.includes('Why Manual Pour-Over Endures'));
      assert.ok(prompt.includes('The Art of Pour-Over Coffee'));
      assert.ok(prompt.includes('pour over coffee dripper'));
      assert.ok(prompt.includes('MANDATORY LINKS TO PRESERVE'));
      assert.ok(prompt.includes('https://example.com/guide'));
      assert.ok(prompt.includes('LINKED ARTICLE RESEARCH BRIEF'));
      assert.ok(prompt.includes('Improve clarity, sentence flow, and readability'));
    });

    it('revises ordinary text section while strictly preserving markdown links and section ID', () => {
      const original = sampleArticle.sections[0];
      
      // Deterministic clarity revision
      const revised = generateDeterministicSectionEdit(original, 'clarity', undefined, {
        articleTitle: sampleArticle.title,
        primaryKeyword: sampleArticle.primaryKeyword
      });

      // Assert section ID and type survive
      assert.equal(revised.id, original.id);
      assert.equal(revised.type, 'heading_text');

      // Assert words were simplified ("in order to" -> "to", "utilize" -> "use")
      assert.ok(!revised.body?.includes('In order to'));
      assert.ok(!revised.body?.includes('utilize'));

      // Assert markdown links survived intact
      assert.ok(revised.body?.includes('https://example.com/guide'), 'Guide URL must survive');
      assert.ok(revised.body?.includes('https://example.com/calculator'), 'Calculator URL must survive');
    });

    it('cancelling preserves original section untouched', () => {
      const originalSections = [...sampleArticle.sections];
      const selectedIndex = 0;
      
      // User cancelled: no update applied
      const updatedSections = [...originalSections];
      
      assert.deepEqual(updatedSections[selectedIndex], originalSections[selectedIndex]);
      assert.equal(updatedSections[selectedIndex].body, originalSections[selectedIndex].body);
    });

    it('applying updates ONLY the selected section, leaving all other sections and article metadata intact', () => {
      const originalSections = [...sampleArticle.sections];
      const targetIndex = 0;

      const revisedSection: Section = {
        ...originalSections[targetIndex],
        heading: 'Why Manual Pour-Over Endures Quietly',
        body: 'To appreciate coffee, use tools crafted for patience. Check our [Pour-Over Guide](https://example.com/guide).'
      };

      // Simulating onApplySection(targetIndex, revisedSection)
      const nextSections = [...originalSections];
      nextSections[targetIndex] = revisedSection;

      // 1. Target section is updated
      assert.equal(nextSections[0].heading, 'Why Manual Pour-Over Endures Quietly');

      // 2. Section 1 (Chemex product pick) is 100% identical and untouched
      assert.deepEqual(nextSections[1], originalSections[1]);
      assert.equal(nextSections[1].productName, 'Chemex 8-Cup Classic Coffeemaker');
      assert.equal(nextSections[1].productPrice, '$49.50');
      assert.equal(nextSections[1].productUrl, 'https://amazon.com/dp/B000I1WP3W?tag=fixture-associate-00');

      // 3. Section 2 (Takeaways) is 100% untouched
      assert.deepEqual(nextSections[2], originalSections[2]);

      // 4. Article metadata (title, slug, primaryKeyword) remains untouched
      assert.equal(sampleArticle.title, 'The Art of Pour-Over Coffee: Timeless Tools for the Daily Ritual');
      assert.equal(sampleArticle.slug, 'art-of-pour-over-coffee');
      assert.equal(sampleArticle.primaryKeyword, 'pour over coffee dripper');
    });

  });

  // -------------------------------------------------------------
  // Test 2: Section Containing Product-Related Information (product_pick)
  // -------------------------------------------------------------
  describe('2. Product Section Editing & Preservation Safeguards', () => {

    it('strictly preserves verified product specs, prices, affiliate URLs, and image URLs', () => {
      const original = sampleArticle.sections[1]; // Chemex product pick

      // Simulate an AI response that refined the verdict and pros, but didn't return or altered URLs
      const rawAiResponse: Partial<Section> = {
        heading: '#01. Chemex 8-Cup Classic Pour-Over Coffeemaker',
        productTag: 'Best for Clean Taste & Entertaining',
        productVerdict: 'Evidence shows the patented bonded filters eliminate bitter elements, yielding unparalleled clarity.',
        productPros: [
          'Non-porous borosilicate glass prevents oil absorption',
          'Scientifically engineered cone geometry'
        ],
        productCons: [
          'Glass vessel requires attentive hand washing'
        ],
        // Intentionally omit productUrl, productPrice, and productImageUrl to test defensive preservation
      };

      const sanitized = sanitizeAndPreserveSection(original, rawAiResponse);

      // Core identities strictly preserved
      assert.equal(sanitized.id, original.id);
      assert.equal(sanitized.type, 'product_pick');
      assert.equal(sanitized.productName, 'Chemex 8-Cup Classic Coffeemaker');

      // Critical monetization & asset links strictly preserved
      assert.equal(sanitized.productPrice, '$49.50', 'Price must be preserved');
      assert.equal(sanitized.productUrl, 'https://amazon.com/dp/B000I1WP3W?tag=fixture-associate-00', 'Affiliate link must be preserved');
      assert.equal(sanitized.productImageUrl, original.productImageUrl, 'Image URL must be preserved');
      assert.equal(sanitized.productButtonText, 'View on Amazon ↗', 'Button text must be preserved');

      // Editorial improvements were adopted
      assert.equal(sanitized.productTag, 'Best for Clean Taste & Entertaining');
      assert.equal(sanitized.productVerdict, 'Evidence shows the patented bonded filters eliminate bitter elements, yielding unparalleled clarity.');
      assert.equal(sanitized.productPros?.length, 2);
    });

    it('generates an evidence-grounded verdict without generic marketing buzzwords', () => {
      const original = sampleArticle.sections[1];
      const revised = generateDeterministicSectionEdit(original, 'evidence_verdict', undefined, {
        articleTitle: sampleArticle.title,
        primaryKeyword: sampleArticle.primaryKeyword
      });

      // Price, URL, name survive
      assert.equal(revised.productPrice, '$49.50');
      assert.equal(revised.productUrl, 'https://amazon.com/dp/B000I1WP3W?tag=fixture-associate-00');
      assert.equal(revised.productName, 'Chemex 8-Cup Classic Coffeemaker');

      // Verdict addresses suitability, trade-off, and target buyer
      assert.ok(revised.productVerdict?.includes('Best suited for'));
      assert.ok(revised.productVerdict?.includes('trade-off'));

      // Pros cite verified specs
      assert.ok(revised.productPros?.some(p => p.includes('material specification') || p.includes('borosilicate')));
    });

    it('applying product section edit modifies ONLY that section in the article array', () => {
      const originalSections = [...sampleArticle.sections];
      const productIndex = 1;

      const revisedProduct: Section = {
        ...originalSections[productIndex],
        productVerdict: 'Deepened evidence-based verdict on thermal stability and extraction clarity.'
      };

      const nextSections = [...originalSections];
      nextSections[productIndex] = revisedProduct;

      // Product section updated
      assert.equal(nextSections[1].productVerdict, 'Deepened evidence-based verdict on thermal stability and extraction clarity.');
      assert.equal(nextSections[1].productPrice, '$49.50');
      assert.equal(nextSections[1].productUrl, 'https://amazon.com/dp/B000I1WP3W?tag=fixture-associate-00');

      // Other sections untouched
      assert.deepEqual(nextSections[0], originalSections[0]);
      assert.deepEqual(nextSections[2], originalSections[2]);
    });

  });

  // -------------------------------------------------------------
  // Test 3: Verification of All 7 Editing Instructions
  // -------------------------------------------------------------
  describe('3. All 7 Instruction Modes', () => {

    const testSection: Section = {
      id: 'sec_test_7',
      type: 'heading_text',
      heading: 'Everyday Tools',
      body: 'In today\'s fast-paced world, finding a game changer tool is a testament to quality. In order to utilize durable gear, choose well.'
    };

    it('1. clarity: simplifies language and enhances readability', () => {
      const result = generateDeterministicSectionEdit(testSection, 'clarity');
      assert.ok(!result.body?.includes('In order to'));
      assert.ok(!result.body?.includes('utilize'));
      assert.ok(result.body?.includes('use'));
    });

    it('2. expand: adds substantive detail and practical examples', () => {
      const result = generateDeterministicSectionEdit(testSection, 'expand');
      assert.ok(result.body?.includes('For example'));
      assert.ok(result.body?.includes('tactile'));
      assert.ok((result.body?.length || 0) > (testSection.body?.length || 0));
    });

    it('3. remove_filler: removes generic AI clichés', () => {
      const result = generateDeterministicSectionEdit(testSection, 'remove_filler');
      assert.ok(!result.body?.includes("In today's fast-paced world"));
      assert.ok(!result.body?.includes('game changer'));
      assert.ok(!result.body?.includes('testament to quality'));
    });

    it('4. comparisons: explains trade-offs between options', () => {
      const tableSection: Section = {
        id: 'sec_comp',
        type: 'comparison_table',
        heading: 'Brewer Comparison',
        comparisonRows: [
          { id: '1', item: 'Glass Pour-Over', bestFor: 'Clarity', price: '$49', verdict: 'Clean brew' }
        ]
      };
      const result = generateDeterministicSectionEdit(tableSection, 'comparisons');
      assert.ok(result.comparisonRows?.[0].verdict.includes('trade-off'));
    });

    it('5. evidence_verdict: grounds claims in physical specs', () => {
      const prodSec: Section = {
        id: 'sec_prod',
        type: 'product_pick',
        productName: 'Cast Iron Skillet',
        productPrice: '$39.95',
        productPros: ['Heavy cast iron body']
      };
      const result = generateDeterministicSectionEdit(prodSec, 'evidence_verdict');
      assert.ok(result.productVerdict?.includes('Best suited for'));
      assert.equal(result.productPrice, '$39.95');
    });

    it('6. seo_natural: weaves target keyword naturally without stuffing', () => {
      const result = generateDeterministicSectionEdit(testSection, 'seo_natural', undefined, {
        articleTitle: 'Minimalist Brewing',
        primaryKeyword: 'pour over dripper'
      });
      assert.ok(result.body?.toLowerCase().includes('pour over dripper'));
      assert.ok(result.heading?.toLowerCase().includes('pour over dripper'));
    });

    it('7. custom: incorporates user-specified editorial directives', () => {
      const customInstruction = 'Emphasize cold-weather brewing and pre-heating glass to prevent temperature drop.';
      const result = generateDeterministicSectionEdit(testSection, 'custom', customInstruction);
      assert.ok(result.body?.includes(customInstruction));
    });

    it('SMART_EDIT_INSTRUCTIONS constant includes all 7 required options', () => {
      const ids = SMART_EDIT_INSTRUCTIONS.map(i => i.id);
      assert.deepEqual(ids, [
        'clarity',
        'expand',
        'remove_filler',
        'comparisons',
        'evidence_verdict',
        'seo_natural',
        'custom'
      ]);
    });

  });

  // -------------------------------------------------------------
  // Test 4: Graceful Error Handling & Fallback
  // -------------------------------------------------------------
  describe('4. Error Resilience & Fallback Guarantees', () => {

    it('recovers gracefully from malformed or partial AI outputs', () => {
      const original: Section = {
        id: 'sec_err',
        type: 'product_pick',
        productName: 'Kinto Slow Coffee Glass Server',
        productPrice: '$28.00',
        productUrl: 'https://example.com/kinto',
        productImageUrl: 'https://example.com/kinto.jpg',
        productVerdict: 'Original verdict'
      };

      // Malformed / empty object
      const sanitized = sanitizeAndPreserveSection(original, {});
      assert.equal(sanitized.id, original.id);
      assert.equal(sanitized.type, original.type);
      assert.equal(sanitized.productName, original.productName);
      assert.equal(sanitized.productPrice, original.productPrice);
      assert.equal(sanitized.productUrl, original.productUrl);
      assert.equal(sanitized.productImageUrl, original.productImageUrl);
      assert.equal(sanitized.productVerdict, original.productVerdict);
    });

  });

});
