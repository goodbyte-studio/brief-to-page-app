import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMParser} from 'linkedom';
import express from 'express';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import {composeSuppliedArticle, EMPTY_PUBLISHING_INPUT} from '../src/utils/publishingInput';
import {generateArticleHtml} from '../src/utils/generators';
import {importHtmlToArticle} from '../src/utils/htmlImporter';

test('native roundtrip preserves selected sources even if unsafe link creates a positional gap',()=>{
 (globalThis as any).DOMParser=DOMParser;
 const article=composeSuppliedArticle({...EMPTY_PUBLISHING_INPUT,article:'# Workshop evidence\n\nFirst substantive introductory sentence goes here.\n\n## Tools\nChoose the suitable tool.'},'fixture','2026-12-29');
 article.sources=[{title:'First',uri:'https://first.example/a'},{title:'Unsafe',uri:'javascript:alert(1)'},{title:'Third',uri:'https://third.example/c'}];
 article.sections[0].sourceIds=[3,2];article.sections[1].sourceIds=[1];
 const html=generateArticleHtml(article);
 assert.match(html,/data-source-ids="3"/);
 assert.doesNotMatch(html,/javascript:alert/);
 const restored=importHtmlToArticle(html).article;
 assert.deepEqual(restored.sources?.map(s=>s.uri),['https://first.example/a','https://third.example/c']);
 assert.deepEqual(restored.sections.map(s=>s.sourceIds),[[2],[1]]);
 assert.match(generateArticleHtml(restored),/data-source-ids="2"/);
});

