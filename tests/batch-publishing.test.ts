import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBatchCsv,composeBatch} from '../src/utils/batchPublishing';
import {BUILTIN_THEMES} from '../src/utils/themeEngine';
import {appendBatchDrafts,SAVED_DRAFTS_STORAGE_KEY,type StorageLike} from '../src/utils/draftsStorage';
const theme=BUILTIN_THEMES[0];
const make=(csv:string)=>{let n=0;return composeBatch(csv,theme,()=>String(++n),'2026-12-29');};
test('bounded strict CSV preserves escaped quotes and multiline content',()=>{
 assert.deepEqual(parseBatchCsv('\uFEFFtitle,article\r\n"Title","A ""quote"", and\nsecond line"\r\n'),[['title','article'],['Title','A "quote", and\nsecond line']]);
 assert.throws(()=>parseBatchCsv('title,article\n"x"y,body'),/closing/);
 assert.throws(()=>parseBatchCsv('title,article\n"x,body'),/Unclosed/);
 assert.throws(()=>parseBatchCsv('title,article\n'+Array(31).fill('x,y').join('\n')),/30/);
});
test('rows isolate errors and duplicates, image rights enforced, references preserved',()=>{
 const rows=make('title,article,slug,references\nOne,"Opening\n\n## Details\nText",first,https://example.org/reference\nTwo,Body,duplicate,\nThree,More,duplicate,\nBad,,bad,');
 assert.equal(rows[0].article?.sources?.[0].uri,'https://example.org/reference');
 assert.equal(rows[0].article?.sections[1].heading,'Details');
 assert.ok(rows.slice(1).every(r=>r.error&&!r.article));
 assert.match(make('title,article,imageDataUrl,imageAlt,imageReviewed\nOne,Body,https://example.org/i.jpg,Image,true')[0].error!,/locally supplied/);
 assert.throws(()=>make('title,title,article\nOne,Two,Body'),/headers/);
});
test('one storage write preserves current and prior drafts, conflicts/quota do not replace',()=>{
 const a=make('title,article\nOne,Body\nTwo,Second').map(r=>r.article!);
 let value:string|null=null,writes=0,fail=false;
 const storage:StorageLike={getItem:k=>k===SAVED_DRAFTS_STORAGE_KEY?value:null,setItem:(_k,v)=>{if(fail)throw Error('quota');value=v;writes++;},removeItem:()=>{}};
 const current={...a[0],id:'current',slug:'current'};
 appendBatchDrafts([a[0]],current,storage);assert.equal(writes,1);
 const saved=value;assert.throws(()=>appendBatchDrafts([a[0],a[1]],current,storage),/already/);assert.equal(value,saved);assert.equal(writes,1);
 fail=true;assert.throws(()=>appendBatchDrafts([a[1]],current,storage),/Could not save/);assert.equal(value,saved);
 fail=false;const drafts=appendBatchDrafts([a[1]],current,storage);assert.deepEqual(drafts.map(d=>d.id),['2','current','1']);assert.equal(writes,2);
});
