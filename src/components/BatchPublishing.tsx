import React,{useState} from 'react';
import type {ArticleData,ArticleTheme} from '../types';
import {BATCH_TEMPLATE,MAX_BATCH_BYTES,composeBatch,createBatchZip,createBatchXlsxTemplate,type BatchRow} from '../utils/batchPublishing';
import {xlsxToBatchCsv} from '../utils/xlsxBatch';
import {generateArticleHtml} from '../utils/generators';
import {triggerFileDownload} from '../utils/htmlImporter';

export function BatchPublishing({theme,onSave,onBack}:{theme:ArticleTheme;onSave:(articles:ArticleData[])=>void;onBack:()=>void}){
 const [rows,setRows]=useState<BatchRow[]>([]);
 const [importTheme,setImportTheme]=useState(theme);
 const [preview,setPreview]=useState<string>('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[status,setStatus]=useState('');
 const selected=rows.filter(r=>r.article&&r.reviewed).map(r=>r.article!);
 const replace=(next:BatchRow[])=>{setRows(next);setStatus('');setError('');};
 const read=async(file?:File)=>{
  if(!file)return;
  setBusy(true);setError('');setStatus('');
  try{
   if(!/\.(csv|xlsx)$/i.test(file.name)||file.size>MAX_BATCH_BYTES)throw Error('Choose CSV UTF-8 or a single-sheet XLSX file up to 2 MB.');
   const text=/\.xlsx$/i.test(file.name)?await xlsxToBatchCsv(await file.arrayBuffer()):await file.text();const next=composeBatch(text,theme,()=>crypto.randomUUID(),new Date().toISOString());
   setImportTheme(theme);replace(next);setPreview('');
  }catch(e){setError(e instanceof Error?e.message:'Could not import file.');}finally{setBusy(false);}
 };
 const downloadXlsx=async()=>{
  setBusy(true);setError('');setStatus('');
  try{const blob=await createBatchXlsxTemplate(),href=URL.createObjectURL(blob);const link=document.createElement('a');link.href=href;link.download='article-batch-template.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(href),1000);}
  catch(e){setError(e instanceof Error?e.message:'Could not download XLSX template.');}finally{setBusy(false);}
 };
 const move=(index:number,offset:number)=>{const next=[...rows],other=index+offset;if(other<0||other>=rows.length)return;[next[index],next[other]]=[next[other],next[index]];replace(next);};
 const run=async(action:'save'|'zip')=>{setBusy(true);setError('');setStatus('');
  try{
   if(action==='save'){onSave(selected);setStatus('Saved '+selected.length+' reviewed drafts. Existing drafts kept.');}
   else{const blob=await createBatchZip(selected,importTheme);const href=URL.createObjectURL(blob);const link=document.createElement('a');link.href=href;link.download='reviewed-pages.zip';link.click();setTimeout(()=>URL.revokeObjectURL(href),1000);setStatus('Downloaded '+selected.length+' reviewed HTML pages. Nothing published.');}
  }catch(e){setError(e instanceof Error?e.message:'Operation failed.');}finally{setBusy(false);}
 };
 return <section className="publishing-workspace" aria-label="Batch publishing">
  <div className="publishing-intro"><div><p className="publishing-kicker">BULK IMPORT</p><h1>Prepare pages in a batch.</h1><p>Bring an ordinary single-sheet XLSX or CSV from Excel or Google Sheets. Review and reorder each draft locally before saving or downloading HTML.</p></div><button type="button" className="compose-secondary" onClick={onBack}>Single article</button></div>
  <div className="publishing-card space-y-4">
   <h2>01 · Import a spreadsheet</h2>
   <p>Download either blank, header-only template. Start entering articles in row 2; use one row per article (30 max). Title and article columns are required. Use Markdown for headings, and one reference per line. Use affiliateDisclosure=true when the article contains affiliate links; use false or leave it blank otherwise. Optional lead image must be a local JPEG, PNG or WebP data URL with alt text, rights details and imageReviewed=true. Both flags accept true/false, not free-text notes. No remote image fetching.</p>
   <div className="flex flex-wrap gap-3"><button type="button" className="compose-secondary" onClick={()=>triggerFileDownload(BATCH_TEMPLATE,'article-batch-template.csv','text/csv;charset=utf-8')}>Download CSV template</button><button type="button" className="compose-secondary" disabled={busy} onClick={()=>void downloadXlsx()}>Download XLSX template</button><label className="publishing-upload">Import CSV or XLSX<input aria-label="Import article CSV or XLSX" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" disabled={busy} onChange={e=>{void read(e.target.files?.[0]);e.target.value=''}}/></label></div>
   <p className="publishing-muted">Use the template headers in one visible worksheet. XLSX supports plain text, numbers and booleans; formulas, linked cells and complex workbooks are rejected. For unsupported workbooks, export CSV UTF-8. Live Sheets connection is not available.</p>
  </div>
  {rows.length>0&&<div className="publishing-card space-y-4 mt-4"><h2>02 · Review queue</h2><p>{rows.length} rows · {selected.length} reviewed · Theme: {importTheme.name}</p>
   <ol className="space-y-3">{rows.map((row,i)=><li key={row.key} className="border rounded-lg p-3 min-w-0 break-words"><div className="flex flex-wrap items-center justify-between gap-2"><strong>Row {row.line}: {row.title}</strong><div className="flex flex-wrap gap-2"><button type="button" className="compose-secondary" aria-label={'Move row '+row.line+' up'} disabled={i===0||busy} onClick={()=>move(i,-1)}>↑ Up</button><button type="button" className="compose-secondary" aria-label={'Move row '+row.line+' down'} disabled={i===rows.length-1||busy} onClick={()=>move(i,1)}>↓ Down</button></div></div>
   {row.error?<p role="alert" className="publishing-error">{row.error} Fix the spreadsheet and import it again.</p>:<><p className="publishing-muted">{row.article?.slug}.html · Author-supplied references are not verified</p><div className="flex flex-wrap gap-3 items-center"><button type="button" className="compose-secondary" onClick={()=>setPreview(preview===row.key?'':row.key)} aria-expanded={preview===row.key}>{preview===row.key?'Hide preview':'Preview row '+row.line}</button><label className="publishing-check"><input type="checkbox" disabled={busy} checked={row.reviewed} onChange={e=>replace(rows.map(r=>r.key===row.key?{...r,reviewed:e.target.checked}:r))}/> Row {row.line} reviewed</label></div>
   {preview===row.key&&row.article&&<iframe title={'Preview row '+row.line} sandbox="" referrerPolicy="no-referrer" className="w-full border rounded mt-3" style={{height:460}} srcDoc={generateArticleHtml(row.article,importTheme).replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">')}/>}</>}
   </li>)}</ol>
   <h2>03 · Save or download reviewed pages</h2><p>Only checked, valid rows are included. Saving is atomic; existing slug conflicts block the entire save. Downloads are local; nothing is published.</p><div className="flex flex-wrap gap-3"><button type="button" className="publishing-create" disabled={!selected.length||busy} onClick={()=>void run('save')}>Save reviewed drafts</button><button type="button" className="compose-secondary" disabled={!selected.length||busy} onClick={()=>void run('zip')}>Download reviewed ZIP</button></div>
  </div>}
  {error&&<p role="alert" className="publishing-error">{error}</p>}{status&&<p role="status" className="publishing-success">{status}</p>}
 </section>;
}
