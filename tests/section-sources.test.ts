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
 await page.goto(base);const studio=page.getByRole('region',{name:'Publishing Studio'});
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
 await page.reload();await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Editor',exact:true}).click();
 const restored=page.locator('[id^="sec_block_"]').nth(2);await restored.locator('summary').filter({hasText:'Section sources'}).click();
 assert.ok(await restored.getByRole('checkbox',{name:/Third renamed/}).isChecked());
 }finally{await browser.close();server.close();}
});