test('actual editor selects, remaps, moves, saves and exports individual citations',{skip:!process.env.BROWSER_EXECUTABLE},async()=>{
 const app=express();app.use('/api',(_req,res)=>res.status(503).json({error:'Fixture offline'}));app.use(express.static('dist'));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');const address=server.address();if(!address||typeof address==='string')throw Error('No port');
 const base='http://127.0.0.1:'+address.port;const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});page.setDefaultTimeout(12000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>new URL(route.request().url()).origin!==base?route.abort():route.continue());
 await page.goto(base);await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();const studio=page.getByRole('region',{name:'Publishing Studio'});
 await studio.getByLabel('Finished article',{exact:true}).fill('# Workshop evidence\n\nIntroductory sentence is complete and clear.\n\n## First task\nFollow the instructions carefully.\n\n## Second task\nCheck the results thoroughly.');
 await studio.getByLabel('Research notes',{exact:true}).fill('PRIVATE RESEARCH MARKER');
 await studio.getByLabel('References',{exact:true}).fill('First | https://first.example/a\nSecond | https://second.example/b\nThird | https://third.example/c');
 await studio.getByRole('button',{name:'Create page draft'}).click();
 await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
 const first=page.locator('[id^="sec_block_"]').nth(1);await first.locator('summary').filter({hasText:'Section sources'}).click();
 await first.getByRole('checkbox',{name:/First/}).check();await first.getByRole('checkbox',{name:/Third/}).check();
 await first.getByRole('checkbox',{name:/First/}).uncheck();
 assert.equal(await first.getByRole('checkbox',{name:/Third/}).isChecked(),true);
 await page.getByText('Private research notes & references',{exact:true}).click();
 await page.getByLabel('Edit article references').fill('Third renamed | https://third.example/c\nFirst | https://first.example/a');
 await page.getByRole('button',{name:'Save reference list'}).click();
 assert.equal(await first.getByRole('checkbox',{name:/Third renamed/}).isChecked(),true);
 assert.equal(await first.getByRole('checkbox',{name:/First/}).isChecked(),false);
 await first.getByRole('button',{name:'Move block 2 down'}).click();
 const moved=page.locator('[id^="sec_block_"]').nth(2);
 await moved.locator('summary').filter({hasText:'Section sources'}).click();
 assert.equal(await moved.getByRole('checkbox',{name:/Third renamed/}).isChecked(),true);
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.ok(await moved.getByRole('checkbox',{name:/Third renamed/}).isVisible());}
 const event=page.waitForEvent('download');await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Download HTML',exact:true}).click();
 const file=await event;const path=await file.path();assert.ok(path);const html=await readFile(path!,'utf8');
 assert.equal((html.match(/data-source-ids="1"/g)||[]).length,1);assert.match(html,/href="#source-1"/);assert.doesNotMatch(html,/PRIVATE RESEARCH MARKER|second\.example/);
 assert.deepEqual(errors,[]);
 await page.reload();await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Editor',exact:true}).click();
 const restored=page.locator('[id^="sec_block_"]').nth(2);await restored.locator('summary').filter({hasText:'Section sources'}).click();
 assert.ok(await restored.getByRole('checkbox',{name:/Third renamed/}).isChecked());
 }finally{await browser.close();server.close();}
});
import {affectedLiteralCitationNumbers} from '../src/utils/literalCitations';
test('possible author-written numeric citations are flagged only if an existing numbered URI changes',()=>{
 const article=composeSuppliedArticle({...EMPTY_PUBLISHING_INPUT,article:'# Workshop evidence\n\nIntro cites [2] and [1]. A repeated [2] and a linked label [3](https://third.example/c). [99] is not an existing source.\n\n## Tools\nChoose the tool [2].',references:'First | https://first.example/a\nSecond | https://second.example/b\nThird | https://third.example/c'},'fixture','2026-12-29');
 const old=article.sources!;
 assert.deepEqual(affectedLiteralCitationNumbers(article,[old[1],old[0],old[2]]),[1,2]);
 assert.deepEqual(affectedLiteralCitationNumbers(article,[old[0]]),[2]);
 assert.deepEqual(affectedLiteralCitationNumbers(article,[{...old[0],title:'Renamed'},old[1],{title:'New third',uri:'https://new.example/c'}]),[]);
 assert.deepEqual(affectedLiteralCitationNumbers(article,[...old,{title:'Fourth',uri:'https://fourth.example/d'}]),[]);
 assert.match(article.sections[0].body!,/\[2\] and \[1\]/);
});
test('possible grouped numeric citations warn for changed positions without rewriting prose',()=>{
 const references=Array.from({length:12},(_,i)=>`Source ${i+1} | https://source.example/${i+1}`).join('\n');
 const article=composeSuppliedArticle({...EMPTY_PUBLISHING_INPUT,article:'# Evidence\n\nA claim [6, 7], another [ 12, 6,6 ].\n\n## Details\nA linked label [1, 2](https://example.com). [3, 4][label] [3,4][5,8] [[5, 8]] [9, 13] [10,] [11, zero].',references},'fixture','2026-12-29');
 const old=article.sources!,next=[...old];[next[5],next[6]]=[next[6],next[5]];
 assert.deepEqual(affectedLiteralCitationNumbers(article,next),[6,7]);
 assert.deepEqual(affectedLiteralCitationNumbers(article,old.slice(0,11)),[12]);
 assert.deepEqual(affectedLiteralCitationNumbers(article,old.map((ref,index)=>index===5?{...ref,title:'Renamed'}:ref)),[]);
 const malformed=old.map((ref,index)=>[0,1,2,3,4,7,8,9,10].includes(index)?{...ref,uri:`https://changed.example/${index+1}`}:ref);
 assert.deepEqual(affectedLiteralCitationNumbers(article,malformed),[]);
 assert.match(article.sections[0].body!,/\[6, 7\]/);
});
test('actual editor warns before reference order changes with authored inline numbers and clears stale confirmation',{skip:!process.env.BROWSER_EXECUTABLE},async()=>{
 const app=express();app.use('/api',(_req,res)=>res.status(503).json({error:'Fixture offline'}));app.use(express.static('dist'));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');const address=server.address();if(!address||typeof address==='string')throw Error('No port');
 const base='http://127.0.0.1:'+address.port;const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:900},acceptDownloads:true});page.setDefaultTimeout(12000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>new URL(route.request().url()).origin!==base?route.abort():route.continue());
  await page.goto(base);await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();const studio=page.getByRole('region',{name:'Publishing Studio'});
  await studio.getByLabel('Finished article',{exact:true}).fill('# Workshop reference order\n\nFirst note cites [2].\n\n## Instructions\nThis sentence contains [1].');
  await studio.getByLabel('References',{exact:true}).fill('First | https://first.example/a\nSecond | https://second.example/b');
  await studio.getByRole('button',{name:'Create page draft'}).click();await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
  const section=page.locator('[id^="sec_block_"]').nth(1);await section.locator('summary').filter({hasText:'Section sources'}).click();await section.getByRole('checkbox',{name:/First/}).check();
  await page.getByText('Private research notes & references',{exact:true}).click();
  const input=page.getByLabel('Edit article references'),save=page.getByRole('button',{name:'Save reference list',exact:true}),approve=page.getByRole('button',{name:'Save anyway after reviewing inline markers'});
  const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('found_forward_saved_drafts_v1')||'[]')[0].article);
  const initial=await current();
  await input.fill('Second | https://second.example/b\nFirst | https://first.example/a');await save.click();await page.getByText(/Possible inline citation numbers \[1\], \[2\]/).waitFor();
  assert.deepEqual((await current()).sources,initial.sources);assert.deepEqual((await current()).sections,initial.sections);
  assert.ok(await approve.isVisible());await page.getByRole('button',{name:'Cancel review'}).click();assert.equal(await approve.count(),0);
  await save.click();await approve.waitFor();await input.fill('First renamed | https://first.example/a\nSecond | https://second.example/b\nThird | https://third.example/c');assert.equal(await approve.count(),0);
  await save.click();assert.equal(await approve.count(),0);assert.equal((await current()).sources[0].title,'First renamed');
  await input.fill('Second | https://second.example/b\nFirst renamed | https://first.example/a\nThird | https://third.example/c');await save.click();await approve.waitFor();
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.ok(await approve.isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
  await approve.click();assert.equal(await approve.count(),0);const edited=await current();
  assert.equal(edited.sources[0].uri,'https://second.example/b');
  assert.equal(edited.sections[0].body,initial.sections[0].body);assert.equal(edited.sections[1].body,initial.sections[1].body);
  assert.deepEqual(edited.sections[1].sourceIds,[2]);assert.deepEqual(errors,[]);
  await page.reload();await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Editor',exact:true}).click();
  const restored=await current();assert.deepEqual(restored.sources,edited.sources);assert.deepEqual(restored.sections,edited.sections);
 }finally{await browser.close();server.close();}
});

