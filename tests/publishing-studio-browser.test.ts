import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright-core';
test('actual input-first workspace creates a complete editable local draft and downloads the page without AI',{skip:!process.env.BROWSER_EXECUTABLE},async()=>{
 const app=express();app.use('/api',(_req,res)=>res.status(503).json({error:'Fixture offline'}));app.use(express.static('dist'));
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');const address=server.address();if(!address||typeof address==='string')throw Error('No fixture port');
 const base='http://127.0.0.1:'+address.port;
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});page.setDefaultTimeout(12000);const calls:string[]=[];const errors:string[]=[];
 await page.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==base)return route.abort();if(/^\/api\/(?:ai|auto-blog|media)\//.test(url.pathname)&&route.request().method()!=='GET'){calls.push(url.pathname);return route.abort();}return route.continue();});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();
 const studio=page.getByRole('region',{name:'Publishing Studio'});
 await studio.waitFor();
 await studio.getByLabel('Finished article',{exact:true}).fill('# A practical workshop guide\n\nThis article contains a clear and complete practical opening sentence.\n\n## First task\nUse the provided instructions — work slowly.\n\n## Second task\nFollow the source and check the result.');
 await studio.getByLabel('Research notes',{exact:true}).fill('LOCAL PRIVATE RESEARCH NOTE');
 await studio.getByLabel('References',{exact:true}).fill('A publisher | https://publisher.example.org/source');
 const fixturePng=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=64;canvas.height=48;const ctx=canvas.getContext('2d')!;ctx.fillStyle='#426f54';ctx.fillRect(0,0,64,48);return canvas.toDataURL('image/png').split(',')[1];});
 await studio.getByLabel('Upload local image').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:Buffer.from(fixturePng,'base64')});
 await studio.getByLabel('Alt text *').fill('Synthetic image test');
 await studio.getByLabel('Creator / credit *').fill('Fixture author');
 await studio.getByLabel('License or permission *').fill('Created for this test');
 await studio.getByRole('button',{name:'Create page draft'}).click();
 await studio.getByRole('alert').getByText(/Review the permission/).waitFor();
 await studio.getByLabel('I reviewed the rights and can use this image.').check();
 for(const width of [1440,390,320]){
   await page.setViewportSize({width,height:900});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   if(process.env.BRIEF_CAPTURE_DIR){await mkdir(process.env.BRIEF_CAPTURE_DIR,{recursive:true});await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/publishing-input-'+width+'.png',fullPage:true});}
 }
 await page.setViewportSize({width:1440,height:900});
 await studio.getByRole('button',{name:'Create page draft'}).click();
 await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
 await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Export kit',exact:true}).click();
 await page.getByText('Manual editorial checks (not automated blockers)',{exact:true}).waitFor();
 const publicationReview=page.locator('details').filter({hasText:'Publication review'}).first();
 assert.doesNotMatch(await publicationReview.innerText(),/The response is incomplete|Provide a direct answer in a short takeaways section|Include reader questions with useful answers/);
 await page.getByRole('button',{name:'Close publish dialog'}).click();
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('found_forward_saved_drafts_v1')||'[]').find((entry:any)=>entry.article?.publicationOrigin==='supplied')?.article);
 assert.equal(stored.title,'A practical workshop guide');assert.equal(stored.publicationNotes,'LOCAL PRIVATE RESEARCH NOTE');
 assert.equal(stored.featuredImageCredit.author,'Fixture author');assert.match(stored.featuredImageUrl,/^data:image\/webp/);
 assert.match(stored.description,/opening sentence/);
 assert.match(stored.sections[1].body,/—/);
 const event=page.waitForEvent('download');
 await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Download HTML',exact:true}).click();
 const file=await event;const path=await file.path();assert.ok(path);
 const html=await readFile(path!,'utf8');
 assert.match(html,/A practical workshop guide/);assert.match(html,/publisher\.example\.org\/source/);assert.match(html,/Synthetic image test/);
 assert.ok(!html.includes('LOCAL PRIVATE RESEARCH NOTE'));assert.ok(!html.includes('SECTION_CLICKED_IN_PREVIEW'));
 assert.deepEqual(calls,[]);assert.deepEqual(errors,[]);
 if(process.env.BRIEF_CAPTURE_DIR)await page.screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/publishing-editor-desktop.png',fullPage:true});

 // Real Themes Studio import, activation and user-facing export path.
 await page.getByTitle(/^Site theme:/).click();
 await page.getByRole('button',{name:'Import .theme.json'}).waitFor();
 const profile={id:'found-forward-live',name:'Fixture v5 journal',layoutVariant:'found-forward-v5',description:'Synthetic site profile',htmlTemplate:'',customCss:'',siteName:'Fixture journal',siteBaseUrl:'https://journal.example',siteArticleDirectory:'stories',siteAdSlotsDefault:false,siteAuthor:'Fixture byline'};
 await page.locator('input[accept=".json"]').setInputFiles({name:'fixture.theme.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(profile))});
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('ff_saved_article_themes_v1')||'[]').some((x:any)=>x.name==='Fixture v5 journal'&&x.layoutVariant==='found-forward-v5'&&x.siteArticleDirectory==='stories'&&x.siteBaseUrl==='https://journal.example'));
 await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Editor',exact:true}).click();
 await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
 const themedEvent=page.waitForEvent('download');
 await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Download HTML',exact:true}).click();
 const themedFile=await themedEvent;const themedPath=await themedFile.path();assert.ok(themedPath);
 const themed=await readFile(themedPath!,'utf8');
 assert.match(themed,/https:\/\/journal\.example\/stories\/a-practical-workshop-guide\.html/);
 assert.match(themed,/Fixture journal/);assert.match(themed,/Fixture byline/);
 assert.match(themed,/--accent:#984b40/);assert.match(themed,/aria-label="Footer"/);
 assert.doesNotMatch(themed,/fonts\.(googleapis|gstatic)\.com/);
 assert.deepEqual(calls,[]);assert.deepEqual(errors,[]);
 await page.getByRole('button',{name:'SEO review',exact:true}).click();
 await page.getByRole('button',{name:'Schema JSON-LD',exact:true}).click();
 await page.getByText(/Active types:.*BreadcrumbList/).waitFor();
 await page.reload();await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Editor',exact:true}).click();
 await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
 assert.equal(await page.getByLabel('Article title',{exact:true}).inputValue(),'A practical workshop guide');
 }finally{await browser.close();server.close();}
});
