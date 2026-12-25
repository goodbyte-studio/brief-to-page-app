import test from 'node:test';
import assert from 'node:assert/strict';
import {composeSuppliedArticle,parsePublishingReferences,parseSuppliedArticle,EMPTY_PUBLISHING_INPUT} from '../src/utils/publishingInput';
import {generateArticleHtml} from '../src/utils/generators';
import {preparePublishingReview} from '../src/utils/publishingReview';
import {formatRichText} from '../src/utils/markdown';
import {createDraftBackup,parseDraftBackup} from '../src/utils/draftsStorage';

const now='2026-12-25T00:00:00Z';
const fixture={...EMPTY_PUBLISHING_INPUT,article:'# The workshop guide\n\nThis is the opening sentence, already researched and written by the author.\n\n## Steps\n1. Prepare tools.\n2. Review instructions.\n\n### Details\n> A quote — must stay.\n\n```js\n## Not a heading\nconst x = "a—b";\n```\nUse [the source](https://publisher.testsite.org/page).',researchNotes:'PRIVATE-NOTES-NEVER-EXPORT',references:'Publisher | https://publisher.testsite.org/page',siteBase:'https://editor.testsite.org',adMode:'on' as const};
test('compose keeps authored text and exact reference without inventing facts',()=>{
 const article=composeSuppliedArticle(fixture,'fixture-id',now);
 assert.equal(article.title,'The workshop guide');
 assert.equal(article.sections.length,2);
 assert.match(article.sections[1].body!,/## Not a heading/);
 assert.match(article.sections[1].body!,/A quote — must stay/);
 assert.equal(article.sources![0].uri,'https://publisher.testsite.org/page');
 assert.equal(article.publicationNotes,'PRIVATE-NOTES-NEVER-EXPORT');
 const prepared=preparePublishingReview(article);
 assert.match(prepared.article.description,/opening sentence/);
 const html=generateArticleHtml(prepared.article);
 assert.ok(!html.includes('PRIVATE-NOTES-NEVER-EXPORT'));
 assert.match(html,/https:\/\/publisher\.testsite\.org\/page/);
 assert.match(html,/<pre><code>[\s\S]*Not a heading/);
 assert.match(html,/<ol>[\s\S]*Prepare tools/);
 assert.match(html,/<h3>Details<\/h3>/);
 assert.ok(!html.includes('undefined'));
});
test('no title or empty text fails clearly, source credentials and invalid URL refused',()=>{
 assert.throws(()=>parseSuppliedArticle('Only body',''),/title/);
 assert.throws(()=>parseSuppliedArticle('# Title',''),/article text/);
 assert.throws(()=>parsePublishingReferences('https://user:secret@publisher.org'),/Reference/);
 assert.throws(()=>parsePublishingReferences('javascript:alert(1)'),/Reference/);
 assert.equal(parsePublishingReferences('https://publisher.org/page\nDuplicate | https://publisher.org/page').length,1);
});
test('only rights-confirmed local uploaded images are included',()=>{
 const image={id:'img',dataUrl:'data:image/png;base64,AAAA',alt:'Example chart',caption:'Chart',creator:'Author',permission:'My own image',sourceUrl:'',licenseUrl:'',reviewed:false,position:'hero' as const};
 assert.throws(()=>composeSuppliedArticle({...fixture,images:[image]},'id',now),/permission/);
 const article=composeSuppliedArticle({...fixture,images:[{...image,reviewed:true}]},'id',now);
 assert.equal(article.featuredImageCredit!.author,'Author');
 assert.match(generateArticleHtml(article),/alt="Example chart"/);
 assert.throws(()=>composeSuppliedArticle({...fixture,images:[{...image,reviewed:true,dataUrl:'https://remote.example/photo.jpg'}]},'id',now),/locally supplied/);
});
test('Markdown rejects raw HTML injection and preserves code literals',()=>{
 const html=formatRichText('<script>alert(1)</script>\n[unsafe](javascript:alert(1))\n`<svg>*x*</svg>`\n1. One\n2. Two');
 assert.ok(!html.includes('<script>'));assert.ok(!html.includes('href="javascript'));
 assert.ok(html.includes('<code>&lt;svg&gt;*x*&lt;/svg&gt;</code>'));
 assert.ok(html.includes('<ol>'));
});
test('private publication notes roundtrip through saved backup, not exported page',()=>{
 const article=composeSuppliedArticle(fixture,'id',now);
 const backup=createDraftBackup([],article);
 assert.equal(parseDraftBackup(backup)[0].article.publicationNotes,fixture.researchNotes);
 assert.equal(parseDraftBackup(backup)[0].article.publicationOrigin,'supplied');
});
