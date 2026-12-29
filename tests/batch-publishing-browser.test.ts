import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright-core';
import JSZip from 'jszip';
test('batch publishing: real mobile review, queue reorder, atomic save, ZIP; single inputs preserved',{skip:!process.env.BROWSER_EXECUTABLE},async()=>{
 const server=express().use('/api',(_req,res)=>res.status(503).json({error:'Offline fixture'})).use(express.static('dist')).listen(0,'127.0.0.1');await once(server,'listening');const addr=server.address();if(!addr||typeof addr==='string')throw Error('No port');const base='http://127.0.0.1:'+addr.port;
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:850},acceptDownloads:true});const errors:string[]=[],external:string[]=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base){external.push(u.href);return r.abort();}return r.continue();});
 await page.goto(base);await page.getByRole('button',{name:'Advanced publishing workspace',exact:true}).click();const single=page.getByRole('region',{name:'Publishing Studio'});await single.getByLabel('Finished article',{exact:true}).fill('Unsubmitted single article');
 await page.getByRole('button',{name:'Batch spreadsheet import'}).click();const batch=page.getByRole('region',{name:'Batch publishing'});
 const templateEvent=page.waitForEvent('download');await batch.getByRole('button',{name:'Download CSV template'}).click();const template=await templateEvent;assert.match(await readFile((await template.path())!,'utf8'),/^title,article,slug,/);
 await batch.getByLabel('Import article CSV or XLSX').setInputFiles({name:'test.csv',mimeType:'text/csv',buffer:Buffer.from('title,article,slug,researchNotes\nFirst,"First article content.",first,PRIVATE NOTE\nSecond,"Second article content.",second,\nInvalid,,invalid,')});
 await batch.getByText(/Row 2: First/).waitFor();assert.ok(await batch.getByText(/Paste or upload/).isVisible());
 await batch.getByRole('button',{name:'Move row 3 up'}).click();
 assert.match(await batch.locator('ol li').first().innerText(),/Second/);
 await batch.getByRole('button',{name:'Preview row 3'}).click();await batch.locator('iframe[title="Preview row 3"]').waitFor();
 await batch.getByLabel('Row 3 reviewed').check();await batch.getByLabel('Row 2 reviewed').check();
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),String(width));}
 const ev=page.waitForEvent('download');await batch.getByRole('button',{name:'Download reviewed ZIP'}).click();const zip=await JSZip.loadAsync(await readFile((await (await ev).path())!));assert.deepEqual(Object.keys(zip.files),['second.html','first.html']);assert.doesNotMatch(await zip.file('first.html')!.async('string'),/PRIVATE NOTE/);
 await batch.getByRole('button',{name:'Save reviewed drafts'}).click();await batch.getByText('Saved 2 reviewed drafts. Existing drafts kept.').waitFor();
 const original=await page.evaluate(()=>localStorage.getItem('found_forward_saved_drafts_v1'));assert.ok(original?.includes('First article content.'));
 await batch.getByRole('button',{name:'Save reviewed drafts'}).click();await batch.getByText(/A saved page already uses slug/).waitFor();assert.equal(await page.evaluate(()=>localStorage.getItem('found_forward_saved_drafts_v1')),original);
 await batch.getByRole('button',{name:'Single article'}).click();assert.equal(await single.getByLabel('Finished article',{exact:true}).inputValue(),'Unsubmitted single article');assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 }finally{await browser.close();server.close();}
});
