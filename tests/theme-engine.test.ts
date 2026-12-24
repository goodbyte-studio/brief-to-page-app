import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILTIN_THEMES,
  BUILTIN_FOUND_FORWARD_ID,
  buildThemeDesignerPrompt,
  sanitizeThemeHtml,
  sanitizeThemeCss,
  inspectThemeConnectors,
  convertRawHtmlToTheme,
} from '../src/utils/themeEngine';
import { generateArticleHtml } from '../src/utils/generators';
import { STARTER_TEMPLATES } from '../src/constants/templates';
import { ArticleTheme } from '../src/types';

describe('Article Theme Engine & HTML Connector Suite', () => {
  it('generates a complete Theme Designer Prompt containing essential connector tokens', () => {
    const prompt = buildThemeDesignerPrompt('Acme Journal', 'minimal magazine');
    assert.ok(prompt.includes('Acme Journal'));
    assert.ok(prompt.includes('{{TITLE}}'));
    assert.ok(prompt.includes('{{CONTENT}}'));
    assert.ok(prompt.includes('{{TOC}}'));
    assert.ok(prompt.includes('{{SITE_CSS}}'));
    assert.ok(prompt.includes('{{JSON_LD}}'));
  });

  it('sanitizes dangerous scripts, embeds, event handlers, and javascript URLs from theme HTML', () => {
    const dirty = `<!doctype html>
<html>
<head>
  <title>{{TITLE}}</title>
  <meta http-equiv="refresh" content="0;url=https://evil.example">
  <style>body { color: #202124; }</style>
  <script>alert('xss')</script>
</head>
<body onload="evil()">
  <a href="javascript:alert(1)" onclick="steal()">Bad Link</a>
  <iframe src="https://evil.example"></iframe>
  <main>{{CONTENT}}</main>
</body>
</html>`;
    const clean = sanitizeThemeHtml(dirty);
    assert.ok(!clean.includes('<script'));
    assert.ok(!clean.includes('<iframe'));
    assert.ok(!clean.includes('onload='));
    assert.ok(!clean.includes('onclick='));
    assert.ok(!clean.includes('javascript:'));
    assert.ok(!clean.includes('http-equiv="refresh"'));
    assert.ok(clean.includes('{{TITLE}}'));
    assert.ok(clean.includes('{{CONTENT}}'));
    assert.ok(clean.includes('<style>body { color: #202124; }</style>'));
  });

  it('sanitizes CSS style breakout attempts and legacy script expressions', () => {
    const dirtyCss = `body { color: red; } </style><script>alert(1)</script> .x { width: expression(alert(1)); background: url("javascript:alert(1)"); }`;
    const cleanCss = sanitizeThemeCss(dirtyCss);
    assert.ok(!cleanCss.toLowerCase().includes('</style'));
    assert.ok(!cleanCss.toLowerCase().includes('expression('));
    assert.ok(!cleanCss.toLowerCase().includes('javascript:'));
  });

  it('auto-converts a raw website HTML page into a connected article theme', () => {
    const rawSiteHtml = `<!doctype html>
<html lang="en">
<head>
  <title>My Sample Blog Post</title>
  <meta name="description" content="Sample description">
  <style>body { background: #ffffff; color: #111827; } a { color: #2563eb; }</style>
</head>
<body>
  <header><a href="/">My Brand</a></header>
  <main>
    <h1>Sample Static Headline</h1>
    <article>
      <p>Static placeholder paragraph that should become dynamic content.</p>
    </article>
  </main>
</body>
</html>`;

    const converted = convertRawHtmlToTheme(rawSiteHtml, 'My Brand Theme');
    const inspection = inspectThemeConnectors(converted.htmlTemplate);

    assert.ok(converted.htmlTemplate.includes('{{TITLE}}'));
    assert.ok(converted.htmlTemplate.includes('{{CONTENT}}'));
    assert.ok(converted.htmlTemplate.includes('{{SITE_CSS}}'));
    assert.ok(converted.htmlTemplate.includes('{{JSON_LD}}'));
    assert.equal(inspection.missingRequired.length, 0);
    assert.ok(converted.htmlTemplate.includes('#2563eb'));
    assert.equal(converted.swatches?.ink, '#2563eb');
  });

  it('renders custom themes dynamically while preserving Editorial native output for the default theme', () => {
    const sampleArticle = STARTER_TEMPLATES[0];
    const defaultTheme = BUILTIN_THEMES.find((t) => t.id === BUILTIN_FOUND_FORWARD_ID);
    assert.ok(defaultTheme, 'Default Editorial theme must exist');

    const defaultHtml = generateArticleHtml(sampleArticle, defaultTheme);
    const nativeHtml = generateArticleHtml(sampleArticle);
    assert.equal(defaultHtml, nativeHtml);
    assert.ok(defaultHtml.includes('blog.css') || defaultHtml.includes('article-content'));

    const customTheme: ArticleTheme = {
      id: 'custom-test-theme',
      name: 'Test Minimal Theme',
      description: 'Unit test theme',
      isBuiltIn: false,
      htmlTemplate: `<!doctype html><html><head><title>{{TITLE}}</title>{{SITE_CSS}}</head><body class="custom-test-body"><h1 class="custom-h1">{{TITLE}}</h1><div class="custom-body">{{CONTENT}}</div></body></html>`,
      customCss: `.custom-test-body { background: #ffffff; }`,
      swatches: { bg: '#ffffff', surface: '#f8fafc', ink: '#111111', accent: '#1a73e8' },
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };

    const customHtml = generateArticleHtml(sampleArticle, customTheme);
    assert.ok(customHtml.includes('custom-test-body'));
    assert.ok(customHtml.includes(sampleArticle.title.slice(0, 20)));
    assert.ok(customHtml.includes('.custom-test-body { background: #ffffff; }'));
  });
});
