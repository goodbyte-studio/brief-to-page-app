/** Same-folder activation of a previously verified, explicitly approved update.
 * The launcher must have stopped its own server and released the project cwd.
 * Never auto-kill existing processes or replace untracked source files. */
import fs from 'node:fs/promises';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {readInstalledCommit,validateUpdateTree,verifyStagedSource} from './studio-update.mjs';

const REPO='goodbyte-studio/brief-to-page-app';
const VERSION='.studio-version.json',MANIFEST='.studio-update-manifest.json',LOCK='.studio-update.lock';
const validSha=s=>typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);
const exists=async p=>{try{await fs.lstat(p);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};
const digest=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
async function regular(p,max=1024*1024){const st=await fs.lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.size>max)throw Error('Invalid managed update file.');return st;}
async function manifest(root,commit){
 const f=path.join(root,MANIFEST);await regular(f);
 const raw=JSON.parse(await fs.readFile(f,'utf8'));
 if(raw.repo!==REPO||raw.commit!==commit)throw Error('Managed baseline identity does not match the installed release.');
 return validateUpdateTree({truncated:false,tree:raw.entries});
}
async function safePath(root,rel,allowMissing=false){
 const parts=rel.split('/');let target=root;
 for(let i=0;i<parts.length;i++){target=path.join(target,parts[i]);try{
  const st=await fs.lstat(target);if(st.isSymbolicLink()||(i<parts.length-1&&!st.isDirectory()))throw Error('Unsafe managed source path.');
 }catch(e){if(e.code==='ENOENT'&&allowMissing)continue;throw e;}}
 return target;
}
/** Check every previously-managed file, without reading untracked or user data. */
export async function verifyManagedBaseline(root,commit){
 if(!validSha(commit)||await readInstalledCommit(root)!==commit)throw Error('No verified installation baseline. Update cannot replace unknown local files.');
 await regular(path.join(root,VERSION));
 const files=await manifest(root,commit);
 for(const [rel,entry] of files){
  const f=await safePath(root,rel),st=await fs.lstat(f);
  if(!st.isFile()||st.isSymbolicLink()||st.size!==entry.size||digest(await fs.readFile(f))!==entry.sha)throw Error('A managed source file has local changes. No files were replaced.');
 }
 return files;
}
/** Launcher preflight before stopping the owned server. */
export async function verifyUpdateBaseline(root){const resolved=await fs.realpath(root);return verifyManagedBaseline(resolved,await readInstalledCommit(resolved));}
/** Reserve the app's exact IPv4 loopback port. Occupied means abort, never kill. */
export async function reserveLocalPort(port){
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid update port.');
 // A health poll during reservation must never retain an accepted socket.
 const server=net.createServer(socket=>socket.destroy());
 return new Promise((resolve,reject)=>{
  server.once('error',()=>reject(Error('Studio port still occupied. Existing installation untouched.')));
  server.once('listening',()=>resolve(()=>new Promise((done,fail)=>server.close(e=>e?fail(e):done()))));
  server.listen({host:'127.0.0.1',port,exclusive:true});
 });
}
function launch(root,port,nonce){
 // Server only, not a shell/launcher which could launch unrelated processes.
 const child=spawn(process.execPath,['--import','tsx',path.join(root,'server.ts'),'--production'],{
  cwd:root,env:{...process.env,PORT:String(port),HOST:'127.0.0.1',BRIEF_REQUIRE_PORT:'1',BRIEF_UPDATE_NONCE:nonce},
  stdio:'ignore',shell:false,windowsHide:true,detached:true
 });
 child.on('error',()=>{});return child;
}
async function readiness(child,port,nonce,timeoutMs=60000){
 const end=Date.now()+Math.min(60000,Math.max(1000,timeoutMs));
 while(Date.now()<end){
  if(!child.pid||child.exitCode!==null||child.signalCode!==null)return false;
  try{
   const r=await fetch('http://127.0.0.1:'+port+'/api/health',{signal:AbortSignal.timeout(1000),redirect:'error'});
   if(r.ok){const data=await r.json();if(data.status==='ok'&&data.updateNonce===nonce)return true;}
  }catch{/* server starting */}
  await new Promise(r=>setTimeout(r,250));
 }
 return false;
}
async function stopOwned(child){
 if(!child||child.exitCode!==null||child.signalCode!==null||!child.pid)return true;
 return new Promise(resolve=>{
  const timer=setTimeout(()=>resolve(false),10000);
  child.once('exit',()=>{clearTimeout(timer);resolve(true);});
  try{child.kill('SIGTERM');}catch{clearTimeout(timer);resolve(false);}
 });
}
async function verifyGenerated(stage,root){
 // node_modules and dist are generated, not user content. Root links are refused.
 for(const name of ['node_modules','dist']){
  const a=path.join(stage,name),s=await fs.lstat(a);if(!s.isDirectory()||s.isSymbolicLink())throw Error('Verified generated files unavailable.');
  const b=path.join(root,name);if(await exists(b)){const st=await fs.lstat(b);if(!st.isDirectory()||st.isSymbolicLink())throw Error('Generated folder is not a normal local directory.');}
 }
}
/** Same project root, same loopback port. Caller must launch this outside the old cwd.
 * Test hooks are only passed by the trusted local caller, never from browser input. */
