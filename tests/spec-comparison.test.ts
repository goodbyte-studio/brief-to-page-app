import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { 
  parseNumericPrice, 
  computeDefensibleAwards, 
  generateSideBySideComparisonRows,
  ProductForComparison 
} from '../src/utils/productAnalysis.js';
import { generateArticleHtml } from '../src/utils/generators.js';
import { ArticleData } from '../src/types.js';

describe('Editorial — Side-by-Side Spec & Award Matrix Suite', () => {

  describe('1. parseNumericPrice Helper', () => {
    it('parses standard dollar strings properly', () => {
      assert.equal(parseNumericPrice('$39.99'), 39.99);
      assert.equal(parseNumericPrice('$149.00'), 149.0);
      assert.equal(parseNumericPrice('25.50'), 25.50);
      assert.equal(parseNumericPrice('$1,299.00'), 1299.0);
    });

    it('returns null for non-numeric or unverified prices', () => {
      assert.equal(parseNumericPrice('Check retailer'), null);
      assert.equal(parseNumericPrice('Price unverified'), null);
      assert.equal(parseNumericPrice(''), null);
      assert.equal(parseNumericPrice(undefined), null);
    });
  });

  describe('2. computeDefensibleAwards Grounded Accolades', () => {
    it('assigns "Best Value" strictly to the lowest verified numeric price item', () => {
      const items: ProductForComparison[] = [
        { id: '1', name: 'Premium Brewer', price: '$85.00', materials: 'Ceramic' },
        { id: '2', name: 'Budget Brewer', price: '$24.99', materials: 'Plastic' },
        { id: '3', name: 'Standard Brewer', price: '$49.00', materials: 'Glass' }
      ];

      const awards = computeDefensibleAwards(items);
      const budgetAward = awards.get('2');
      assert.ok(budgetAward, 'Should assign award to budget brewer');
      assert.equal(budgetAward.awardName, 'Best Value');
      assert.ok(budgetAward.rationale.includes('$24.99'), 'Rationale should cite the verified price');
      assert.equal(budgetAward.confidence, 'high');
    });

    it('assigns "Editor\'s Choice" to products with documented natural/artisan materials', () => {
      const items: ProductForComparison[] = [
        { id: '1', name: 'Desk Mat A', price: '$40.00', materials: 'Synthetic PU' },
        { id: '2', name: 'Desk Mat B', price: '$65.00', materials: 'Solid walnut and full-grain leather' },
        { id: '3', name: 'Desk Mat C', price: '$45.00', materials: 'Nylon' }
      ];

      const awards = computeDefensibleAwards(items);
      const matBAward = awards.get('2');
      assert.ok(matBAward);
      assert.equal(matBAward.awardName, "Editor's Choice");
      assert.ok(matBAward.rationale.toLowerCase().includes('walnut') || matBAward.rationale.toLowerCase().includes('leather'));
    });

    it('assigns "Best Portability" to candidates with lightweight or compact specs', () => {
      const items: ProductForComparison[] = [
        { id: '1', name: 'Studio Headphone', price: '$79.00', weight: '390g' },
        { id: '2', name: 'Travel Earphone', price: '$149.00', weight: '48g', bestFor: 'Compact travel' },
        { id: '3', name: 'Reference Can', price: '$249.00', weight: '450g' }
      ];

      const awards = computeDefensibleAwards(items);
      const travelAward = awards.get('2');
      assert.ok(travelAward);
      assert.equal(travelAward.awardName, 'Best Portability');
      assert.ok(travelAward.rationale.includes('compact') || travelAward.rationale.includes('mobility'));
    });

    it('assigns "Best Overall" with balanced specifications when competing peer products exist', () => {
      const items: ProductForComparison[] = [
        { id: '1', name: 'Balanced Choice', price: '$99.00', rating: 4.8, pros: ['Long battery', 'Ergonomic shape', 'Solid materials'] },
        { id: '2', name: 'Budget Alternative', price: '$35.00', rating: 4.1, pros: ['Low price'] },
        { id: '3', name: 'Luxury Alternative', price: '$299.00', rating: 4.5, pros: ['Premium finish'] }
      ];

      const awards = computeDefensibleAwards(items);
      const overallAward = awards.get('1');
      assert.ok(overallAward);
      assert.equal(overallAward.awardName, 'Best Overall');
    });

    it('safely handles a single product without falsely awarding "Best Overall"', () => {
      const single: ProductForComparison[] = [
        { id: '1', name: 'Solo Product', price: '$45.00', materials: 'Solid brass' }
      ];

      const awards = computeDefensibleAwards(single);
      const singleAward = awards.get('1');
      assert.ok(singleAward);
      // Without competing products, "Best Overall" must never be assigned
      assert.notEqual(singleAward.awardName, 'Best Overall');
      assert.equal(singleAward.awardName, "Curator's Choice");
    });
  });

  describe('3. generateSideBySideComparisonRows Normalization', () => {
    it('produces enriched comparison rows with evidence rationales', () => {
      const items: ProductForComparison[] = [
        { id: 'p1', name: 'Hasami Porcelain Mug', price: '$32.00', materials: 'Stoneware porcelain', bestFor: 'Quiet mornings', url: 'https://hasami.com' },
        { id: 'p2', name: 'Diner Ceramic Mug', price: '$12.00', bestFor: 'Everyday diner coffee', url: 'https://diner.com' },
        { id: 'p3', name: 'Titanium Camp Cup', price: '$45.00', weight: '65g', bestFor: 'Backpacking', url: 'https://snowpeak.com' }
      ];

      const rows = generateSideBySideComparisonRows(items);
      assert.equal(rows.length, 3);

      const dinerRow = rows.find(r => r.item === 'Diner Ceramic Mug');
      assert.ok(dinerRow);
      assert.equal(dinerRow.award, 'Best Value');
      assert.ok(dinerRow.awardRationale?.includes('$12.00'));

      const hasamiRow = rows.find(r => r.item === 'Hasami Porcelain Mug');
      assert.ok(hasamiRow);
      assert.equal(hasamiRow.award, "Editor's Choice");

      const tiRow = rows.find(r => r.item === 'Titanium Camp Cup');
      assert.ok(tiRow);
      assert.equal(tiRow.award, 'Best Portability');
    });

    it('preserves and extracts key strength and limitation from product pros and cons', () => {
      const items: ProductForComparison[] = [
        {
          id: 'p1',
          name: 'Precision Scale',
          price: '$65.00',
          pros: ['0.1g rapid response rate', 'Rechargeable USB-C lithium cell'],
          cons: ['No dedicated physical countdown timer button']
        }
      ];

      const rows = generateSideBySideComparisonRows(items);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].strength, '0.1g rapid response rate');
      assert.equal(rows[0].weakness, 'No dedicated physical countdown timer button');
    });
  });

  describe('4. Standalone HTML Export Spec Rendering', () => {
    it('embeds data-section-id and comparison table specs in exported HTML', () => {
      const testArticle: ArticleData = {
        id: 'test_art',
        title: 'Curated Pour-Over Showdown',
        slug: 'curated-pour-over-showdown',
        category: 'Coffee & Ritual',
        readTime: '4 min read',
        date: '2026-10-31',
        author: 'Editorial',
        description: 'Head to head review',
        heroLabel: 'The Edit',
        canonicalBase: 'https://example.com',
        affiliateDisclosure: true,
        standaloneCss: true,
        showTableOfContents: true,
        updatedAt: '2026-10-31',
        sections: [
          {
            id: 'sec_comp_1',
            type: 'comparison_table',
            heading: 'Direct Spec Comparison',
            comparisonRows: [
              {
                id: 'cr_1',
                item: 'Hario V60 (02)',
                bestFor: 'Clarity and fast flow',
                price: '$25.00',
                verdict: 'Gold standard for floral roasts',
                award: 'Best Value',
                awardRationale: 'Verified lowest price ($25.00)',
                specs: 'Ceramic · 380g'
              }
            ]
          }
        ]
      };

      const html = generateArticleHtml(testArticle);
      assert.ok(html.includes('data-section-id="sec_comp_1"'), 'Must contain data-section-id attribute');
      assert.ok(html.includes('Best Value'), 'Must render award badge');
      assert.ok(html.includes('Verified lowest price ($25.00)'), 'Must render evidence rationale');
      assert.ok(html.includes('Ceramic · 380g'), 'Must render verified specs snippet');
      assert.ok(!html.includes('SECTION_CLICKED_IN_PREVIEW'), 'Published HTML must not carry editor bridge');
      assert.ok(generateArticleHtml(testArticle, undefined, {draftPreview:true}).includes('SECTION_CLICKED_IN_PREVIEW'), 'Draft preview must include split sync script');
    });
  });

});
