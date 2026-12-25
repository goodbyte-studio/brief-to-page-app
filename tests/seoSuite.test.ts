import test from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_TEMPLATES } from '../src/constants/templates';
import {
  buildAndValidateArticleSchema,
  buildLlmsTxt,
  extractArticleMetrics,
} from '../src/utils/seoSuite';

test('extractArticleMetrics accurately counts words, headings, and keyword placement', () => {
  const article = {
    ...STARTER_TEMPLATES[0],
    title: 'Best Quiet Mechanical Keyboards for Focus',
    primaryKeyword: 'quiet mechanical keyboards',
    description:
      'Hands-on buying guide comparing the best quiet mechanical keyboards for writers, coders, and calm workspaces.',
  };

  const metrics = extractArticleMetrics(article);
  assert.equal(metrics.keywordInTitle, true);
  assert.equal(metrics.keywordInDescription, true);
  assert.ok(metrics.wordCount > 50, 'word count should exceed 50 words');
  assert.ok(metrics.headingsCount > 0, 'headings should be extracted');
});

test('buildAndValidateArticleSchema generates valid Schema.org @graph without fabricated ratings', () => {
  const article = STARTER_TEMPLATES[0];
  const report = buildAndValidateArticleSchema(article);

  assert.ok(report.detectedTypes.includes('BlogPosting'));
  assert.ok(!report.detectedTypes.includes('BreadcrumbList'), 'No fabricated invisible breadcrumb hierarchy');
  assert.ok(report.jsonLdScript.includes('<script type="application/ld+json">'));
  assert.ok(!report.jsonLdScript.includes('aggregateRating'), 'Honesty Gate: must not fabricate aggregateRating');
});

test('buildLlmsTxt emits markdown specification with canonical URL and headline', () => {
  const article = STARTER_TEMPLATES[0];
  const llms = buildLlmsTxt(article);

  assert.ok(llms.includes(`# ${article.heroLabel}`));
  assert.ok(llms.includes(article.title));
  assert.ok(llms.includes('Canonical URL:'));
});
