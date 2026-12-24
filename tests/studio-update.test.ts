import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {deflateRawSync} from 'node:zlib';
import {checkStudioUpdate,stageStudioUpdate,adoptCurrentSource,validateUpdateTree,verifyUpdateArchive,verifyStagedSource,readInstalledCommit} from '../scripts/studio-update.mjs';
const commit='a'.repeat(40),treeSha='b'.repeat(40),old='c'.repeat(40),prefix='brief-to-page-app-'+commit+'/';
const files={
 'package.json':JSON.stringify({name:'brief-to-page',scripts:{lint:'test',test:'test',build:'test'}}),
 'package-lock.json':JSON.stringify({name:'brief-to-page',packages:{'':{name:'brief-to-page'}}}),
 'server.ts':'export {}','scripts/launch-local.mjs':'export {}','start-studio.bat':'@echo off','src/App.tsx':'export {}','index.html':'<html></html>',
};
const entry=(p:string,v:string)=>({path:p,mode:'100644',type:'blob',size:Buffer.byteLength(v),sha:createHash('sha1').update('blob '+Buffer.byteLength(v)+'\0').update(v).digest('hex')});
const tree={sha:treeSha,truncated:false,tree:Object.entries(files).map(([p,v])=>entry(p,v))};
const archive=async(extra?:[string,string],overwrite?:string)=>{
 // Minimal standards-compliant single-disk DEFLATE ZIP, no third-party library required.
 const entries=Object.entries(files).map(([p,v])=>[prefix+p,p==='server.ts'&&overwrite!==undefined?overwrite:v]);if(extra)entries.push(extra);
 const locals:Buffer[]=[],centrals:Buffer[]=[];let offset=0;
 for(const [p,v] of entries){const name=Buffer.from(p),raw=Buffer.from(v),packed=deflateRawSync(raw);let crc=0xffffffff;for(const byte of raw){crc^=byte;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}crc=(crc^0xffffffff)>>>0;
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(raw.length,22);local.writeUInt16LE(name.length,26);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(0x0314,4);central.writeUInt16LE(20,6);central.writeUInt16LE(8,10);central.writeUInt32LE(crc,16);central.writeUInt32LE(packed.length,20);central.writeUInt32LE(raw.length,24);central.writeUInt16LE(name.length,28);central.writeUInt32LE(0x81a40000,38);central.writeUInt32LE(offset,42);
  const entry=Buffer.concat([local,name,packed]);locals.push(entry);centrals.push(Buffer.concat([central,name]));offset+=entry.length;
 }
 const cd=Buffer.concat(centrals),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...locals,cd,end]);
};
const response=(v:unknown)=>new Response(JSON.stringify(v),{headers:{'Content-Type':'application/json'}});
test('checks immutable latest commit; no auth or download',async()=>{
 const seen:string[]=[];const mocked=async(url:string,opts:any)=>{seen.push(url);assert.equal(opts.redirect,'manual');assert.equal(opts.headers.Authorization,undefined);return response({sha:commit});};
 assert.deepEqual(await checkStudioUpdate({currentCommit:old,fetchImpl:mocked}),{currentCommit:old,latestCommit:commit,available:true,unknownVersion:false});
 assert.equal((await checkStudioUpdate({currentCommit:commit,fetchImpl:mocked})).available,false);
 assert.equal((await checkStudioUpdate({fetchImpl:mocked})).unknownVersion,true);
 assert.ok(seen.every(u=>u==='https://api.github.com/repos/goodbyte-studio/brief-to-page-app/commits/main'));
 await assert.rejects(()=>checkStudioUpdate({currentCommit:'abc',fetchImpl:mocked}),/Invalid/);
});
test('rejects incomplete, symlink, secret, unsafe, duplicate, oversized git entries',()=>{
 assert.throws(()=>validateUpdateTree({...tree,truncated:true}),/Incomplete/);
 for(const bad of [{...entry('.env','secret')},{...entry('src/../evil.ts','x')},{...entry('src/NUL.ts','x')},{...entry('src/ok.ts','x'),mode:'120000'},{...entry('src/ok.ts','x'),size:999999999},{...entry('SRC/App.tsx','x')}]){
  assert.throws(()=>validateUpdateTree({...tree,tree:[...tree.tree,bad]}));
 }
});
test('verifies pinned archive and rejects extra paths/hash changes',async()=>{
 const manifest=validateUpdateTree(tree);
 const goodBytes=await archive();const good=verifyUpdateArchive(goodBytes,commit,manifest);
 assert.equal(good.get('server.ts')?.toString(),files['server.ts']);
 assert.throws(()=>verifyUpdateArchive(goodBytes,old,manifest)); // malformed prefix
});
test('rejects traversals/extras and exact-sized tampered blob',async()=>{
 const manifest=validateUpdateTree(tree);
 for(const p of ['../../escape.ts',prefix+'private.json',prefix+'src/../escape.ts']){
  const contents=await archive([p,'payload']);assert.throws(()=>verifyUpdateArchive(contents,commit,manifest));
 }
 const changed=await archive(undefined,'abcdefghi');assert.throws(()=>verifyUpdateArchive(changed,commit,manifest),/integrity/);
});
test('successful staged update leaves old source/data untouched; failed verify no ready version',async()=>{
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'brief-update-test-')),root=path.join(parent,'old');
 try{
  await fs.mkdir(root);await fs.writeFile(path.join(root,'package.json'),files['package.json']);await fs.writeFile(path.join(root,'.env'),'secret-on-old-only');await fs.mkdir(path.join(root,'data'));await fs.writeFile(path.join(root,'data','keep'),'draft');
  const zip=await archive();
  const mocked=async(url:string)=>{
   if(url.endsWith('/commits/'+commit))return response({sha:commit,commit:{tree:{sha:treeSha}}});
   if(url.endsWith('/git/trees/'+treeSha+'?recursive=1'))return response(tree);
   if(url==='https://codeload.github.com/goodbyte-studio/brief-to-page-app/zip/'+commit)return new Response(new Uint8Array(zip));
   throw Error('Unexpected request');
  };
  const result=await stageStudioUpdate({projectRoot:root,commit,fetchImpl:mocked,verify:async(dir:string)=>{
   assert.equal(await fs.readFile(path.join(dir,'server.ts'),'utf8'),files['server.ts']);
   await assert.rejects(()=>fs.access(path.join(dir,'.env')));
  }});
  assert.equal(result.ready,true);assert.equal(await readInstalledCommit(result.stageDir),commit);
  assert.equal(await verifyStagedSource(result.stageDir,commit),true);
  await fs.writeFile(path.join(result.stageDir,'server.ts'),'tampered');await assert.rejects(verifyStagedSource(result.stageDir,commit),/modified/);
  await fs.writeFile(path.join(result.stageDir,'server.ts'),files['server.ts']);await fs.writeFile(path.join(result.stageDir,'src/extra.ts'),'extra');await assert.rejects(verifyStagedSource(result.stageDir,commit),/modified/);await fs.unlink(path.join(result.stageDir,'src/extra.ts'));
  assert.equal(await verifyStagedSource(result.stageDir,commit),true);
  assert.equal(await fs.readFile(path.join(root,'.env'),'utf8'),'secret-on-old-only');assert.equal(await fs.readFile(path.join(root,'data','keep'),'utf8'),'draft');
  await assert.rejects(()=>stageStudioUpdate({projectRoot:root,commit,fetchImpl:mocked,verify:async()=>{throw Error('build failed');}}),/build failed/);
  const dirs=await fs.readdir(parent);const failure=dirs.filter(x=>x.startsWith('.brief-to-page-stage-')&&path.join(parent,x)!==result.stageDir);
  assert.equal(failure.length,1);assert.equal(await readInstalledCommit(path.join(parent,failure[0])),null);assert.equal(await fs.readFile(path.join(root,'data','keep'),'utf8'),'draft');
 }finally{await fs.rm(parent,{recursive:true,force:true});}
});
test('blocks untrusted network redirect before download',async()=>{
 let calls=0;await assert.rejects(()=>checkStudioUpdate({fetchImpl:async()=>{calls++;return new Response(null,{status:302,headers:{Location:'https://evil.example/steal'}});}}),/redirect/);assert.equal(calls,1);
});

