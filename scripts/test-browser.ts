// Exercise the production build with a new temporary profile and no real AI calls.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import express from 'express';
import { app } from '../server';
import { STARTER_TEMPLATES } from '../src/constants/templates';

app.use(express.static('dist'));
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const addr = server.address();
if (!addr || typeof addr === 'string') throw Error('No local port');
const base = 'http://127.0.0.1:' + addr.port;
try {
  const browser = await chromium.launch({ ...(process.env.BROWSER_EXECUTABLE ? {executablePath:process.env.BROWSER_EXECUTABLE} : {channel:process.env.BROWSER_CHANNEL||'chrome'}), headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(8500);
    const failures:string[]=[];
    page.on('pageerror',e => failures.push(e.message));
    let research=0, writes=0, compactResearch=0, compactWrites=0, updateRequests=0, updateChecks=0;
    let finishPolish!: () => void;
    const polishing = new Promise<void>(resolve => { finishPolish=resolve; });
    let finishWriting!: () => void;
    const editing = new Promise<void>(resolve => { finishWriting = resolve; });
    await page.route('**/*', async route => {
      const url=new URL(route.request().url());
      if (url.origin!==base) { if(['https://upload.wikimedia.org/mock.jpg','https://media.example.org/images/motorcycle.jpg','https://media.example.org/images/motorcycle2.jpg'].includes(route.request().url()))return route.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')}); return route.abort(); }
      if(url.pathname==='/api/update/check'){updateChecks++;if(updateChecks===1)return route.fulfill({status:429,json:{code:'rate-limited',error:'GitHub’s update-request limit is active. Another check has not been sent.',retryAt:'2026-12-25T01:00:00Z',lastKnownCommit:'a'.repeat(40),lastCheckedAt:'2026-12-25T00:00:00Z'}});return route.fulfill({json:{currentCommit:'a'.repeat(40),latestCommit:'b'.repeat(40),available:true,unknownVersion:false,canRestart:true,transport:'git'}});}
      if(url.pathname==='/api/update/stage'){updateRequests++;assert.deepEqual(route.request().postDataJSON(),{commit:'b'.repeat(40),approve:true,restart:true});return route.fulfill({json:{ready:true,restart:true,commit:'b'.repeat(40),message:'Verified. Restarting.'}});}
      if(url.pathname==='/api/update/status')return route.fulfill({json:{commit:'b'.repeat(40),status:updateRequests===1?'rolled-back':'success'}});
      if(url.pathname==='/api/health'&&updateRequests>=2)return route.fulfill({json:{status:'ok',commit:'b'.repeat(40)}});
      if (url.pathname==='/api/ai/polish-article') {
        await polishing;
        return route.fulfill({json:{article:{...STARTER_TEMPLATES[3],title:'Polished mock article',id:'browser-test'}}});
      }
      if(url.pathname==='/api/rss/refresh'){
        const feeds=route.request().postDataJSON().feeds;assert.ok(feeds.length===1||feeds.length===2);return route.fulfill({json:{reports:feeds.map((f:any,i:number)=>({id:f.id,status:'ok',items:[{id:'feed-'+i,topic:'Fixture article idea',title:'Fixture article idea',url:'https://publisher.example.org/story?utm_source='+i,feedUrl:f.url,feedTitle:'Fixture Feed '+i,publishedAt:'2026-12-24T06:00:00Z',rights:'unknown',verification:'unverified',status:'research-lead'}]}))}});
      }
      if(url.pathname==='/api/auto-blog/ideas'){
        const payload=route.request().postDataJSON();
        if(payload.niche.startsWith('Independently research and explain:')){assert.deepEqual(payload.referenceUrls,['https://publisher.example.org/story?utm_source=0']);return route.fulfill({json:{niche:payload.niche,ideas:[],readableCount:1,recentCount:0,note:'Fixture source brief',coverage:[],briefSources:[{title:'Readable feed reference',url:'https://publisher.example.org/story',excerpt:'Short attributed fixture extract.'}],imageLeads:[]}});}
        assert.deepEqual(payload,{niche:'Riding gear'});
        return route.fulfill({json:{niche:'Riding gear',readableCount:1,recentCount:0,note:'Editorial suggestions, not traffic metrics.',coverage:[{provider:'GDELT',status:'unavailable',count:0,detail:'No data'}],ideas:[{topic:'How to choose Riding gear: what to check before buying',format:'buying-guide',status:'sourced-context',reason:'Research criteria and evidence',references:[{title:'Fixture source',url:'https://example.org/gear',kind:'readable-source'}]}]}});
      }
      if (url.pathname==='/api/media/plan') {
        const {article}=route.request().postDataJSON();assert.ok(article.researchEvidence&&article.researchEvidence.sources.every((x:any)=>!Object.hasOwn(x,'excerpt')));assert.ok(article.sections.every((x:any)=>!Object.hasOwn(x,'body')));
        if(article.id==='source-preview-test'){
          const sourceUrl='https://maker.example.org/model';assert.equal(article.researchEvidence.sources[0].uri,sourceUrl);
          return route.fulfill({json:{articleId:article.id,title:article.title,slots:[{id:'featured',kind:'featured',subject:article.title,status:'unfilled',candidates:[],reason:'No compatible Commons photograph'}],sourceLeads:[{title:'Current model manufacturer source',sourceUrl,imageUrl:'https://media.example.org/images/motorcycle.jpg',rights:'unknown',reason:'Metadata; rights unknown'},{title:'Current model alternative',sourceUrl,imageUrl:'https://media.example.org/images/motorcycle2.jpg',rights:'unknown',reason:'Metadata; rights unknown'}]}});
        }
        const candidate={title:'Browser test photograph',width:1200,height:800,url:'https://upload.wikimedia.org/mock.jpg',thumbnail:'https://upload.wikimedia.org/mock.jpg',credit:{author:'Automatic candidate fixture',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',sourceUrl:'https://commons.wikimedia.org/wiki/File:Mock.jpg'}};
        return route.fulfill({json:{articleId:article.id,title:article.title,slots:[{id:'featured',kind:'featured',subject:article.title,status:'review',candidates:[candidate],reason:'Fixture reviewed source'}]}});
      }
      if (url.pathname==='/api/media/commons') return route.fulfill({json:{images:[{title:'Reusable mock photograph',url:'https://upload.wikimedia.org/mock.jpg',thumbnail:'https://upload.wikimedia.org/mock.jpg',credit:{author:'Fixture photographer',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',sourceUrl:'https://commons.wikimedia.org/wiki/File:Mock.jpg'}}]}});
      if(url.pathname==='/api/ai/connection/status')return route.fulfill({json:{supported:true,hasSaved:false}});
      if(url.pathname==='/api/ai/connection/save'){const body=route.request().postDataJSON();assert.equal(body.config.apiKey,undefined);assert.equal(body.apiKey,'fixture-only-session-key');assert.equal(body.remember,true);return route.fulfill({json:{success:true,remembered:true,status:{supported:true,hasSaved:true,endpoint:body.config.baseUrl.replace(/\/v1$/,'')+'/v1',model:body.config.model}}});}
      if(url.pathname==='/api/ai/connection/forget'){assert.equal(route.request().postDataJSON().approve,true);return route.fulfill({json:{success:true,status:{supported:true,hasSaved:false}}});}
      if (url.pathname==='/api/ai/probe') return route.fulfill({json:{ok:true,models:['auto','mock-demo'],message:'Gateway catalogue reachable: 2 listed models. No completion sent.'}});
      if (url.pathname==='/api/auto-blog/research') {
        research++;
        const {topic,editorialStyle,contentStyle}=route.request().postDataJSON();
        if(topic==='Source preview example')return route.fulfill({json:{research:{topic,detectedType:'explainer_guide',detectedLabel:'Explainer',products:[],keyFindings:['Fixture evidence']}}});
        if(topic==='Compact retry example'){compactResearch++;return route.fulfill({json:{research:{topic,detectedType:'explainer_guide',detectedLabel:'Explainer',products:[],keyFindings:['Fixture evidence']}}});}
        if(topic==='Blocked search example')return route.fulfill({status:422,json:{error:'Web search providers were blocked or unavailable.',searchDiagnostics:[{provider:'duckduckgo',query:'Blocked search example',status:'blocked',count:0,detail:'HTTP 202; provider refused/rate-limited request'},{provider:'gdelt',query:'Blocked search example',status:'unavailable',count:0,detail:'HTTP 503'}],canSaveResearchDraft:true,pagesRead:[]}});
        assert.equal(editorialStyle,topic==='A different article'?'technical_authority':'auto');
        assert.equal(contentStyle,topic==='A different article'?'explainer_guide':'auto');
        return route.fulfill({json:{research:{topic,detectedType:'howto_tutorial',detectedLabel:'How-to',editorialIntent:{format:contentStyle==='auto'?'howto_tutorial':contentStyle,styleId:editorialStyle==='auto'?'editorial_journalist':editorialStyle,styleLabel:editorialStyle==='auto'?'Editorial Journalist':'Technical Deep-Dive',formatSource:contentStyle==='auto'?'fallback':'manual',styleSource:editorialStyle==='auto'?'fallback':'manual'},products:[],keyFindings:['Observation']},recentDiscovery:{hits:[{title:'Recent mock evidence',url:'https://example.org/news',date:'2026-12-23T00:00:00Z',dateBasis:'indexed',source:'GDELT'}],coverage:[{source:'GDELT',count:1,status:'ok'},{source:'Hacker News',count:0,status:'unavailable'}]}}});
      }
      if (url.pathname==='/api/auto-blog/write') {
        if(route.request().postDataJSON().topic==='Source preview example')return route.fulfill({json:{article:{...STARTER_TEMPLATES[3],id:'source-preview-test',title:'Source preview article',featuredImageUrl:'',featuredImageCredit:undefined,researchEvidence:{topic:'Source preview example',sources:[{title:'Current model manufacturer source',uri:'https://maker.example.org/model',excerpt:'Fixture context'}]}},wordCount:900}});
        if(route.request().postDataJSON().topic==='Compact retry example'){compactWrites++;if(compactWrites===1)return route.fulfill({status:504,json:{error:'Writer timed out',retryable:true}});assert.equal(route.request().postDataJSON().compactRetry,true);return route.fulfill({json:{article:{...STARTER_TEMPLATES[3],id:'compact-test',title:'Compact retry article',targetWordCount:800},wordCount:760,partial:true,warning:'Compact draft saved'}});}
        assert.equal(route.request().postDataJSON().targetWordCount,1200);
        writes++;
        if (writes===1) return route.fulfill({status:502,json:{error:'Retry this draft'}});
        if (writes===3) return;
        if (writes===4) {
          await editing;
          return route.fulfill({json:{article:{...STARTER_TEMPLATES[3],title:'Background article',id:'background-test'},wordCount:900}});
        }
        return route.fulfill({json:{article:{...STARTER_TEMPLATES[3],featuredImageUrl:'',featuredImageCredit:undefined,title:'Browser test article',id:'browser-test'},wordCount:1000}});
      }
      if (url.pathname.startsWith('/api/') && route.request().method()!=='GET') return route.abort();
      return route.continue();
    });
    await page.goto(base);await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();
    await page.getByRole('region',{name:'Publishing Studio'}).waitFor();
    await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:'Write',exact:true}).click();
    await page.getByText('Nothing drafted yet.').waitFor();
    await page.getByRole('button',{name:'RSS research',exact:true}).waitFor();
    for(const label of ['RSS research','Find ideas','Research only · no AI']){const bounds=await page.getByRole('button',{name:label,exact:true}).boundingBox();assert.ok(bounds&&bounds.height>=44&&bounds.width>=150);}
    if(process.env.BRIEF_CAPTURE_DIR)await page.screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/brief-sidebar-desktop.png',fullPage:true});
    assert.equal(await page.getByText('The Best Everyday Essentials',{exact:false}).count(),0);
    const click=(name:string)=>page.getByRole('button',{name,exact:true}).first().click();
    await page.getByRole('button',{name:'Collapse sidebar'}).click();await page.getByRole('button',{name:'Expand sidebar'}).waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('brief_to_page_sidebar_collapsed_v1')),'true');
    if(process.env.BRIEF_CAPTURE_DIR)await page.screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/brief-sidebar-collapsed.png'});
    await page.getByRole('button',{name:'Expand sidebar'}).click();await page.getByRole('button',{name:'Collapse sidebar'}).waitFor();
    await click('RSS feeds');await page.getByRole('region',{name:'RSS research workspace'}).waitFor();await click('RSS research');
    await click('Find article ideas');await page.getByRole('region',{name:'Niche idea discovery'}).waitFor();await click('Find ideas');
    assert.equal(research,0);assert.equal(writes,0);

    await click('SEO & GEO');await page.getByRole('heading',{name:'SEO & GEO',exact:true}).waitFor();
    await page.getByText('No article content to review.',{exact:false}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Apply safe SEO fixes (0)',exact:true}).isEnabled(),false);
    assert.ok(await page.getByRole('button',{name:'Apply safe SEO fixes (0)',exact:true}).getAttribute('aria-describedby'));
    await click('Themes');await page.getByText('Article Themes & Connectors',{exact:true}).waitFor();
    await click('Write');await page.getByText('Nothing drafted yet.').waitFor();

    assert.equal(await page.getByLabel('Writing skill',{exact:true}).count(),0);
    await click('Advanced settings');
    assert.equal(await page.getByLabel('Target length').inputValue(),'0');
    assert.equal(await page.getByLabel('Writing skill',{exact:true}).inputValue(),'auto');
    assert.equal(await page.getByLabel('Article format').inputValue(),'auto');
    await click('Advanced settings');
    await click('Find ideas');await page.getByLabel('Niche to research').fill('Riding gear');await click('Search for ideas');
    await page.getByText('Fixture source ↗',{exact:true}).waitFor();await click('Use this idea');
    assert.equal(await page.getByLabel('Article topic').inputValue(),'How to choose Riding gear: what to check before buying');await page.getByText(/reviewable source lead\(s\) carried into/).waitFor();
    await click('RSS research');await click('Browse feeds');await page.getByLabel('Library category').selectOption('Technology & software');await page.getByRole('button',{name:'Add Android Developers Blog'}).click();await page.getByRole('button',{name:'Saved Android Developers Blog'}).waitFor();
    if(process.env.BRIEF_CAPTURE_DIR){await page.getByText('Source library',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/brief-sidebar-rss.png'});}
    await page.getByRole('button',{name:'Remove Android Developers Blog'}).click();await click('Browse feeds');await page.getByLabel('Feed name').fill('Feed One');await page.getByLabel('Category (optional)').fill('Mobility');await page.getByLabel('RSS / Atom URL').fill('https://publisher-one.example.org/feed.xml');await click('Save feed');
    await page.getByLabel('Feed name').fill('Feed Two');await page.getByLabel('Category (optional)').fill('Technology');await page.getByLabel('RSS / Atom URL').fill('https://publisher-two.example.org/feed.xml');await click('Save feed');await page.getByLabel('Research category').selectOption('Mobility');await click('Refresh category');await page.getByText('Topic queue · 1 distinct source articles',{exact:true}).waitFor();await page.getByLabel('Research category').selectOption('all');await click('Refresh all feeds');
    await page.getByText('Topic queue · 1 distinct source articles',{exact:true}).waitFor();await click('Research this topic');
    await click('Research only · no AI');await page.getByText('Readable feed reference ↗',{exact:true}).waitFor();
    assert.equal(research,0);assert.equal(writes,0);await page.getByRole('button',{name:'Close source brief'}).click();
    await page.getByLabel('Article topic').fill('A test article');
    await click('Research & Write');
    await page.getByText('Retry this draft').waitFor();
    assert.ok(await page.evaluate(()=>sessionStorage.getItem('brief_to_page_research_checkpoint_v1')?.includes('A test article')));
    await page.reload();
    assert.equal(await page.getByLabel('Article topic').inputValue(),'A test article');
    if(process.env.BRIEF_CAPTURE_DIR)await page.screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/brief-checkpoint-fixture.png',fullPage:true});
    await click('Resume writing');
    await page.getByText('Browser test article',{exact:true}).first().waitFor();
    await click('Continue to SEO & GEO');
    await click('Continue to links & media');
    await click('Split view');
    await click('Write');
    await page.getByLabel('Open Editor after writing',{exact:true}).uncheck();
    await page.getByText('Last 30 days: recent discovery',{exact:true}).waitFor();
    await page.getByText('Recent mock evidence',{exact:true}).waitFor();
    await page.getByText('Editorial plan',{exact:true}).waitFor();
    assert.ok(await page.getByText('Local fallback',{exact:true}).count()>=2);
    assert.equal(research,1);
    assert.equal(writes,2);
    const download=page.waitForEvent('download');
    await click('Download HTML');
    const exported=await download;assert.ok(exported.suggestedFilename().endsWith('.html'));assert.doesNotMatch(await readFile((await exported.path())!,'utf8'),/upload\.wikimedia\.org\/mock\.jpg|PENDING VISUAL & RIGHTS REVIEW/);
    await click('Open in Editor');
    await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
    if(process.env.BRIEF_CAPTURE_DIR){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/brief-sidebar-editor.png'});}
    await page.getByText('Auto-preview images · 1 pending visual and rights review',{exact:true}).waitFor();
    const pendingSaved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('found_forward_saved_drafts_v1')||'[]').find((d:any)=>d.article.id==='browser-test')?.article);
    assert.equal((await pendingSaved()).featuredImageUrl,'');
    assert.equal((await pendingSaved()).pendingArticleMedia.items.length,1);
    const articlePreview=page.frameLocator('iframe[title="Article Preview Desktop"]');
    await articlePreview.getByText('PENDING VISUAL & RIGHTS REVIEW',{exact:false}).first().waitFor();
    if(process.env.BRIEF_CAPTURE_DIR)await page.locator('details').filter({hasText:'Auto-preview images ·'}).first().screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/brief-pending-media-fixture.png'});
    await page.reload();if(await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).isVisible())await click('Advanced publishing workspace');await click('Editor');
    await page.getByText('Auto-preview images · 1 pending visual and rights review',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Approve preview image',exact:true}).isEnabled(),false);
    await page.getByLabel('I checked the exact auto-preview image, subject and permitted usage.').check();
    await click('Approve preview image');
    assert.equal((await pendingSaved()).featuredImageCredit.author,'Automatic candidate fixture');
    assert.equal((await pendingSaved()).pendingArticleMedia.items.length,0);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('brief_to_page_research_checkpoint_v1')),null);
    await page.reload();
    if(await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).isVisible())await click('Advanced publishing workspace');await click('Editor');
    await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
    assert.ok(await page.locator('input,textarea').evaluateAll(fields=>fields.some(el=>(el as HTMLInputElement).value==='Browser test article')));
    await click('Write');
    await page.setViewportSize({width:390,height:844});
    if(process.env.BRIEF_CAPTURE_DIR){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/brief-sidebar-mobile.png',fullPage:true});}
    for(const label of ['Publishing Studio','Write','Editor','SEO & GEO','Themes','AI & Research']){const bounds=await page.getByRole('navigation',{name:'Main workspace views'}).getByRole('button',{name:label,exact:true}).boundingBox();assert.ok(bounds&&bounds.x>=0&&bounds.x+bounds.width<=390);}
    await page.getByRole('button',{name:'Open workspace menu'}).click();await page.getByRole('button',{name:/Open saved drafts/}).waitFor();
    if(process.env.BRIEF_CAPTURE_DIR)await page.screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/brief-sidebar-mobile-menu.png'});
    await page.getByRole('button',{name:'Close workspace menu'}).click();
    await click('RSS research');await page.getByRole('region',{name:'RSS research workspace'}).waitFor();await click('RSS research');
    await page.getByLabel('Article topic').fill('A different article');
    await click('Advanced settings');
    await page.getByLabel('Writing skill',{exact:true}).selectOption('technical_authority');
    await page.getByLabel('Article format').selectOption('explainer_guide');
    await click('Research & Write');
    await page.getByText('Writing...',{exact:true}).first().waitFor();
    await click('Stop');
    await page.getByText('Generation stopped.').waitFor();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.setViewportSize({width:1280,height:920});
    await click('Retry writing');
    await page.getByText('Writing...',{exact:true}).first().waitFor();
    await click('Editor');
    await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
    const titleField=page.getByLabel('Article title',{exact:true});
    await titleField.fill('Editing during generation');
    finishWriting();
    await page.waitForFunction(()=>JSON.parse(localStorage.getItem('found_forward_saved_drafts_v1')||'[]').some((entry:any)=>entry.article?.id==='background-test'&&entry.article?.title==='Background article'));
    await page.reload();
    if(await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).isVisible())await click('Advanced publishing workspace');await click('Editor');
    await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
    assert.equal(await titleField.inputValue(),'Editing during generation');
    assert.ok(await page.evaluate(() => localStorage.getItem('found_forward_saved_drafts_v1')?.includes('Background article')));
    await page.getByRole('button',{name:/Open saved drafts/}).click();
    const backupEvent = page.waitForEvent('download');
    await click('Download backup');
    const backup = await backupEvent;
    const backupText = await readFile(await backup.path(),'utf8');
    assert.ok(backupText.includes('found-forward-drafts-v1'));
    assert.ok(backupText.includes('Editing during generation'));
    await page.getByLabel('Choose draft backup').setInputFiles({name:'drafts.json',mimeType:'application/json',buffer:Buffer.from(backupText)});
    await page.getByText(/Restored 0 draft\(s\); skipped/).waitFor();
    await click('Close drafts library');
    await click('Export kit');
    await page.getByText('Complete Publishing Bundle (.zip)',{exact:true}).waitFor();
    await page.getByText('Publication review',{exact:true}).waitFor();
    if(process.env.BRIEF_CAPTURE_DIR)await page.locator('details').filter({hasText:'Publication review'}).first().screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/brief-publication-checklist-fixture.png'});
    await click('Close publish dialog');
    assert.equal(await page.getByRole('button',{name:/Polish/}).count(),0);
    await click('Edit only');
    assert.equal(await page.getByRole('button',{name:'Edit only',exact:true}).getAttribute('aria-pressed'),'true');
    await click('Split view');
    const articleFrame=page.frameLocator('iframe[title="Article Preview Desktop"]');
    const tocLink=articleFrame.locator('a[href^="#"]').filter({hasText:/./}).first();
    const tocHref=await tocLink.getAttribute('href');
    assert.ok(tocHref?.startsWith('#'));
    await tocLink.click();
    assert.equal(await articleFrame.locator('html').evaluate(el=>el.ownerDocument.URL),'about:srcdoc');
    assert.equal(await articleFrame.locator(`[id="${tocHref!.slice(1)}"]`).count(),1);
    await click('More tools');
    await page.getByRole('button',{name:/Polish/}).first().click();
    await page.getByText('Polishing...',{exact:true}).waitFor();
    await titleField.fill('New edit during polish');
    finishPolish();
    await page.getByText('Polished copy available in Drafts').waitFor();
    assert.equal(await titleField.inputValue(),'New edit during polish');
    assert.ok(await page.evaluate(()=>localStorage.getItem('found_forward_saved_drafts_v1')?.includes('Polished mock article (Polished copy)')));
    await click('AI & Research');
    await click('AI Engine');
    await click('Discover models');
    await page.getByText(/Gateway catalogue reachable: 2 listed models/).waitFor();
    assert.equal(await page.getByLabel('Model ID').getAttribute('list'),'gateway-models');
    await page.getByLabel('Choose discovered model').selectOption('mock-demo');
    assert.equal(await page.getByLabel('Model ID').inputValue(),'mock-demo');
    const endpointInput=page.getByLabel('API Base URL',{exact:true}),previousEndpoint=await endpointInput.inputValue();
    await endpointInput.fill('https://example.invalid/v1?token=fixture-unsafe-token');
    await endpointInput.press('Tab');
    await page.getByText(/Use a valid HTTP\(S\) server URL without credentials/).waitFor();
    assert.equal(await endpointInput.inputValue(),previousEndpoint);
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('fixture-unsafe-token')),false);
    await page.getByLabel('API Key',{exact:true}).fill('fixture-only-session-key');
    await page.getByLabel(/Remember key securely/).check();
    await click('Save connection');
    await page.getByText('A securely remembered key is available for this exact endpoint and model.').waitFor();
    assert.equal(await page.getByLabel('API Key',{exact:true}).inputValue(),'');
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('fixture-only-session-key')),false);
    await click('Forget remembered key');
    await click('Editor');
    await page.getByText('Article Details & SEO',{exact:true}).first().waitFor();
    if(await page.getByRole('button',{name:'More tools',exact:true}).count())await click('More tools');
    await click('Media');
    await click('Reusable images');
    await page.getByLabel('Reusable image search').fill('mock photo');
    await click('Search Commons');
    await page.getByText('Reusable mock photograph',{exact:true}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Use image',exact:true}).isEnabled(),false);
    await page.getByLabel(/I checked the selected file page/).check();
    await click('Use image');
    assert.ok(await page.evaluate(()=>localStorage.getItem('found_forward_saved_drafts_v1')?.includes('Fixture photographer')));
    await click('Advanced');
    await page.getByLabel('YouTube video URL').fill('https://youtu.be/abcdef12345');
    await click('Add video reference');
    await page.getByLabel("Article layout").selectOption("standard");
    await page.frameLocator('iframe[title="Article Preview Desktop"]').locator('[data-brief-layout="standard"]').waitFor();
    await page.getByLabel("Article layout").selectOption("auto");
    await page.getByLabel("Advertisement layout").selectOption("on");
    assert.equal(await page.getByLabel("Advertisement layout").inputValue(),"on");
    assert.ok(await page.evaluate(()=>localStorage.getItem('found_forward_saved_drafts_v1')?.includes('https://www.youtube.com/watch?v=abcdef12345')));
    await click('SEO review');
    await page.getByRole('heading',{name:'SEO & GEO',exact:true}).waitFor();
    await page.getByText('Publication readiness',{exact:true}).waitFor();
    if(process.env.BRIEF_CAPTURE_DIR){await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:process.env.BRIEF_CAPTURE_DIR+'/brief-sidebar-seo.png'});}
    await page.getByRole('region',{name:'Local publication readiness'}).waitFor();
    await click('Write');
    await page.getByLabel('Article topic').fill('Blocked search example');
    await click('Research & Write');
    await page.getByText('Search provider coverage',{exact:true}).waitFor();
    await page.getByText(/HTTP 202; provider refused/).waitFor();
    await page.getByText('Save unverified research draft',{exact:true}).waitFor();
    await page.getByLabel('Article topic').fill('Compact retry example');await click('Research & Write');
    await page.getByText('Compact retry article',{exact:true}).first().waitFor();
    assert.equal(compactResearch,1);assert.equal(compactWrites,2);assert.equal(await page.getByText('Compact draft saved',{exact:true}).count(),1);
    await page.getByLabel('Article topic').fill('Source preview example');await click('Research & Write');
    await page.getByText('Source preview article',{exact:true}).first().waitFor();await page.getByText(/1 ready for preview\/approval/).waitFor();
    await click('Open in Editor');await page.getByRole('region',{name:'Source image preview'}).waitFor();
    const sourceFrame=page.frameLocator('iframe[title="Article Preview Desktop"]');
    await sourceFrame.locator('img[src="https://media.example.org/images/motorcycle.jpg"]').waitFor();
    await sourceFrame.getByText(/Source image — rights not verified/).first().waitFor();
    const dl=page.waitForEvent('download');await click('Download HTML');assert.doesNotMatch(await readFile((await(await dl).path())!,'utf8'),/media\.example\.org\/images\/motorcycle/);
    await page.getByRole('button',{name:'Remove source image'}).click();await page.getByText('Current model alternative',{exact:true}).waitFor();await page.getByRole('button',{name:'Preview source image',exact:true}).click();
    await sourceFrame.locator('img[src="https://media.example.org/images/motorcycle2.jpg"]').waitFor();
    await page.getByText('Approve for article export',{exact:true}).click();
    await page.getByLabel('Creator or credited owner').fill('Fixture owner');await page.getByLabel('Permission or license confirmed').fill('Fixture permission');await page.getByLabel('Describe the reviewed image for accessibility').fill('Reviewed motorcycle photograph');
    await page.getByLabel('I checked the visual, the description and my permission to reuse this exact image.').check();
    await click('Approve source image for export');
    const approvedDownload=page.waitForEvent('download');await click('Download HTML');assert.match(await readFile((await(await approvedDownload).path())!,'utf8'),/https:\/\/media\.example\.org\/images\/motorcycle2\.jpg/);
    await click('Check for Updates');await page.getByText('Update availability is not confirmed.',{exact:true}).waitFor();await page.getByText(/Retry after/).waitFor();await page.getByText(/This is cached, not a live check/).waitFor();assert.equal(await page.getByRole('button',{name:'Update & restart',exact:true}).count(),0);assert.equal(updateRequests,0);await page.getByRole('button',{name:'Close updates'}).click();
    await click('Check for Updates');await page.getByText('A newer release is available.',{exact:true}).waitFor();await page.getByText(/Public Git/).waitFor();
    assert.equal(await page.getByRole('button',{name:'Update & restart',exact:true}).isEnabled(),false);
    await page.getByLabel(/Save your work, then install this exact verified release/).check();await click('Update & restart');
    await page.getByText(/previous installation was restored/).waitFor();await page.getByRole('button',{name:'Close updates'}).click();
    await click('Check for Updates');await page.getByText('A newer release is available.',{exact:true}).waitFor();await page.getByLabel(/Save your work, then install this exact verified release/).check();
    const reloaded=page.waitForEvent('load');await click('Update & restart');await reloaded;assert.equal(updateRequests,2);await page.getByRole('button',{name:'Check for Updates'}).waitFor();
    assert.deepEqual(failures,[]);
    console.log('Browser passed: tab recovery after reload, automatic review-only visuals, retry, tabs, download, editor, reload, stop, mobile width, concurrent editing, backup round trip, offline publication review, editor views, collapsed tools, concurrent polishing, model dropdown, recent source coverage, rights-reviewed images, related video, ad slots, local publication review.');
  } finally { await browser.close(); }
} finally { server.close(); }
