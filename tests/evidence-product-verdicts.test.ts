import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEvidenceFirstAnalysisPrompt,
  validateAndCleanProductAnalysis,
  generateDeterministicEvidenceAnalysis,
  BANNED_GENERIC_PATTERNS,
  ProductEvidenceInput
} from '../src/utils/productAnalysis.js';

describe('Evidence-First Product Analysis & Verdict Quality Suite', () => {

  // -------------------------------------------------------------
  // Test 1: Representative Input 1 — Product with Detailed Specifications
  // -------------------------------------------------------------
  it('1. Detailed specs produce specific, grounded pros, cons, and 5-point purchasing verdict', () => {
    const detailedProduct: ProductEvidenceInput = {
      productName: 'Chemex 8-Cup Classic Pour-Over Glass Coffeemaker',
      brand: 'Chemex',
      price: '$49.50',
      materials: 'Non-porous borosilicate glass, polished wood collar, leather tie',
      specs: {
        capacity: '40 oz (approx. 8 5-oz cups)',
        dimensions: '9.25 x 5 x 5 inches',
        weight: '1.95 lbs',
        filterType: 'Proprietary Chemex bonded paper filters (bonded FP-1)'
      },
      ratings: {
        score: 4.8,
        reviewCount: 3200
      },
      rawUrl: 'https://chemexcoffeemaker.com/classic-eight-cup',
      description: 'The Eight Cup Classic Series coffeemaker used together with the scientifically designed, patented CHEMEX Bonded Filters guarantees our pour over brewing process will deliver the perfect cup of coffee without any sediments or bitter elements.',
      bodySnippet: 'Made of non-porous Borosilicate glass which will not absorb odors or chemical residues. Includes a polished wood collar with leather tie.'
    };

    // 1. Check prompt generation separates verified facts from unknown info
    const prompt = buildEvidenceFirstAnalysisPrompt(detailedProduct);
    assert.ok(prompt.includes('Chemex 8-Cup Classic Pour-Over Glass Coffeemaker'));
    assert.ok(prompt.includes('40 oz (approx. 8 5-oz cups)'));
    assert.ok(prompt.includes('Non-porous borosilicate glass'));
    assert.ok(prompt.includes('4.8/5 (3200 reviews)'));
    assert.ok(prompt.includes('CATEGORY 1: VERIFIED PRODUCT FACTS'));
    assert.ok(prompt.includes('CATEGORY 2: REASONED IMPLICATIONS'));
    assert.ok(prompt.includes('CATEGORY 3: UNKNOWN INFORMATION'));
    assert.ok(prompt.includes('STRICTLY BAN standalone generic filler'));

    // 2. Check deterministic evidence extraction produces grounded outputs
    const analysis = generateDeterministicEvidenceAnalysis(detailedProduct);
    assert.equal(analysis.productName, 'Chemex 8-Cup Classic Pour-Over Glass Coffeemaker');
    assert.equal(analysis.brand, 'Chemex');
    assert.equal(analysis.price, '$49.50');

    // Pros must cite verified materials or capacity
    const hasSpecPro = analysis.pros.some(p => /borosilicate|glass|capacity|dimension|40 oz/i.test(p));
    assert.ok(hasSpecPro, `Expected pro to cite verified material/spec, got: ${JSON.stringify(analysis.pros)}`);

    // Cons must reflect genuine physical trade-off (breakable glass, hand-washing)
    const hasGroundedCon = analysis.cons.some(c => /glass|breakable|care|wash|retailer/i.test(c));
    assert.ok(hasGroundedCon, `Expected con to cite physical trade-off, got: ${JSON.stringify(analysis.cons)}`);

    // Verdict must address suitability, materials, and who should choose an alternative
    assert.ok(analysis.verdict.length > 50);
    assert.ok(/best suited for|suited for/i.test(analysis.verdict));
    assert.ok(/care|maintenance|alternative/i.test(analysis.verdict));
  });

  // -------------------------------------------------------------
  // Test 2: Representative Input 2 — Product with Incomplete Information
  // -------------------------------------------------------------
  it('2. Incomplete information produces cautious, qualified output without fabricating claims', () => {
    const incompleteProduct: ProductEvidenceInput = {
      productName: 'Studio Matte Ceramic Tumbler',
      // No brand, price, specs, materials, or ratings provided
      category: 'Living & Routine'
    };

    const analysis = generateDeterministicEvidenceAnalysis(incompleteProduct);

    // Missing price defaults to check retailer without inventing a dollar amount
    assert.equal(analysis.price, 'Check retailer');

    // Missing rating must NOT be fabricated (no hallucinated "9.4 / 10")
    assert.equal(analysis.productRating, undefined);

    // Award must NOT be "Best Overall" or "Best Budget"
    assert.ok(!/best\s+(?:overall|budget)/i.test(analysis.productTag));

    // Verdict must be qualified rather than asserting certainty
    assert.ok(
      /unverified|candidate|review|before purchase/i.test(analysis.verdict),
      `Expected qualified verdict for sparse data, got: ${analysis.verdict}`
    );

    // Cons must note unverified data rather than inventing fake defects
    const notesUnverified = analysis.cons.some(c => /not retrieved|unverified|review counts|warranty/i.test(c));
    assert.ok(notesUnverified, `Expected con noting unverified data, got: ${JSON.stringify(analysis.cons)}`);
  });

  // -------------------------------------------------------------
  // Test 3: Representative Input 3 — Conflicting or Questionable Data
  // -------------------------------------------------------------
  it('3. Conflicting data & unearned awards are sanitized and corrected', () => {
    const conflictingProduct: ProductEvidenceInput = {
      productName: 'Heavyweight Seasoned Cast Iron Dutch Oven (14 lbs)',
      description: 'Heavy 7-quart cast iron pot designed for campfire and home baking.',
      price: '$289.00',
      category: 'Kitchen & Table'
    };

    // Simulate AI attempting to assign "Best for Travel" and "Best Budget" to a 14 lb, $289 cast iron pot
    const ungroundedAiOutput = {
      productName: 'Heavyweight Seasoned Cast Iron Dutch Oven (14 lbs)',
      brand: 'Cast & Hearth',
      productTag: 'Best for Travel', // Inappropriate award for 14 lb pot
      price: '$289.00',
      productRating: '9.9 / 10', // Fabricated rating not present in evidence
      verdict: 'Great quality and excellent performance. Perfect for everyone.',
      pros: [
        'Great quality', // Naked banned phrase
        'Very reliable', // Naked banned phrase
        'Heavy 7-quart cast iron pot: high thermal mass for braising' // Valid grounded pro
      ],
      cons: [
        'None at all, perfect pot' // Bogus con
      ]
    };

    const cleaned = validateAndCleanProductAnalysis(ungroundedAiOutput, conflictingProduct);

    // 1. "Best for Travel" should be revoked because 14 lb pot has no travel attributes
    assert.notEqual(cleaned.productTag, 'Best for Travel');
    assert.equal(cleaned.productTag, "Curator's Choice");

    // 2. Fabricated rating "9.9 / 10" must be stripped because evidence had no rating
    assert.equal(cleaned.productRating, undefined);

    // 3. Naked banned generic phrases ("Great quality", "Very reliable") must be filtered out
    assert.ok(!cleaned.pros.includes('Great quality'));
    assert.ok(!cleaned.pros.includes('Very reliable'));
    assert.ok(cleaned.pros.some(p => p.includes('cast iron')));

    // 4. Bogus con must be replaced with honest limitation/unknown
    assert.ok(cleaned.cons.some(c => /warranty|review counts|not retrieved/i.test(c)));
  });

  // -------------------------------------------------------------
  // Test 4: Banned Generic Buzzword Pattern Verification
  // -------------------------------------------------------------
  it('4. Banned generic buzzword regexes accurately detect unsupported hype', () => {
    const testPhrases = [
      'great quality',
      'Great Quality',
      'excellent performance',
      'very reliable',
      'easy to use',
      'good value for money',
      'perfect for everyone',
      'top-notch performance'
    ];

    for (const phrase of testPhrases) {
      const isBanned = BANNED_GENERIC_PATTERNS.some(pat => pat.test(phrase));
      assert.ok(isBanned, `Expected "${phrase}" to be recognized as banned generic filler`);
    }

    // Grounded phrases that explain context must NOT be banned
    const validGroundedPhrases = [
      '40-ounce capacity: may suit households that prepare several cups per session',
      'Borosilicate glass carafe resists thermal shock without imparting flavors',
      'Easy to clean thanks to wide-mouth 5-inch vessel opening'
    ];

    for (const phrase of validGroundedPhrases) {
      const isBanned = BANNED_GENERIC_PATTERNS.some(pat => pat.test(phrase));
      assert.ok(!isBanned, `Expected grounded phrase "${phrase}" not to be banned`);
    }
  });

  // -------------------------------------------------------------
  // Test 5: "Best Overall" Award Rules (Requires Multi-Product Comparison)
  // -------------------------------------------------------------
  it('5. Best Overall award requires multi-product comparison evidence', () => {
    // Standalone single product review attempting to claim "Best Overall" without peer context
    const singleProductInput: ProductEvidenceInput = {
      productName: 'Desk Organizer Tray',
      isComparison: false
    };

    const cleanedSingle = validateAndCleanProductAnalysis(
      { productTag: 'Best Overall', productName: 'Desk Organizer Tray' },
      singleProductInput
    );
    // Downgraded because single product evaluation cannot claim Best Overall
    assert.equal(cleanedSingle.productTag, "Curator's Choice");

    // Multi-product comparison with peer products
    const comparisonInput: ProductEvidenceInput = {
      productName: 'Desk Organizer Tray',
      isComparison: true,
      peerProducts: [
        { name: 'Tray A', price: '$40' },
        { name: 'Tray B', price: '$60' }
      ]
    };

    const cleanedComp = validateAndCleanProductAnalysis(
      { productTag: 'Best Overall', productName: 'Desk Organizer Tray' },
      comparisonInput
    );
    // Preserved because peer context exists
    assert.equal(cleanedComp.productTag, 'Best Overall');
  });

  // -------------------------------------------------------------
  // Test 6: Conflicting & Questionable Data Flagging
  // -------------------------------------------------------------
  it('6. Explicit conflicting data is captured in evidenceAudit, cons, and qualified verdict', () => {
    const conflictingInput: ProductEvidenceInput = {
      productName: 'Artisan Solid Brass Pour-Over Dripper',
      materials: 'Solid brass with walnut base',
      conflictingData: ['Listing claims 100% solid brass in heading but specs note brass-plated zinc alloy with lacquer'],
      bodySnippet: 'Features dishwasher safe parts. Hand wash only recommended to protect wood finish.'
    };

    // Test in deterministic analyzer
    const deterministic = generateDeterministicEvidenceAnalysis(conflictingInput);
    assert.ok(deterministic.evidenceAudit?.conflictingInformation, 'Expected conflictingInformation in evidenceAudit');
    assert.ok(deterministic.cons.some(c => /conflicting/i.test(c)), 'Expected con citing conflict');
    assert.ok(/conflicting|verify/i.test(deterministic.verdict), 'Expected qualified verdict flagging conflict');

    // Test in validator
    const validated = validateAndCleanProductAnalysis(
      {
        productName: 'Artisan Solid Brass Pour-Over Dripper',
        verdict: 'A versatile pour-over dripper for everyday coffee brewing.'
      },
      conflictingInput
    );
    assert.ok(validated.cons.some(c => /conflicting/i.test(c)), 'Expected validated con citing conflict');
    assert.ok(/conflicting|verify/i.test(validated.verdict), 'Expected validated verdict flagging conflict');
  });

  // -------------------------------------------------------------
  // Test 7: Backward-Compatible Alias Properties
  // -------------------------------------------------------------
  it('7. Output provides both standard and product-prefixed alias properties', () => {
    const input: ProductEvidenceInput = {
      productName: 'Kanso Minimalist Ceramic Mug',
      price: '$28.00',
      description: 'Hand-thrown stoneware mug with raw clay exterior and glazed interior.'
    };

    const result = generateDeterministicEvidenceAnalysis(input);
    assert.equal(result.productName, 'Kanso Minimalist Ceramic Mug');
    assert.equal(result.price, '$28.00');
    assert.equal(result.productPrice, '$28.00');
    assert.equal(result.verdict, result.productVerdict);
    assert.deepEqual(result.pros, result.productPros);
    assert.deepEqual(result.cons, result.productCons);
    assert.equal(result.imageUrl, result.productImageUrl);
    assert.equal(result.buttonText, result.productButtonText);
    assert.ok(result.evidenceAudit, 'Expected evidenceAudit structure');
    assert.ok(Array.isArray(result.evidenceAudit.verifiedFacts));
    assert.ok(Array.isArray(result.evidenceAudit.reasonedImplications));
    assert.ok(Array.isArray(result.evidenceAudit.unknownInformation));
  });

  // -------------------------------------------------------------
  // Test 8: "Best Budget" Downgrades Without Defensible Pricing
  // -------------------------------------------------------------
  it('8. Best Budget is downgraded when price is high or unverified', () => {
    const expensiveProduct: ProductEvidenceInput = {
      productName: 'Luxury Titanium French Press',
      price: '$180.00'
    };

    const cleaned = validateAndCleanProductAnalysis(
      { productTag: 'Best Budget', productName: 'Luxury Titanium French Press' },
      expensiveProduct
    );
    assert.notEqual(cleaned.productTag, 'Best Budget');
    assert.equal(cleaned.productTag, 'Alternative to Consider');
  });

});