test('actual editor warns for grouped-only citations and preserves authored prose',{skip:!process.env.BROWSER_EXECUTABLE},async()=>{
 const app=express();app.use('/api',(_req,res)=>res.status(503).json({error:'Fixture offline'}));app.use(express.static('dist'));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');const address=server.address();if(!address||typeof address==='string')throw Error('No port');
 const base='http://127.0.0.1:'+address.port;const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:900},acceptDownloads:true});page.setDefaultTimeout(12000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',route=>new URL(route.request().url()).origin!==base?route.abort():route.continue());
  await page.goto(base);await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();const studio=page.getByRole('region',{name:'Publishing Studio'});
  await studio.getByLabel('Finished article',{exact:true}).fill('# Workshop reference order\n\nFirst note cites [2, 1].\n\n## Instructions\nThis sentence contains [ 1, 2, 1 ].');
  await studio.getByLabel('References',{exact:true}).fill('First | https://first.example/a\nSecond | https://second.example/b');
  await studio.getByRole('button',{name:'Create page draft'}).click();await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
  const section=page.locator('[id^="sec_block_"]').nth(1);await section.locator('summary').filter({hasText:'Section sources'}).click();await section.getByRole('checkbox',{name:/First/}).check();
  await page.getByText('Private research notes & references',{exact:true}).click();
  const input=page.getByLabel('Edit article references'),save=page.getByRole('button',{name:'Save reference list',exact:true}),approve=page.getByRole('button',{name:'Save anyway after reviewing inline markers'});
  const current=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('found_forward_saved_drafts_v1')||'[]')[0].article);
  const initial=await current();
  await input.fill('Second | https://second.example/b\nFirst | https://first.example/a');await save.click();await page.getByText(/Possible inline citation numbers \[1\], \[2\]/).waitFor();
  assert.deepEqual((await current()).sources,initial.sources);assert.deepEqual((await current()).sections,initial.sections);
  assert.ok(await approve.isVisible());await page.getByRole('button',{name:'Cancel review'}).click();assert.equal(await approve.count(),0);
  await save.click();await approve.waitFor();await input.fill('First renamed | https://first.example/a\nSecond | https://second.example/b\nThird | https://third.example/c');assert.equal(await approve.count(),0);
  await save.click();assert.equal(await approve.count(),0);assert.equal((await current()).sources[0].title,'First renamed');
  await input.fill('Second | https://second.example/b\nFirst renamed | https://first.example/a\nThird | https://third.example/c');await save.click();await approve.waitFor();
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.ok(await approve.isVisible());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
  await approve.click();assert.equal(await approve.count(),0);const edited=await current();
  assert.equal(edited.sources[0].uri,'https://second.example/b');
  assert.equal(edited.sections[0].body,initial.sections[0].body);assert.equal(edited.sections[1].body,initial.sections[1].body);
  assert.deepEqual(edited.sections[1].sourceIds,[2]);assert.deepEqual(errors,[]);
  await page.reload();await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Editor',exact:true}).click();
  const restored=await current();assert.deepEqual(restored.sources,edited.sources);assert.deepEqual(restored.sections,edited.sections);
 }finally{await browser.close();server.close();}
});
