import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {composeSuppliedArticle, EMPTY_PUBLISHING_INPUT} from '../src/utils/publishingInput';
import {reviewDraft} from '../src/utils/articleQuality';
import {localPublicationReview} from '../src/utils/publicationExtras';
import {buildSeoReadiness} from '../src/utils/seoReviewUi';
import {formatRichText,parseAuthoredPipeTable} from '../src/utils/markdown';
import {generateArticleHtml} from '../src/utils/generators';
import {preparePublishingReview} from '../src/utils/publishingReview';

const make=(body:string)=>composeSuppliedArticle({...EMPTY_PUBLISHING_INPUT,title:'A brief update',article:body,references:'Source | https://publisher.org/info',description:'A concise and accurate account of what happened in this authored update.',siteBase:'https://journal.org'},'author-test','2026-12-25T00:00:00Z');

test('complete short supplied prose needs neither template length, FAQ nor takeaways',()=>{
 const article=make('A short, complete update with the relevant details.');
 article.targetWordCount=1000;article.frameworkType='roundup';
 const result=reviewDraft(article);
 assert.deepEqual(result.issues,[]);
 assert.ok(result.wordCount<350);
 const claims=localPublicationReview(article).checks.find(c=>c.label==='Claims and editorial review')!;
 assert.equal(claims.ok,true);
 assert.match(claims.detail,/Manual verification/);
 assert.equal(buildSeoReadiness(article).checks.find(c=>c.label==='Claims and editorial review')!.status,'manual');
 assert.equal(localPublicationReview(article).checks.find(c=>c.label==='Product links')!.ok,true);
 assert.equal(preparePublishingReview(article).checks.find(c=>c.label==='Claims and editorial review')!.ok,true);
 const legacy={...article,publicationOrigin:undefined};
 const old=reviewDraft(legacy).issues.join(' ');
 assert.match(old,/incomplete/);assert.match(old,/takeaways/);assert.match(old,/reader questions/);
});

test('author origin does not remove real placeholder, empty or claim review safeguards',()=>{
 const article=make('TODO: We tested every motor. It performed 25% better.');
 const result=reviewDraft(article);
 assert.ok(result.issues.some(x=>x.includes('unfinished placeholders')));
 assert.ok(result.notes.some(x=>x.includes('personal testing')));
 assert.ok(result.notes.some(x=>x.includes('each figure')));
 assert.equal(localPublicationReview(article).checks.find(c=>c.label==='Claims and editorial review')!.ok,false);
 article.sections=[{id:'empty',type:'heading_text',heading:'Title only',body:''}];
 assert.ok(reviewDraft(article).issues.some(x=>x.includes('substantive article content')));
});

test('genuine pipe table keeps exact arbitrary headers, data, empty cells, links and order',()=>{
 const raw='Before the table.\n\n| Location | Opening hours | Source |\n| :--- | :---: | ---: |\n| North \\| West | 09:00–17:00 | [Official](https://publisher.org/info) |\n| South |  | `a|b` |\n\nFollowing paragraph.';
 const parsed=parseAuthoredPipeTable(raw.split('\n'),2);
 assert.deepEqual(parsed?.headers,['Location','Opening hours','Source']);
 assert.deepEqual(parsed?.rows,[['North | West','09:00–17:00','[Official](https://publisher.org/info)'],['South','','`a|b`']]);
 const article=make(raw);
 const prepared=preparePublishingReview(article,{punctuation:'replace-em-dash'});
 assert.equal(prepared.article.sections[0].body,raw);
 const html=generateArticleHtml(article);
 const {document}=parseHTML(html);
 const table=document.querySelector('table.authored-table')!;
 assert.ok(table);
 assert.deepEqual(Array.from(table.querySelectorAll('th')).map(el=>el.textContent),['Location','Opening hours','Source']);
 assert.ok(Array.from(table.querySelectorAll('th')).every(el=>el.getAttribute('scope')==='col'));
 assert.deepEqual(Array.from(table.querySelectorAll('tbody tr')).map(row=>Array.from(row.querySelectorAll('td')).map(td=>td.textContent)),[['North | West','09:00–17:00','Official'],['South','','a|b']]);
 assert.equal(table.querySelector('a')?.getAttribute('href'),'https://publisher.org/info');
 assert.ok(html.indexOf('Before the table.')<html.indexOf('authored-table-wrap"'));
 assert.ok(html.indexOf('authored-table-wrap"')<html.indexOf('Following paragraph.'));
 assert.doesNotMatch(html,/"@type":\s*"Product"|priceCurrency/);
});

test('malformed or quoted/fenced tables remain readable literal content, no dropped row',()=>{
 for(const raw of [
  '| A | B |\n| --- | --- |\n| x | y | z |',
  '> | A | B |\n> | --- | --- |\n> | x | y |',
  '```\n| A | B |\n| --- | --- |\n| x | y |\n```',
  '    | A | B |\n    | --- | --- |\n    | x | y |',
 ]){
   const rendered=formatRichText(raw);
   assert.doesNotMatch(rendered,/<table/);
   assert.match(rendered,/x\s*\|\s*y/);
 }
});

test('authored table cell HTML, unsafe links and code stay safe',()=>{
 const raw='| Label | Data |\n| --- | --- |\n| <script>globalThis.evil=1</script> | [Bad](javascript:alert(1)) |\n| `<b>raw</b>` | **Bold** |';
 const html=formatRichText(raw);
 assert.doesNotMatch(html,/<script>|href="javascript/);
 assert.match(html,/&lt;script&gt;/);
 assert.match(html,/<code>&lt;b&gt;raw&lt;\/b&gt;<\/code>/);
 assert.match(html,/<strong>Bold<\/strong>/);
});

test('explicit author-supplied affiliate link is preserved and disclosure remains reviewable',()=>{
 const article=make('Compare [the seller](https://seller.org/product?tag=example-20).');
 assert.equal(localPublicationReview(article).updates.affiliateDisclosure,true);
 assert.equal(localPublicationReview(article).checks.find(c=>c.label==='Affiliate disclosure')!.ok,false);
 const prepared=preparePublishingReview(article);
 assert.equal(prepared.article.affiliateDisclosure,true);
 assert.equal(prepared.article.sections[0].body,article.sections[0].body);
});
