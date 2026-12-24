import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {createHash} from 'node:crypto';
import {transactionalUpdate,verifyUpdateBaseline,reserveLocalPort} from '../scripts/transactional-update.mjs';

const old='a'.repeat(40),next='b'.repeat(40),repo='goodbyte-studio/brief-to-page-app';
const source=(release:string)=>({'package.json':JSON.stringify({name:'brief-to-page'}),'package-lock.json':JSON.stringify({name:'brief-to-page'}),'server.ts':'server '+release,'scripts/launch-local.mjs':'launcher '+release,'start-studio.bat':'start','src/App.tsx':'app '+release,'index.html':'<html>'+release+'</html>',...(release==='old'?{'src/retire.ts':'retired'}:{'src/new.ts':'new'})});
async function createRelease(root:string,commit:string,release:string){
 await fs.mkdir(root);
 const files=source(release);
 const entries=[];
 for(const [rel,content] of Object.entries(files)){const name=path.join(root,...rel.split('/'));await fs.mkdir(path.dirname(name),{recursive:true});await fs.writeFile(name,content);const bytes=Buffer.from(content);entries.push({path:rel,mode:'100644',type:'blob',size:bytes.length,sha:createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')});}
 await fs.writeFile(path.join(root,'.studio-version.json'),JSON.stringify({repo,commit}));
 await fs.writeFile(path.join(root,'.studio-update-manifest.json'),JSON.stringify({repo,commit,entries}));
 for(const dir of ['node_modules','dist']){await fs.mkdir(path.join(root,dir));await fs.writeFile(path.join(root,dir,'generated'),release);}
}
async function fixture(fn:(f:{parent:string;root:string;stage:string;args:any;starts:string[];stops:any[];reservations:string[]})=>Promise<void>){
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'brief-transaction-'));
 const root=path.join(parent,'current app'),stage=path.join(parent,'.brief-to-page-stage-bbbbbbbb-fixture');
 try{
  await createRelease(root,old,'old');await createRelease(stage,next,'new');
  await fs.writeFile(path.join(root,'.env'),'private test key');await fs.mkdir(path.join(root,'data'));await fs.writeFile(path.join(root,'data','draft'),'draft unchanged');await fs.mkdir(path.join(root,'logs'));await fs.writeFile(path.join(root,'logs','keep'),'log unchanged');await fs.writeFile(path.join(root,'src','custom.ts'),'user untracked');
  await fs.writeFile(path.join(root,'data','staged-update.json'),JSON.stringify({commit:next,stageDir:stage,port:3000}));
  const starts:string[]=[],stops:any[]=[],reservations:string[]=[];
  const args={projectRoot:root,stageDir:stage,commit:next,port:3000,
   reservePort:async(port:number)=>{assert.equal(port,3000);reservations.push('hold');return async()=>{reservations.push('release');};},
   start:async(r:string,p:number,n:string)=>{assert.equal(r,root);assert.equal(p,3000);assert.match(n,/^[a-f0-9]{48}$/);const v=await fs.readFile(path.join(r,'server.ts'),'utf8');starts.push(v);return {kind:v,unref(){}};},
   waitReady:async(c:any,p:number,n:string)=>{assert.equal(c.kind,'server new');assert.equal(p,3000);assert.match(n,/^[a-f0-9]{48}$/);return true;},
   stop:async(c:any)=>{stops.push(c.kind);return true;}};
  await fn({parent,root,stage,args,starts,stops,reservations});
 }finally{await fs.rm(parent,{recursive:true,force:true});}
}
test('same path and port update succeeds, removes only managed retired file, preserves user data and untracked source',async()=>fixture(async({parent,root,stage,args,starts,reservations})=>{
 assert.ok((await verifyUpdateBaseline(root)).has('src/App.tsx'));
 const result=await transactionalUpdate(args);
 assert.equal(result.projectRoot,root);assert.equal(result.port,3000);assert.equal(result.commit,next);
 assert.deepEqual(starts,['server new']);assert.deepEqual(reservations,['hold','release']);
 assert.equal(await fs.readFile(path.join(root,'server.ts'),'utf8'),'server new');
 assert.equal(await fs.readFile(path.join(root,'node_modules','generated'),'utf8'),'new');
 assert.equal(await fs.readFile(path.join(root,'.env'),'utf8'),'private test key');
 assert.equal(await fs.readFile(path.join(root,'data','draft'),'utf8'),'draft unchanged');
 assert.equal(await fs.readFile(path.join(root,'logs','keep'),'utf8'),'log unchanged');
 assert.equal(await fs.readFile(path.join(root,'src','custom.ts'),'utf8'),'user untracked');
 await assert.rejects(fs.access(path.join(root,'src','retire.ts')));
 await assert.rejects(fs.access(path.join(root,'data','staged-update.json')));
 await assert.rejects(fs.access(stage));assert.deepEqual(await fs.readdir(parent),['current app']);
}));
test('unknown or modified baseline refuses before moving any source',async()=>fixture(async({root,args,starts})=>{
 await fs.writeFile(path.join(root,'server.ts'),'local custom edit');
 await assert.rejects(()=>transactionalUpdate(args),/local changes/);
 assert.equal(await fs.readFile(path.join(root,'server.ts'),'utf8'),'local custom edit');assert.deepEqual(starts,[]);
 await fs.unlink(path.join(root,'.studio-version.json'));
 await assert.rejects(()=>transactionalUpdate(args),/No verified installation baseline/);
}));
test('untracked collision leaves user file and original source unchanged',async()=>fixture(async({root,args,starts})=>{
 await fs.writeFile(path.join(root,'src','new.ts'),'my unrelated file');
 await assert.rejects(()=>transactionalUpdate(args),/unmanaged local file/);
 assert.equal(await fs.readFile(path.join(root,'src','new.ts'),'utf8'),'my unrelated file');
 assert.equal(await fs.readFile(path.join(root,'server.ts'),'utf8'),'server old');assert.deepEqual(starts,[]);
}));
test('occupied port fails safely before any move',async()=>fixture(async({root,args,starts})=>{
 args.reservePort=async()=>{throw Error('occupied');};
 await assert.rejects(()=>transactionalUpdate(args),/occupied/);
 assert.equal(await fs.readFile(path.join(root,'server.ts'),'utf8'),'server old');assert.deepEqual(starts,[]);
 await assert.rejects(fs.access(path.join(root,'.studio-update.lock')));
}));
test('readiness failure stops only spawned child and restores old source and deps with same port',async()=>fixture(async({root,args,starts,stops,reservations})=>{
 args.waitReady=async()=>false;
 await assert.rejects(()=>transactionalUpdate(args),/Previous source and dependencies restored/);
 assert.deepEqual(stops,['server new']);assert.deepEqual(starts,['server new','server old']);
 assert.deepEqual(reservations,['hold','release','hold','release']);
 assert.equal(await fs.readFile(path.join(root,'server.ts'),'utf8'),'server old');
 assert.equal(await fs.readFile(path.join(root,'dist','generated'),'utf8'),'old');
 assert.equal(await fs.readFile(path.join(root,'.env'),'utf8'),'private test key');
 assert.ok((await verifyUpdateBaseline(root)).has('src/retire.ts'));
 await assert.rejects(fs.access(path.join(root,'src','new.ts')));
}));
test('Windows-style rename failure mid-transaction rolls back without deleting user files',async()=>fixture(async({root,args,starts})=>{
 let failed=false;
 args.rename=async(a:string,b:string)=>{if(!failed&&a.includes('.brief-to-page-stage-')&&a.endsWith('server.ts')){failed=true;throw Object.assign(Error('locked'),{code:'EPERM'});}return fs.rename(a,b);};
 await assert.rejects(()=>transactionalUpdate(args),/Previous source and dependencies restored/);
 assert.equal(await fs.readFile(path.join(root,'server.ts'),'utf8'),'server old');
 assert.equal(await fs.readFile(path.join(root,'data','draft'),'utf8'),'draft unchanged');
 assert.deepEqual(starts,['server old']);
}));
test('tampered staged source rejected before touching existing files',async()=>fixture(async({root,stage,args,starts})=>{
 await fs.writeFile(path.join(stage,'src','App.tsx'),'tampered');
 await assert.rejects(()=>transactionalUpdate(args),/modified/);
 assert.equal(await fs.readFile(path.join(root,'server.ts'),'utf8'),'server old');
 assert.deepEqual(starts,[]);
}));

test('port reservation closes incoming health-poll connections and releases promptly',async()=>{
 const probe=net.createServer();await new Promise<void>((resolve,reject)=>{probe.once('error',reject);probe.listen(0,'127.0.0.1',resolve);});
 const address=probe.address();assert.ok(address&&typeof address==='object');const port=address.port;await new Promise<void>((resolve,reject)=>probe.close(e=>e?reject(e):resolve()));
 const release=await reserveLocalPort(port);const socket=net.createConnection({host:'127.0.0.1',port});socket.on('error',()=>{});
 try{await new Promise<void>((resolve,reject)=>{socket.once('connect',resolve);socket.once('error',reject);});
  let timer:ReturnType<typeof setTimeout>;try{await Promise.race([release(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('Reservation release blocked by health poll')),1500);})]);}finally{clearTimeout(timer!);}
 }finally{socket.destroy();}
});
