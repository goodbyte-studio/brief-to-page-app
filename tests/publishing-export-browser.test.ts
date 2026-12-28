import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { STARTER_TEMPLATES } from '../src/constants/templates';
import { generateArticleHtml } from '../src/utils/generators';
import { BUILTIN_THEMES, importThemeProfile } from '../src/utils/themeEngine';
import { applySiteProfile } from '../src/utils/siteProfile';
import type { ArticleData } from '../src/types';

// Opt-in actual browser integration: never download a browser or invoke AI.
// BROWSER_EXECUTABLE=/path/to/chrome node --import tsx --test tests/publishing-export-browser.test.ts
test('standalone supplied article export fits mobile, preserves text, hides ad placeholders and executes no injected script',{skip:!process.env.BROWSER_EXECUTABLE},async()=>{
 const body='A practical paragraph with a useful example and a clear explanation. '.repeat(10)+' VeryLongUnbrokenToken'.repeat(40);
 const article:ArticleData={...STARTER_TEMPLATES[0],title:'A useful source-backed blog',author:'Writer',date:'2026-12-24',description:'A practical explanation.',canonicalBase:'https://example.org',articleDirectory:'guides',standaloneCss:true,reserveAdSlots:true,adSlotsOverride:'on',floatingAffiliateBar:false,featuredImageUrl:'',sections:Array.from({length:6},(_,i)=>({id:'section-'+i,type:'heading_text' as const,heading:'Explanation '+i,body}))};
 article.sections[0].body+='\n\n| Feature | Details | Source |\n| --- | ---: | --- |\n| Screen | User supplied 15 inches | [Official](https://publisher.org/source) |\n| Weight | 1.2 kg | No reference supplied |';
 article.publicationOrigin='supplied';
 article.sections[5].body+=' <img src=x onerror="window.injected=1"><script>window.injected=1</script>';
 article.sections.push({id:'table',type:'comparison_table',heading:'Compare options',comparisonRows:[{id:'row',item:'Option',bestFor:'Use case',price:'',verdict:'Provided evidence',url:'javascript:alert(1)',imageUrl:'data:text/html,<script>window.injected=1</script>'}]});
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
 try{
  for(const width of [1440,390,320]){
   const page=await browser.newPage({viewport:{width,height:800}});
   const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
   // Export is inspected completely offline; only local supplied content.
   await page.route('**/*',route=>route.abort());
   await page.setContent(generateArticleHtml(article));
   const dimension=await page.evaluate(()=>({window:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,ad:Array.from(document.querySelectorAll('[data-ad-slot]')).map(e=>({hidden:e.hasAttribute('hidden'),height:e.getBoundingClientRect().height})),injected:(window as any).injected}));
   assert.ok(dimension.scroll<=dimension.window+1,JSON.stringify(dimension));
   assert.ok(dimension.ad.length>0); assert.ok(dimension.ad.every(a=>a.hidden&&a.height===0));
   assert.equal(dimension.injected,undefined);
   assert.equal(await page.locator('h1').count(),1);
   assert.deepEqual(await page.locator('table.authored-table th').allTextContents(),['Feature','Details','Source']);
   assert.deepEqual(await page.locator('table.authored-table tbody tr').count(),2);
   assert.equal(await page.locator('table.authored-table tbody tr').first().locator('td').nth(1).innerText(),'User supplied 15 inches');
   assert.equal(await page.locator('table.authored-table a').getAttribute('href'),'https://publisher.org/source');
   assert.equal(await page.locator('.authored-table-wrap').evaluate(el=>el.scrollWidth>=el.clientWidth),true);
   assert.equal(await page.locator('a[href^="javascript:"],img[src^="data:text/html"]').count(),0);
   assert.equal(await page.locator('script:not([type="application/ld+json"])').count(),0);
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close()}
});

test('Found & Forward v5 imported profile renders matching responsive article, navigation and offline typography',{skip:!process.env.BROWSER_EXECUTABLE},async()=>{
 const theme=importThemeProfile({...BUILTIN_THEMES.find(t=>t.id==='found-forward-live')!,siteBaseUrl:'https://journal.example'},'roundtrip','2026-12-29');
 const article=applySiteProfile({...STARTER_TEMPLATES[0],title:'A useful article for thoughtful readers',featuredImageUrl:'',floatingAffiliateBar:false,sections:[{id:'body',type:'heading_text',heading:'A useful detail',body:'Original synthetic editorial text. '.repeat(20)+'VeryLongUnbrokenToken'.repeat(20)}]},theme);
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
 try{
  for(const width of [320,390,768,1440])for(const colorScheme of ['light','dark'] as const){
   const page=await browser.newPage({viewport:{width,height:900},colorScheme});
   const errors:string[]=[];const network:string[]=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',route=>{network.push(route.request().url());return route.abort()});
   await page.setContent(generateArticleHtml(article,theme));
   const style=await page.evaluate(()=>({window:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,bg:getComputedStyle(document.body).backgroundColor,ink:getComputedStyle(document.body).color,heading:getComputedStyle(document.querySelector('h1')!).fontFamily,accent:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),paper:getComputedStyle(document.documentElement).getPropertyValue('--surface').trim()}));
   assert.ok(style.scroll<=style.window+1,JSON.stringify(style));assert.equal(style.bg,colorScheme==='dark'?'rgb(33, 31, 29)':'rgb(248, 246, 240)');assert.equal(style.ink,colorScheme==='dark'?'rgb(248, 246, 240)':'rgb(36, 35, 33)');assert.match(style.heading,/Baskerville/);assert.equal(style.accent,colorScheme==='dark'?'#edac98':'#984b40');assert.equal(style.paper,colorScheme==='dark'?'#2a2725':'#fffdfa');
   assert.equal(await page.locator('h1').count(),1);assert.equal(await page.locator('.journal-header .brand-mark').textContent(),'F+');
   assert.equal(await page.locator('.journal-header').evaluate(el=>getComputedStyle(el).position),'sticky');
   assert.equal(await page.locator('.article').evaluate(el=>getComputedStyle(el).backgroundColor),colorScheme==='dark'?'rgb(42, 39, 37)':'rgb(255, 253, 250)');
   assert.deepEqual(await page.locator('nav[aria-label="Primary"] a').allTextContents(),['Collection','Journal','Categories']);
   assert.deepEqual(await page.locator('nav[aria-label="Footer"] a').allTextContents(),['About','Affiliate disclosure','Privacy','Journal']);
   assert.equal(await page.locator('a[href="https://journal.example/#collection"]').count(),1);
   assert.equal(await page.locator('script:not([type="application/ld+json"])').count(),0);
   assert.equal(await page.locator('link[rel="stylesheet"]').count(),0);assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{await browser.close()}
});
