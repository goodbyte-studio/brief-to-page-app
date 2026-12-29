import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {once} from 'node:events';
import {chromium} from 'playwright-core';
import JSZip from 'jszip';
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
async function workbook(mode='valid'){
 const z=new JSZip();const cell=(address:string,value:string)=>'<c r="'+address+'" t="inlineStr"><is><t>'+value+'</t></is></c>';
 z.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>');
 z.file('xl/workbook.xml','<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet sheetId="1" name="Articles" r:id="r1"/></sheets></workbook>',{createFolders:false});
 z.file('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',{createFolders:false});
 z.file('xl/worksheets/sheet1.xml','<worksheet xmlns="'+ns+'"><sheetData><row r="1">'+cell('A1',mode==='header'?'wrong':'title')+cell('B1','article')+cell('C1','slug')+'</row><row r="2">'+cell('A2','First')+cell('B2','First article content.')+cell('C2','first')+(mode==='formula'?'<c r="D2"><f>1+1</f><v>2</v></c>':'')+'</row><row r="3">'+cell('A3','Second')+cell('B3','Second article content.')+cell('C3',mode==='duplicate'?'first':'second')+'</row></sheetData></worksheet>',{createFolders:false});
 if(mode==='oversized')z.file('xl/styles.xml','a'.repeat(8_000_001),{createFolders:false});
 return z.generateAsync({type:'nodebuffer',compression:'DEFLATE'});
}
test('real XLSX: bounded workbook, preview queue, rejection and CSV fallback',{skip:!process.env.BROWSER_EXECUTABLE},async()=>{
 const server=express().use('/api',(_req,res)=>res.status(503).json({error:'Offline fixture'})).use(express.static('dist')).listen(0,'127.0.0.1');await once(server,'listening');const addr=server.address();if(!addr||typeof addr==='string')throw Error('No port');const base='http://127.0.0.1:'+addr.port;
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,headless:true});
 try{const page=await browser.newPage({viewport:{width:390,height:850}});const external:string[]=[];await page.route('**/*',r=>{if(new URL(r.request().url()).origin!==base){external.push(r.request().url());return r.abort();}return r.continue();});
 await page.goto(base);await page.getByRole('button',{name:'Batch spreadsheet import'}).click();const batch=page.getByRole('region',{name:'Batch publishing'});
 const load=async(mode:string)=>batch.getByLabel('Import article CSV').setInputFiles({name:mode+'.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:await workbook(mode)});
 await load('valid');await batch.getByText(/Row 2: First/).waitFor();await batch.getByRole('button',{name:'Preview row 2'}).click();await batch.locator('iframe').waitFor();await batch.getByLabel('Row 2 reviewed').check();
 for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 for(const [mode,error] of [['formula','Formulas'],['oversized','Expanded XLSX'],['header','Use unique template headers']]){await load(mode);await batch.getByRole('alert').filter({hasText:error}).waitFor();}
 await load('duplicate');await batch.getByText(/Duplicate slug in this file/).first().waitFor();assert.equal(await batch.getByRole('button',{name:'Save reviewed drafts'}).isDisabled(),true);assert.deepEqual(external,[]);
 }finally{await browser.close();server.close();}
});
