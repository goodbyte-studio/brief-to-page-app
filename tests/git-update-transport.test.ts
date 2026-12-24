import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {gitAvailable,checkGitUpdate,fetchGitRelease,parseGitTree} from '../scripts/git-update-transport.mjs';
const commit='a'.repeat(40),treeSha='b'.repeat(40),blob='c'.repeat(40),URL='https://github.com/goodbyte-studio/brief-to-page-app.git';
const toBuffer=(v:string)=>Buffer.from(v,'utf8');
test('Git selection only checks installed executable, never a network call',async()=>{
 const calls:string[][]=[];let cwd='';
 assert.equal(await gitAvailable({runner:async(args:string[],options:any)=>{calls.push(args);cwd=options.cwd;return toBuffer('git version 2.51.0.windows.1\n');}}),true);
 assert.deepEqual(calls,[['--version']]);await assert.rejects(fs.access(cwd));
 assert.equal(await gitAvailable({runner:async()=>{throw Object.assign(Error('missing'),{code:'GIT_NOT_INSTALLED'});}}),false);
});
test('exact main reference from only fixed public repository',async()=>{
 let cwd='';const calls:string[][]=[];
 const result=await checkGitUpdate({runner:async(args:string[],options:any)=>{calls.push(args);cwd=options.cwd;return toBuffer(commit+'\trefs/heads/main\n');}});
 assert.equal(result,commit);assert.deepEqual(calls,[['ls-remote','--exit-code',URL,'refs/heads/main']]);await assert.rejects(fs.access(cwd));
 for(const text of [commit+'\trefs/heads/other\n','abc\trefs/heads/main\n',commit+'\trefs/heads/main\n'+commit+'\trefs/heads/main\n'])await assert.rejects(()=>checkGitUpdate({runner:async()=>toBuffer(text)}),/reference/);
});
test('official denial surfaces unchanged; no retry or fallback',async()=>{
 let count=0;await assert.rejects(()=>checkGitUpdate({runner:async()=>{count++;throw Object.assign(Error('Official access refused'),{code:'GIT_ACCESS_DENIED'});}}),{code:'GIT_ACCESS_DENIED'});assert.equal(count,1);
});
test('pinned shallow release fetch, exact commit & tree, ZIP prefix, bounded commands and cleanup',async()=>{
 const calls:string[][]=[];let cwd='';const archive=toBuffer('zip placeholder');
 const result=await fetchGitRelease(commit,{runner:async(args:string[],opts:any)=>{
  calls.push(args);cwd=opts.cwd;assert.ok(opts.timeoutMs<=60000);assert.ok(opts.maxBytes<=32*1024*1024);
  if(args[0]==='fetch')assert.ok(opts.maxDiskBytes<=64*1024*1024);
  if(args[0]==='rev-parse')return toBuffer((args[2]==='FETCH_HEAD^{commit}'?commit:treeSha)+'\n');
  if(args[0]==='ls-tree')return toBuffer('100644 blob '+blob+'       12\tsrc/App.tsx\0');
  if(args[0]==='archive')return archive;
  return Buffer.alloc(0);
 }});
 assert.deepEqual(calls,[['init','--bare','--quiet','--template='],['fetch','--quiet','--depth=1','--no-tags','--no-recurse-submodules',URL,commit],['rev-parse','--verify','FETCH_HEAD^{commit}'],['rev-parse','--verify',commit+'^{tree}'],['ls-tree','-rlz','--full-tree',commit],['archive','--format=zip','--prefix=brief-to-page-app-'+commit+'/',commit]]);
 assert.equal(result.archive,archive);assert.deepEqual(result.tree,{sha:treeSha,truncated:false,tree:[{mode:'100644',type:'blob',sha:blob,size:12,path:'src/App.tsx'}]});await assert.rejects(fs.access(cwd));
});
test('invalid or mismatched pinned SHA refuses and stops before archive',async()=>{
 let calls=0;await assert.rejects(()=>fetchGitRelease('--upload-pack=bad',{runner:async()=>{calls++;return Buffer.alloc(0);}}),/immutable/);assert.equal(calls,0);
 let cwd='';await assert.rejects(()=>fetchGitRelease(commit,{runner:async(args:string[],opts:any)=>{calls++;cwd=opts.cwd;return args[0]==='rev-parse'?toBuffer(treeSha+'\n'):Buffer.alloc(0);}}),/does not match/);assert.equal(calls,3);await assert.rejects(fs.access(cwd));
});
test('Git tree rejects symlinks, submodules, malformed, oversized entries',()=>{
 for(const row of ['120000 blob '+blob+' 8\tsrc/link.ts','160000 commit '+blob+' -\tsrc/submodule','100644 blob '+blob+' 99999999\tsrc/big.ts','100644 blob '+blob+' 12\tsrc/file.ts\nunsafe','totally invalid']){
  assert.throws(()=>parseGitTree(toBuffer(row+'\0'),treeSha));
 }
 assert.throws(()=>parseGitTree(toBuffer('100644 blob '+blob+' 12\tsrc/file.ts'),treeSha),/listing/);
});
