import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {updateHttpError,updateNetworkError,safeUpdateFailure,readUpdateCheckCache,writeUpdateCheckCache,cachedUpdateHold} from '../scripts/update-diagnostics.mjs';
import {checkStudioUpdate,stageStudioUpdate,readInstalledCommit,validateUpdateTree,verifyUpdateArchive} from '../scripts/studio-update.mjs';
import {parseGitTree,gitAvailable} from '../scripts/git-update-transport.mjs';

const SHA='a'.repeat(40),NOW=Date.parse('2026-12-25T00:00:00Z');
test('GitHub anonymous exhaustion reports exact retry time, never retries 403/429',async()=>{
 const reset=NOW+3600000;const response=new Response('',{status:403,headers:{'X-RateLimit-Remaining':'0','X-RateLimit-Reset':String(reset/1000)}});
 const e=updateHttpError(response,NOW);assert.equal(e.code,'rate-limited');assert.equal(e.retryAt,new Date(reset).toISOString());
 assert.equal(safeUpdateFailure(e).status,429);assert.match(safeUpdateFailure(e).error,/No files changed/);
 let calls=0;await assert.rejects(checkStudioUpdate({fetchImpl:async()=>{calls++;return new Response('',{status:403,headers:{'x-ratelimit-remaining':'0','retry-after':'3600'}});}}),{code:'rate-limited'});assert.equal(calls,1);
 assert.equal(updateHttpError(new Response('',{status:403}),NOW).code,'access-denied');
 assert.equal(updateHttpError(new Response('',{status:404}),NOW).code,'not-found');
 assert.equal(updateHttpError(new Response('',{status:429,headers:{'retry-after':'120'}}),NOW).retryAt,new Date(NOW+120000).toISOString());
});
test('DNS failure is safe, transient DNS gets one bounded retry, successful check still compares exact identity',async()=>{
 let calls=0;const err=Object.assign(new Error('private provider URL or token'),{cause:{code:'ENOTFOUND'}});
 await assert.rejects(checkStudioUpdate({fetchImpl:async()=>{calls++;throw err;}}),{code:'dns'});assert.equal(calls,1);assert.doesNotMatch(safeUpdateFailure(updateNetworkError(err)).error,/token|private provider/);
 calls=0;const info=await checkStudioUpdate({currentCommit:'b'.repeat(40),fetchImpl:async()=>{if(++calls===1)throw Object.assign(new Error('temporary'),{cause:{code:'EAI_AGAIN'}});return Response.json({sha:SHA});}});
 assert.equal(info.latestCommit,SHA);assert.equal(info.available,true);assert.equal(calls,2);
 calls=0;await assert.rejects(checkStudioUpdate({fetchImpl:async()=>{calls++;return new Response('',{status:503,headers:{'retry-after':'120'}});}}),{code:'service-unavailable'});assert.equal(calls,1);
});
test('cache survives restart, strips unrelated values and blocks a subsequent request until server reset',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'b2p-update-cache-'));try{
  const data={lastKnownCommit:SHA,lastCheckedAt:new Date(NOW).toISOString(),blockedUntil:new Date(NOW+3600000).toISOString(),transport:'rest',secret:'never-store-me'};
  assert.equal(await writeUpdateCheckCache(root,data),true);const read=await readUpdateCheckCache(root);
  assert.equal(read.lastKnownCommit,SHA);assert.equal(read.blockedUntil,data.blockedUntil);assert.equal((read as any).secret,undefined);
  assert.doesNotMatch(await fs.readFile(path.join(root,'data/update-check.json'),'utf8'),/never-store-me/);
  const hold=cachedUpdateHold(read,NOW+1000);assert.equal(hold?.status,429);assert.equal(hold?.lastKnownCommit,SHA);assert.match(hold?.error||'',/Another check has not been sent/);
  assert.equal(cachedUpdateHold(read,NOW+3600001),null);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('real local Git archive and tree format match strict release verifier; no external request',async t=>{
 if(!await gitAvailable()){t.skip('Git not installed');return}
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'b2p-git-archive-'));try{
 const git=(...args:string[])=>execFileSync('git',args,{cwd:root,encoding:'buffer',maxBuffer:4*1024*1024,env:{...process.env,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'}});
 git('init','-q');for(const p of ['package.json','package-lock.json','server.ts','scripts/launch-local.mjs','start-studio.bat','src/App.tsx','index.html']){await fs.mkdir(path.dirname(path.join(root,p)),{recursive:true});await fs.writeFile(path.join(root,p),p==='package.json'?JSON.stringify({name:'brief-to-page',scripts:{lint:'test',test:'test',build:'test'}}):p==='package-lock.json'?JSON.stringify({name:'brief-to-page',packages:{'':{name:'brief-to-page'}}}):'fixture '+p);}
 git('add','.');git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','-c','commit.gpgsign=false','commit','-qm','fixture');
 const commit=git('rev-parse','HEAD').toString().trim(),treeSha=git('rev-parse','HEAD^{tree}').toString().trim();
 const tree=parseGitTree(git('ls-tree','-rlz','--full-tree',commit),treeSha);
 const archive=git('archive','--format=zip','--prefix=brief-to-page-app-'+commit+'/',commit);
 const actual=verifyUpdateArchive(archive,commit,validateUpdateTree(tree));
 assert.equal(actual.size,7);assert.equal(actual.get('server.ts')?.toString(),'fixture server.ts');
 const runner=async(args:string[])=>{
  if(args[0]==='ls-remote')return Buffer.from(commit+'\trefs/heads/main\n');
  if(args[0]==='init'||args[0]==='fetch')return Buffer.alloc(0);
  if(args[0]==='rev-parse')return Buffer.from(args.includes('FETCH_HEAD^{commit}')?commit+'\n':treeSha+'\n');
  if(args[0]==='ls-tree')return git('ls-tree','-rlz','--full-tree',commit);
  if(args[0]==='archive')return archive;
  throw Error('Unexpected Git command');
 };
 const noRest=async()=>{throw Error('REST transport must not be used');};
 const info=await checkStudioUpdate({currentCommit:'b'.repeat(40),transport:'git',gitOptions:{runner},fetchImpl:noRest});
 assert.equal(info.latestCommit,commit);
 await assert.rejects(checkStudioUpdate({transport:'git',gitOptions:{runner:async()=>{throw Object.assign(Error('refused'),{code:'GIT_ACCESS_DENIED'});}},fetchImpl:noRest}),{code:'GIT_ACCESS_DENIED'});
 const staged=await stageStudioUpdate({projectRoot:root,commit,transport:'git',gitOptions:{runner},fetchImpl:noRest,verify:async()=>{}});
 try{assert.equal(await readInstalledCommit(staged.stageDir),commit);assert.equal(await fs.readFile(path.join(staged.stageDir,'server.ts'),'utf8'),'fixture server.ts');}finally{await fs.rm(staged.stageDir,{recursive:true,force:true});}
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
