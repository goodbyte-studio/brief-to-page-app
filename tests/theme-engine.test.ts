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
  importThemeProfile,
} from '../src/utils/themeEngine';
import { applySiteProfile } from '../src/utils/siteProfile';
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

describe('Found & Forward v5 portable layout',()=>{
 it('keeps identity and site metadata when the built-in is exported and imported under a new ID',()=>{
  const original=BUILTIN_THEMES.find(t=>t.id==='found-forward-live')!;
  const source={...original,siteBaseUrl:'https://journal.example/site/',siteAuthor:'Writer',siteArticleDirectory:'stories/notes',siteAdSlotsDefault:false};
  const imported=importThemeProfile(JSON.parse(JSON.stringify(source)),'copy-theme','2026-12-29');
  assert.equal(imported.id,'copy-theme');
  assert.equal(imported.isBuiltIn,false);
  assert.equal(imported.layoutVariant,'found-forward-v5');
  assert.equal(imported.htmlTemplate,'');assert.equal(imported.siteBaseUrl,'https://journal.example/site');
  assert.equal(imported.siteArticleDirectory,'stories/notes');
  assert.equal(imported.siteAuthor,'Writer');assert.equal(imported.siteAdSlotsDefault,false);
  assert.deepEqual(imported.swatches,{bg:'#f8f6f0',surface:'#fffdfa',ink:'#242321',accent:'#984b40'});
  const article=applySiteProfile({...STARTER_TEMPLATES[0],featuredImageUrl:'',floatingAffiliateBar:false},imported);
  const html=generateArticleHtml(article,imported);
  assert.match(html,/--muted:#67625a/);assert.match(html,/--focus:#185abd/);assert.match(html,/--serif:"Baskerville"/);
  assert.doesNotMatch(html,/fonts\.(googleapis|gstatic)\.com/);
  for(const target of ['/#collection','/stories/notes/index.html','/#categories','/about.html','/affiliate-disclosure.html','/privacy.html'])assert.ok(html.includes('href="https://journal.example/site'+target+'"'));
  assert.match(html,/BreadcrumbList/);assert.match(html,/aria-label="Breadcrumb"/);
  assert.doesNotMatch(html,/foundnforward\.42web\.io/);
  const legacy=importThemeProfile({...source,layoutVariant:undefined,swatches:{bg:'#f8f4ec',surface:'#fffdf8',ink:'#242323',accent:'#aa4d3f'},fontSummary:'Old font'},'old-layout','2026-12-29');
  assert.equal(legacy.layoutVariant,'found-forward-v5');assert.deepEqual(legacy.swatches,imported.swatches);assert.match(legacy.fontSummary!,/Baskerville/);
 });
 it('rejects arbitrary profile origins and unknown renderer IDs, retains sanitizer for custom HTML',()=>{
  const input={name:'Custom',id:'unknown',layoutVariant:'evil',siteBaseUrl:'javascript:alert(1)',siteArticleDirectory:'../../secret',siteAdSlotsDefault:'true',siteAuthor:{unsafe:true},htmlTemplate:'<script>alert(1)</script><main>{{TITLE}}{{CONTENT}}</main>',customCss:'</style><script>x</script>',swatches:{ink:'url(javascript:alert(1))'}};
  const parsed=importThemeProfile(input,'safe','2026-12-29');
  assert.equal(parsed.layoutVariant,undefined);assert.equal(parsed.siteBaseUrl,undefined);
  assert.equal(parsed.siteArticleDirectory,'blog');assert.equal(parsed.siteAdSlotsDefault,undefined);assert.equal(parsed.siteAuthor,undefined);
  assert.equal(parsed.swatches.ink,'#202124');assert.doesNotMatch(parsed.htmlTemplate,/<script/);
  assert.doesNotMatch(parsed.customCss,/<\/style/);
  const custom=importThemeProfile({...input,layoutVariant:'found-forward-v5',siteBaseUrl:'https://example.org'},'custom','2026-12-29');
  const article=applySiteProfile(STARTER_TEMPLATES[0],custom);
  const html=generateArticleHtml(article,custom);
  assert.doesNotMatch(html,/class="journal-header"/);
  assert.doesNotMatch(html,/BreadcrumbList/);
 });
});