export async function transactionalUpdate({projectRoot,stageDir,commit,port,reservePort=reserveLocalPort,
 verifyStage=verifyStagedSource,verifyBaseline=verifyManagedBaseline,start=launch,waitReady=readiness,stop=stopOwned,
 timeoutMs=60000,rename=fs.rename}){
 if(!validSha(commit)||!Number.isInteger(port)||port<1024||port>65535)throw Error('Invalid staged update identity.');
 const root=await fs.realpath(projectRoot),stage=await fs.realpath(stageDir);
 if(root===stage||path.dirname(root)!==path.dirname(stage)||!path.basename(stage).startsWith('.brief-to-page-stage-'+commit.slice(0,8)+'-')||
    path.resolve(stageDir)!==stage||await readInstalledCommit(stage)!==commit||await exists(path.join(stage,'.studio-update-failed')))throw Error('Untrusted or failed staged update.');
 const oldCommit=await readInstalledCommit(root);
 if(!validSha(oldCommit))throw Error('No verified installation baseline. Update is safely staged but cannot replace unknown local files.');
 const lockPath=path.join(root,LOCK),lock=await fs.open(lockPath,'wx',0o600).catch(()=>{throw Error('Another update or recovery is pending.');});
 let release,backup,child;const moved=[],createdDirs=[];
 const record=async item=>{if(backup)await fs.appendFile(path.join(backup,'journal.jsonl'),JSON.stringify(item)+'\n',{mode:0o600});};
 async function ensureParents(target,base){
  const relative=path.relative(base,path.dirname(target));let dir=base;
  for(const part of relative.split(path.sep).filter(Boolean)){dir=path.join(dir,part);if(!(await exists(dir))){await fs.mkdir(dir);if(base===root)createdDirs.push(dir);}else {const st=await fs.lstat(dir);if(st.isSymbolicLink()||!st.isDirectory())throw Error('Unsafe managed directory.');}}
 }
 async function move(from,to,label,base){
  await ensureParents(to,base);await record({state:'pending',label});
  await rename(from,to);moved.push({from,to,label});await record({state:'moved',label});
 }
 let verified=false,keepLock=false;
 try{
  // Reserve the port BEFORE touching any sources and keep it throughout the swap.
  release=await reservePort(port);
  const current=await verifyBaseline(root,oldCommit);
  await verifyStage(stage,commit);
  const next=await manifest(stage,commit);
  await verifyGenerated(stage,root);
  for(const rel of next.keys()){
   const dst=await safePath(root,rel,true);
   if(!current.has(rel)&&await exists(dst))throw Error('An unmanaged local file conflicts with this release. Existing installation untouched.');
  }
  // Case-insensitive conflicts even on case-sensitive hosts (Windows compatibility).
  const oldNames=new Map([...current.keys()].map(x=>[x.toLowerCase(),x]));
  for(const rel of next.keys())if(oldNames.has(rel.toLowerCase())&&oldNames.get(rel.toLowerCase())!==rel)throw Error('Managed source casing changed; manual migration required.');
  backup=await fs.mkdtemp(path.join(path.dirname(root),'.brief-to-page-rollback-'+oldCommit.slice(0,8)+'-'));
  await fs.writeFile(path.join(backup,'transaction.json'),JSON.stringify({oldCommit,commit,port})+'\n',{flag:'wx',mode:0o600});
  const oldFiles=[...current.keys(),VERSION,MANIFEST],newFiles=[...next.keys(),VERSION,MANIFEST];
  // Move only old manifest files, known version metadata, and generated dependency/build folders.
  for(const rel of [...oldFiles,'node_modules','dist']){
   const from=await safePath(root,rel,true);
   if(await exists(from))await move(from,path.join(backup,'old',...rel.split('/')),'backup:'+rel,backup);
  }
  for(const rel of [...newFiles,'node_modules','dist']){
   const from=await safePath(stage,rel);
   await move(from,path.join(root,...rel.split('/')),'install:'+rel,root);
  }
  await verifyManagedBaseline(root,commit);
  await release();release=undefined;
  const nonce=randomBytes(24).toString('hex');
  child=await start(root,port,nonce);
  if(!await waitReady(child,port,nonce,timeoutMs))throw Error('Updated server did not become ready.');
  verified=true;child?.unref?.();
  // Remove only the app's exact staged transaction marker if it still matches.
  try{const markerPath=path.join(root,'data','staged-update.json');await safePath(root,'data/staged-update.json');await regular(markerPath);const m=JSON.parse(await fs.readFile(markerPath,'utf8'));if(m.commit===commit&&m.stageDir===stageDir&&m.port===port)await fs.unlink(markerPath);}catch{/* leave unchanged */}
  return {ready:true,commit,projectRoot:root,port};
 }catch(error){
  if(child&&!(await stop(child))){keepLock=true;throw Error('Updated server could not be stopped safely. Recovery backup retained; do not restart until it is closed.');}
  if(moved.length){
   // If we released the port for startup, reacquire before rollback; never modify live files.
   if(!release){try{release=await reservePort(port);}catch{keepLock=true;throw Error('Port occupied during recovery; backup retained, no unsafe rollback attempted.');}}
   try{
    for(const item of [...moved].reverse()){
     if(await exists(item.from))throw Error('A recovery destination changed.');
     await ensureParents(item.from,item.from.startsWith(root+path.sep)?root:item.from.startsWith(stage+path.sep)?stage:backup);
     await rename(item.to,item.from);await record({state:'restored',label:item.label});
    }
    for(const dir of [...createdDirs].reverse())await fs.rmdir(dir).catch(()=>{});
    await verifyManagedBaseline(root,oldCommit);
   }catch{keepLock=true;throw Error('Update recovery incomplete. The rollback backup is retained; do not reopen until recovered.');}
   // Source is restored; launch the old version only after releasing the port.
   await release();release=undefined;
   try{const rollbackNonce=randomBytes(24).toString('hex');const old=await start(root,port,rollbackNonce);old?.unref?.();}catch{/* Old source remains usable by the ordinary launcher. */}
   throw Error('Update did not complete. Previous source and dependencies restored; reopen the original launcher if necessary.');
  }
  throw error;
 }finally{
  if(release)await release().catch(()=>{});
  await lock.close().catch(()=>{});
  if(!keepLock)await fs.unlink(lockPath).catch(()=>{});
  // Only our uniquely created, validated sibling folders; never root or user data.
  if(verified&&backup&&path.dirname(backup)===path.dirname(root)&&path.basename(backup).startsWith('.brief-to-page-rollback-')){
   await fs.rm(backup,{recursive:true,force:true}).catch(()=>{});
   if(path.dirname(stage)===path.dirname(root)&&path.basename(stage).startsWith('.brief-to-page-stage-'+commit.slice(0,8)+'-'))await fs.rm(stage,{recursive:true,force:true}).catch(()=>{});
  }
 }
}
const main=process.argv[1]&&path.resolve(process.argv[1])===path.resolve(fileURLToPath(import.meta.url));
if(main){
 const args=process.argv.slice(2),get=name=>args[args.indexOf(name)+1];
 try{
  if(args.length!==8||!['--project-root','--stage-dir','--commit','--port'].every(k=>args.includes(k)))throw Error('Invalid explicit update handoff.');
  const r=await transactionalUpdate({projectRoot:get('--project-root'),stageDir:get('--stage-dir'),commit:get('--commit'),port:Number(get('--port'))});
  console.log('[OK] Verified update active at http://localhost:'+r.port);
 }catch(error){console.error('[ERROR] '+(error?.message||'Update failed safely.'));process.exitCode=1;}
}
