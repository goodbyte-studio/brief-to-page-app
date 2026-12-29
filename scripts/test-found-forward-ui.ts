import assert from 'node:assert/strict';
import {once} from 'node:events';
import {chromium} from 'playwright-core';
import express from 'express';
import {app} from '../server';
app.use(express.static('dist'));
const server=app.listen(0,'127.0.0.1');await once(server,'listening');
const base='http://127.0.0.1:'+(server.address() as any).port;
try{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage();page.setDefaultTimeout(15000);
  let checks=0,publishes=0;const errors:string[]=[];page.on('pageerror', e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const url=new URL(route.request().url());
   if(url.origin!==base)return route.abort();
   if(url.pathname==='/api/found-forward/publish'){
    const p=route.request().postDataJSON();assert.equal(p.site,'https://foundnforward.42web.io');assert.match(p.html,/Synthetic local article/);
    if(p.operation==='check')checks++;else{assert.equal(p.confirmed,true);assert.equal(p.receipt,'fixture-receipt');publishes++;}
    return route.fulfill({json:{ok:true,canonical:p.canonical,status:p.operation==='check'?'available':'published',receipt:'fixture-receipt'}});
   }
   return route.continue();
  });
  const blocked=await page.request.post(base+'/api/found-forward/publish',{headers:{Origin:base,'X-Forwarded-For':'127.0.0.1'},data:{}});assert.equal(blocked.status(),403);
  await page.goto(base);await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();
  await page.getByRole('region',{name:'Publishing Studio'}).waitFor();
  await page.locator('textarea[aria-label="Finished article"]').fill('# Synthetic local article\n\nThis is an original local editorial test.\n\n## A heading\n\nSource context.');
  await page.getByRole('button',{name:'Create page draft'}).click();
  await page.getByRole('button',{name:'Themes',exact:true}).first().click();
  await page.getByText('Article Themes & Connectors',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Add Website',exact:true}).waitFor();
  await page.getByRole('heading',{name:'Found & Forward',exact:true}).locator('xpath=../../..').getByRole('button',{name:'Use Theme'}).click();
  await page.getByRole('button',{name:'Export kit',exact:true}).first().click();
  await page.getByRole('button',{name:'Website publisher',exact:true}).click();
  const check=page.getByRole('button',{name:'Check destination & slug'});
  const publish=page.getByRole('button',{name:'Publish to website'});
  assert.equal(await publish.isEnabled(),false);
  await check.click();await page.getByText('Available. Review the article then click Publish.',{exact:true}).waitFor();
  assert.equal(await publish.isEnabled(),false);
  await page.getByText('I reviewed the exact article, links, rights and destination, and approve publishing it.',{exact:true}).click();
  await publish.click();await page.getByText(/^Published: https:\/\/foundnforward\.42web\.io\/blog\//).waitFor();
  assert.equal(checks,1);assert.equal(publishes,1);assert.deepEqual(errors,[]);
  console.log('Browser profile selection, explicit preflight, confirm gate and mocked publish verified.');
 }finally{await browser.close();}
}finally{server.close();}
