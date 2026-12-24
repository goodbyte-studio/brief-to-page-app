import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DOMParser } from 'linkedom';

// Polyfill global DOMParser for Node test environment
if (typeof (globalThis as any).DOMParser === 'undefined') {
  (globalThis as any).DOMParser = DOMParser;
}

import { importHtmlToArticle } from '../src/utils/htmlImporter';
import { generateArticleHtml } from '../src/utils/generators';
import { STARTER_TEMPLATES } from '../src/constants/templates';
import { ArticleData } from '../src/types';

describe('Download-First HTML Importer & Round-trip Verification Suite', () => {

  test('1. Round-trip native Editorial generated HTML preserving all complex components', () => {
    const originalArticle = STARTER_TEMPLATES[0]; // Buying Guide template
    const htmlString = generateArticleHtml({
      ...originalArticle,
      standaloneCss: true,
    });

    assert.ok(/<!doctype html>/i.test(htmlString), 'Generated HTML must have valid DOCTYPE');
    assert.ok(htmlString.includes(originalArticle.title), 'Generated HTML contains article title');

    // Import back from HTML
    const { article: imported, warnings } = importHtmlToArticle(htmlString, 'tested-guide.html');

    // Title & Metadata
    assert.equal(imported.title, originalArticle.title);
    assert.equal(imported.category, originalArticle.category);
    assert.equal(imported.description, originalArticle.description);
    assert.equal(imported.author, originalArticle.author);
    assert.equal(imported.affiliateDisclosure, true);

    // Verify sections count and types
    assert.ok(imported.sections.length >= 3, 'Imported article must recover sections');

    const productPick = imported.sections.find(s => s.type === 'product_pick');
    assert.ok(productPick, 'Must preserve product_pick section');
    assert.ok(productPick?.productName, 'Must reconstruct product pick name');
    assert.ok(productPick?.productVerdict, 'Must reconstruct product verdict');
    assert.ok(productPick?.productPros && productPick.productPros.length > 0, 'Must reconstruct pros list');
    assert.ok(productPick?.productCons && productPick.productCons.length > 0, 'Must reconstruct cons list');

    const keyTakeaways = imported.sections.find(s => s.type === 'key_takeaways');
    assert.ok(keyTakeaways, 'Must preserve key_takeaways section');
    assert.ok(keyTakeaways?.takeaways && keyTakeaways.takeaways.length > 0, 'Must reconstruct takeaways bullet points');

    const comparisonTable = imported.sections.find(s => s.type === 'comparison_table');
    assert.ok(comparisonTable, 'Must preserve comparison_table section');
    assert.ok(comparisonTable?.comparisonRows && comparisonTable.comparisonRows.length > 0, 'Must reconstruct comparison table rows');
  });

  test('2. Round-trip roundups, FAQs, tutorials, and affiliate links', () => {
    const roundupArticle: ArticleData = {
      id: 'test_roundup_1',
      title: 'Top 5 Mechanical Keyboards for Coders 2026',
      slug: 'top-mechanical-keyboards-2026',
      category: 'Hardware',
      readTime: '6 min read',
      date: '2026-03-30',
      author: 'Editorial Gear Lab',
      description: 'Tested and ranked best mechanical keyboards for ergonomics and typing precision.',
      heroLabel: '',
      canonicalBase: 'https://example.com',
      affiliateDisclosure: true,
      standaloneCss: true,
      showTableOfContents: true,
      primaryKeyword: 'best mechanical keyboard 2026',
      searchIntent: 'commercial',
      updatedAt: '2026-03-30',
      sections: [
        {
          id: 'sec_faq_1',
          type: 'faq',
          heading: 'Frequently Asked Questions',
          faqItems: [
            {
              id: 'faq_1',
              question: 'Are mechanical switches better for coding?',
              answer: 'Yes, tactile mechanical switches reduce bottom-out force and typing fatigue.'
            },
            {
              id: 'faq_2',
              question: 'Is hot-swappable worth the extra cost?',
              answer: 'Hot-swap sockets allow replacing worn switches without soldering.'
            }
          ]
        },
        {
          id: 'sec_tutorial_1',
          type: 'how_to_steps',
          heading: 'How to Lubed Custom Switches',
          tutorialSteps: [
            {
              id: 'step_1',
              stepNumber: 1,
              title: 'Disassemble housing',
              instruction: 'Use an MX switch opener to pop the top clip.'
            },
            {
              id: 'step_2',
              stepNumber: 2,
              title: 'Apply Krytox 205g0',
              instruction: 'Brush lightly along the stem rails and sliders.'
            }
          ]
        },
        {
          id: 'sec_proscons_1',
          type: 'pros_cons',
          heading: 'Linear vs Tactile Comparison',
          prosList: ['Smooth actuation', 'Quieter in office spaces'],
          consList: ['No tactile bump confirmation', 'Accidental key triggers']
        }
      ]
    };

    const exportedHtml = generateArticleHtml(roundupArticle);
    const { article: imported } = importHtmlToArticle(exportedHtml, 'top-mechanical-keyboards-2026.html');

    assert.equal(imported.title, 'Top 5 Mechanical Keyboards for Coders 2026');
    assert.equal(imported.slug, 'top-mechanical-keyboards-2026');

    // FAQ items
    const faqSection = imported.sections.find(s => s.type === 'faq');
    assert.ok(faqSection, 'FAQ section preserved');
    assert.equal(faqSection?.faqItems?.length, 2);
    assert.equal(faqSection?.faqItems?.[0].question, 'Are mechanical switches better for coding?');

    // Tutorial steps
    const tutorialSection = imported.sections.find(s => s.type === 'how_to_steps');
    assert.ok(tutorialSection, 'Tutorial section preserved');
    assert.equal(tutorialSection?.tutorialSteps?.length, 2);
    assert.equal(tutorialSection?.tutorialSteps?.[0].title, 'Disassemble housing');

    // Pros & Cons
    const prosConsSection = imported.sections.find(s => s.type === 'pros_cons');
    assert.ok(prosConsSection, 'Pros & Cons section preserved');
    assert.equal(prosConsSection?.prosList?.length, 2);
    assert.equal(prosConsSection?.consList?.length, 2);
  });

  test('3. Generic external HTML article fallback parsing without data loss', () => {
    const externalHtml = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Minimalist Ergonomic Workspace Guide 2026</title>
        <meta name="description" content="Discover how to set up a clean, ergonomic desk setup for daily productivity.">
        <meta name="author" content="Jane Architect">
      </head>
      <body>
        <main>
          <h1>Minimalist Ergonomic Workspace Guide 2026</h1>
          <p>A clutter-free workspace boosts cognitive stamina and posture alignment.</p>
          
          <h2>1. Monitor Positioning</h2>
          <p>Align the top third of your screen at eye level to prevent cervical spine tilt.</p>
          <img src="https://images.unsplash.com/photo-desk" alt="Ergonomic desk setup" />

          <h2>2. Chair Adjustment</h2>
          <p>Ensure feet rest flat on the floor with 90-degree knee flexion.</p>

          <details>
            <summary>What is the optimal desk height?</summary>
            Between 28 and 30 inches for individuals between 5'8" and 6'0".
          </details>
        </main>
      </body>
      </html>
    `;

    const { article: imported, warnings } = importHtmlToArticle(externalHtml, 'workspace-guide.html');

    assert.equal(imported.title, 'Minimalist Ergonomic Workspace Guide 2026');
    assert.equal(imported.description, 'Discover how to set up a clean, ergonomic desk setup for daily productivity.');
    assert.equal(imported.author, 'Jane Architect');
    assert.ok(imported.sections.length >= 3, 'Generic headings, paragraphs, images, and details parsed into sections');

    // Heading sections
    const headings = imported.sections.map(s => s.heading).filter(Boolean);
    assert.ok(headings.includes('1. Monitor Positioning'), 'H2 extracted as heading');
    assert.ok(headings.includes('2. Chair Adjustment'), 'H2 extracted as heading');

    // FAQ / details extracted
    const faq = imported.sections.find(s => s.type === 'faq');
    assert.ok(faq, 'HTML <details> parsed into FAQ accordion');
    assert.equal(faq?.faqItems?.[0].question, 'What is the optimal desk height?');
  });

  test('4. In-memory session preservation: No localStorage or external database dependencies', () => {
    const testArticle: ArticleData = {
      ...STARTER_TEMPLATES[0],
      title: 'Edited In-Memory Article',
    };
    const html = generateArticleHtml(testArticle);
    const { article } = importHtmlToArticle(html, 'in-memory.html');

    assert.equal(article.title, 'Edited In-Memory Article');
    assert.ok(article.id.startsWith('imported_'), 'Rehydrated article receives valid session ID');
  });

});