test('raw source baseline adoption requires every exact official tracked byte and preserves untracked data',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'brief-adopt-test-'));try{
  for(const [rel,content] of Object.entries(files)){await fs.mkdir(path.dirname(path.join(root,rel)),{recursive:true});await fs.writeFile(path.join(root,rel),content);}
  await fs.writeFile(path.join(root,'.env'),'unchanged private setting');await fs.writeFile(path.join(root,'custom.txt'),'custom');
  const mocked=async(url:string)=>url.endsWith('/commits/'+commit)?response({sha:commit,commit:{tree:{sha:treeSha}}}):response(tree);
  await fs.writeFile(path.join(root,'server.ts'),'locally modified');assert.equal(await adoptCurrentSource({projectRoot:root,commit,fetchImpl:mocked}),false);assert.equal(await readInstalledCommit(root),null);
  await fs.writeFile(path.join(root,'server.ts'),files['server.ts']);assert.equal(await adoptCurrentSource({projectRoot:root,commit,fetchImpl:mocked}),true);assert.equal(await readInstalledCommit(root),commit);assert.equal(await fs.readFile(path.join(root,'.env'),'utf8'),'unchanged private setting');assert.equal(await fs.readFile(path.join(root,'custom.txt'),'utf8'),'custom');
  assert.equal(await adoptCurrentSource({projectRoot:root,commit,fetchImpl:mocked}),false);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
