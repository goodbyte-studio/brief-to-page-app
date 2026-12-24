import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResearchBriefPrompt,
  validateAndCleanResearchBrief,
  generateDeterministicResearchBrief,
  formatBriefForArticlePrompt,
  ResearchBriefInput
} from '../src/utils/researchBrief.js';

describe('Article Research Brief & Planning Quality Suite', () => {

  // -------------------------------------------------------------
  // Test 1: Representative Article Type 1 — Informational Article
  // (e.g., "How to Clean and Season Cast Iron Cookware")
  // -------------------------------------------------------------
  it('1. Generates an evidence-grounded research brief for an informational article', () => {
    const infoInput: ResearchBriefInput = {
      topic: 'How to Clean and Season Cast Iron Cookware',
      primaryKeyword: 'season cast iron cookware',
      secondaryKeywords: ['cast iron cleaning', 'polymerized oil layer', 'strip cast iron rust', 'cast iron maintenance'],
      category: 'Care & Maintenance',
      niche: 'Heirloom Kitchenware',
      framework: 'howto',
      customNotes: 'Focus on high smoke point oils (grapeseed/flaxseed) and dispel the myth that dish soap destroys modern seasoning.'
    };

    // 1. Check prompt generation sets up how-to framework and anti-slop rules
    const prompt = buildResearchBriefPrompt(infoInput);
    assert.ok(prompt.includes('How to Clean and Season Cast Iron Cookware'));
    assert.ok(prompt.includes('season cast iron cookware'));
    assert.ok(prompt.includes('STRICT EVIDENCE CLASSIFICATION PROTOCOL'));
    assert.ok(prompt.includes('ANTI-GENERIC AI SLOP DISCIPLINE'));
    assert.ok(prompt.includes('BANNED CLICHES'));

    // 2. Check deterministic fallback and generator
    const brief = generateDeterministicResearchBrief(infoInput);
    assert.equal(brief.topic, 'How to Clean and Season Cast Iron Cookware');
    assert.equal(brief.primaryKeyword, 'season cast iron cookware');

    // Intent must be instructional and practical
    assert.ok(/method|technique|safely|clean|season/i.test(brief.readerIntent));

    // Core questions must focus on process, prerequisites, and common mistakes
    assert.ok(brief.coreQuestions.length >= 3);
    const hasTechniqueQuestion = brief.coreQuestions.some(q => /technique|step|method|tools/i.test(q));
    assert.ok(hasTechniqueQuestion, `Expected technique question, got: ${JSON.stringify(brief.coreQuestions)}`);

    // Evidence status must classify into all 4 tiers
    assert.ok(brief.evidenceStatus.verifiedInformation.length > 0);
    assert.ok(brief.evidenceStatus.reasonedAnalysis.length > 0);
    assert.ok(brief.evidenceStatus.needsVerification.length > 0);
    assert.ok(brief.evidenceStatus.unknownInformation.length > 0);

    // Potential misconceptions must debunk cast-iron myths
    assert.ok(brief.potentialMisconceptions.length >= 1);
    const hasMyth = brief.potentialMisconceptions.some(m => /cleaning|soap|chemicals|heat|patina/i.test(m));
    assert.ok(hasMyth, `Expected myth addressed, got: ${JSON.stringify(brief.potentialMisconceptions)}`);
  });

  // -------------------------------------------------------------
  // Test 2: Representative Article Type 2 — Affiliate Comparison
  // (e.g., "Chemex vs V60: Ceramic and Glass Pour-Over Comparison")
  // -------------------------------------------------------------
  it('2. Generates a balanced, trade-off-focused brief for an affiliate versus comparison', () => {
    const comparisonInput: ResearchBriefInput = {
      topic: 'Chemex vs Hario V60: Pour-Over Coffee Brewer Comparison',
      primaryKeyword: 'chemex vs v60',
      secondaryKeywords: ['pour over coffee comparison', 'thick bonded filters', 'v60 spiral ribs', 'clarity vs body'],
      category: 'Coffee & Ritual',
      niche: 'Morning Essentials',
      framework: 'versus',
      products: [
        {
          name: 'Chemex 8-Cup Classic Pour-Over Coffeemaker',
          price: '$49.50',
          bestFor: 'Batch brewing & clean tea-like clarity',
          award: 'Best for Clean Taste & Entertaining'
        },
        {
          name: 'Hario V60 Ceramic Coffee Dripper Size 02',
          price: '$25.00',
          bestFor: 'Single-cup precision & nuanced floral notes',
          award: 'Best for Single-Cup Precision'
        }
      ],
      customNotes: 'Highlight paper filter thickness differences: Chemex bonded filters remove oils; V60 paper allows higher flow rate.'
    };

    const brief = generateDeterministicResearchBrief(comparisonInput);
    assert.equal(brief.topic, 'Chemex vs Hario V60: Pour-Over Coffee Brewer Comparison');

    // Intent must address comparison and decision-making
    assert.ok(/decide|competing|versus|trade-offs|lifestyle/i.test(brief.readerIntent));

    // Core questions must tackle mechanical/design differences and user profiles
    assert.ok(brief.coreQuestions.some(q => /difference|profile|trade-off/i.test(q)));

    // Verified information must cite the candidate products and prices
    const verifiedText = brief.evidenceStatus.verifiedInformation.join(' ');
    assert.ok(verifiedText.includes('Chemex 8-Cup Classic'));
    assert.ok(verifiedText.includes('Hario V60 Ceramic'));
    assert.ok(verifiedText.includes('$49.50') || verifiedText.includes('$25.00'));

    // Structure must include immediate answer and comparison
    assert.ok(brief.recommendedStructure.length >= 3);
    assert.ok(brief.recommendedStructure[0].sectionTitle.includes('Immediate') || brief.recommendedStructure[0].sectionTitle.includes('Summary'));

    // Affiliate opportunities must integrate both candidate products
    assert.ok(brief.affiliateOpportunities.length >= 1);
  });

  // -------------------------------------------------------------
  // Test 3: Representative Article Type 3 — Practical Buying Guide
  // (e.g., "Minimalist Mechanical Keyboards for Ergonomic Writing")
  // -------------------------------------------------------------
  it('3. Generates an evidence-first brief for a multi-product buying guide', () => {
    const guideInput: ResearchBriefInput = {
      topic: 'Best Minimalist Mechanical Keyboards for Long-Form Writers',
      primaryKeyword: 'best mechanical keyboard for writers',
      secondaryKeywords: ['ergonomic keyboard', 'quiet tactile switches', 'aluminum body keyboard', 'wireless mechanical keyboard'],
      category: 'Workspace & Tools',
      niche: 'Desk Setup',
      framework: 'roundup',
      products: [
        { name: 'Keychron Q1 Pro Wireless Custom Mechanical Keyboard', price: '$199.00', bestFor: 'Solid CNC aluminum heft and sound dampening', award: 'Best Overall' },
        { name: 'NuPhy Air75 V2 Low-Profile Keyboard', price: '$119.95', bestFor: 'Portable travel writing with low wrist angle', award: 'Best Low-Profile' },
        { name: 'Logitech MX Mechanical Mini', price: '$149.99', bestFor: 'Seamless multi-device office switching', award: 'Best Multi-Device' }
      ]
    };

    const brief = generateDeterministicResearchBrief(guideInput);

    // Intent must address finding the best option with durability and ergonomics
    assert.ok(/best|enduring|utility|tactile|performance/i.test(brief.readerIntent));

    // Must have candidate models in verified facts
    const verified = brief.evidenceStatus.verifiedInformation.join(' ');
    assert.ok(verified.includes('Keychron Q1 Pro'));
    assert.ok(verified.includes('NuPhy Air75 V2'));

    // Reasoned analysis must evaluate material life and ergonomics
    const reasoned = brief.evidenceStatus.reasonedAnalysis.join(' ');
    assert.ok(reasoned.length > 20);

    // Unknown info must explicitly state limits
    assert.ok(brief.evidenceStatus.unknownInformation.length > 0);

    // Anti-slop differentiation must be present
    assert.ok(brief.differentiation.length > 20);
    assert.ok(!brief.differentiation.includes('in today\'s fast-paced world'));
  });

  // -------------------------------------------------------------
  // Test 4: Defensively Normalizes and Cleans Imperfect LLM Outputs
  // -------------------------------------------------------------
  it('4. Normalizes partial or missing fields into a robust ArticleResearchBrief', () => {
    const rawPartial = {
      readerIntent: 'Help buyer choose a tea kettle.',
      coreQuestions: ['Which kettle heats fastest?'],
      potentialMisconceptions: ['Electric is always cheaper than stovetop.'],
      evidenceStatus: {
        verifiedInformation: ['Fellow Stagg EKG: $165'],
        reasonedAnalysis: ['Gooseneck spout provides precise water stream.']
      }
    };

    const input: ResearchBriefInput = {
      topic: 'Modern Electric Gooseneck Kettles',
      primaryKeyword: 'electric gooseneck kettle'
    };

    const cleaned = validateAndCleanResearchBrief(rawPartial, input);

    // Assert normalized fields
    assert.equal(cleaned.topic, 'Modern Electric Gooseneck Kettles');
    assert.equal(cleaned.primaryKeyword, 'electric gooseneck kettle');
    assert.equal(cleaned.readerIntent, 'Help buyer choose a tea kettle.');
    assert.deepEqual(cleaned.coreQuestions, ['Which kettle heats fastest?']);
    assert.equal(cleaned.evidenceStatus.verifiedInformation[0], 'Fellow Stagg EKG: $165');

    // Missing tiers must be filled defensively
    assert.ok(cleaned.evidenceStatus.needsVerification.length > 0);
    assert.ok(cleaned.evidenceStatus.unknownInformation.length > 0);

    // Audience must have defaults
    assert.ok(cleaned.audience.targetReader.length > 0);
    assert.ok(cleaned.audience.primaryGoal.length > 0);

    // Recommended structure must be populated
    assert.ok(cleaned.recommendedStructure.length >= 3);
  });

  // -------------------------------------------------------------
  // Test 5: Injected Article Prompt Formatter Enforces Anti-Slop Rules
  // -------------------------------------------------------------
  it('5. Injected prompt formatter formats brief and mandates early answers & anti-slop rules', () => {
    const brief = generateDeterministicResearchBrief({
      topic: 'Linen Bedding Essentials',
      primaryKeyword: 'french flax linen bedding',
      secondaryKeywords: ['breathable sheets', 'washed linen longevity'],
      category: 'Home & Textiles',
      niche: 'Slow Living',
      framework: 'roundup'
    });

    const formattedBlock = formatBriefForArticlePrompt(brief);

    // Must include title, intent, core questions, and 4 evidence tiers
    assert.ok(formattedBlock.includes('APPROVED ARTICLE RESEARCH BRIEF'));
    assert.ok(formattedBlock.includes('Linen Bedding Essentials'));
    assert.ok(formattedBlock.includes('french flax linen bedding'));
    assert.ok(formattedBlock.includes('READER INTENT & GOAL:'));
    assert.ok(formattedBlock.includes('CORE QUESTIONS TO ANSWER EARLY & DIRECTLY:'));
    assert.ok(formattedBlock.includes('EVIDENCE CLASSIFICATION:'));
    assert.ok(formattedBlock.includes('Verified Facts:'));
    assert.ok(formattedBlock.includes('Reasoned Implications:'));
    assert.ok(formattedBlock.includes('Needs Verification / Limitations:'));
    assert.ok(formattedBlock.includes('Explicit Unknowns (DO NOT FABRICATE):'));

    // Must mandate anti-slop directives
    assert.ok(formattedBlock.includes('MANDATORY ANTI-AI-SLOP DIRECTIVES'));
    assert.ok(formattedBlock.includes('Answer the reader\'s primary question EARLY'));
    assert.ok(formattedBlock.includes('NEVER use generic fluff'));
    assert.ok(formattedBlock.includes("In today's fast-paced world"));
    assert.ok(formattedBlock.includes('NEVER invent firsthand testing claims'));
  });

});
