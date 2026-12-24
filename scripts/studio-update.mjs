/* Explicit, local-only update staging for the official Brief to Page repository.
 * No authentication, arbitrary URLs, in-place writes, secret reads, or process termination.
 * The staged path must be activated only after the old server has stopped. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {spawn} from 'node:child_process';
import {lockSignature,writeDependencyStamp} from './launcher-support.mjs';
import {updateHttpError,updateNetworkError} from './update-diagnostics.mjs';
import {checkGitUpdate,fetchGitRelease} from './git-update-transport.mjs';

const REPO='goodbyte-studio/brief-to-page-app';
const API='https://api.github.com/repos/'+REPO;
const SHA=/^[a-f0-9]{40}$/;
const MAX=32*1024*1024;
const MAX_FILES=800,MAX_FILE=12*1024*1024;
const roots=new Set(['.env.example','.gitignore','README.md','AGENTS.md','LICENSE','LICENSE.md','bun.lock','index.html','metadata.json','package-lock.json','package.json','server.ts','start-studio.bat','setup.bat','apply-staged-update.bat','tsconfig.json','vite.config.ts']);
function sha(value){if(typeof value!=='string'||!SHA.test(value))throw Error('Invalid GitHub commit identity.');return value;}
function allowed(p){
 if(typeof p!=='string'||p.length>250||!p.split('/').every(x=>/^[A-Za-z0-9_.-]+$/.test(x)&&x!=='.'&&x!=='..'&&!/[. ]$/.test(x)&&!/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)))return false;
 if(roots.has(p))return true;
 const [dir,...parts]=p.split('/');
 if(!parts.length||parts.some(x=>x.startsWith('.')||['node_modules','data','dist','coverage','logs'].includes(x.toLowerCase())))return false;
 return ['src','scripts','tests','public','docs'].includes(dir)&&/\.(?:ts|tsx|js|jsx|mjs|cjs|css|html|json|md|txt|svg|png|jpe?g|webp|avif|ico|woff2?)$/i.test(p);
}
async function bytes(url,fetchImpl,cap,signal,archive=false){
 let target=new URL(url);
 for(let hop=0;hop<=2;hop++){
  // Only the fixed official REST and repository-specific archive paths are trusted.
  const trusted=target.protocol==='https:'&&!target.port&&!target.username&&!target.password&&!target.hash&&(!target.search||target.hostname==='api.github.com'&&/^\u002f.*\u002fgit\u002ftrees\u002f[a-f0-9]{40}$/.test(target.pathname)&&target.search==='?recursive=1')&&
   (target.hostname==='api.github.com'&&target.pathname.startsWith('/repos/'+REPO+'/')||
    archive&&target.hostname==='codeload.github.com'&&
    (target.pathname.startsWith('/'+REPO+'/zip/')||target.pathname.startsWith('/'+REPO+'/legacy.zip/')));
  if(!trusted)throw Error('Untrusted update download location.');
  const request=()=>fetchImpl(target.href,{redirect:'manual',signal,headers:{Accept:archive?'application/zip':'application/vnd.github+json','User-Agent':'Brief-to-Page-Update'}});
  let response;
  // Retry only a bounded transient failure, never a 403/429 denial or limit.
  for(let attempt=0;attempt<2;attempt++){
   try{response=await request();}catch(error){const classified=updateNetworkError(error);if(attempt===0&&classified.transient&&!signal.aborted){await new Promise(r=>setTimeout(r,300));continue;}throw classified;}
   if(response.status>=500&&response.status<=599&&attempt===0&&!signal.aborted&&!response.headers.get('retry-after')){await response.body?.cancel().catch(()=>{});await new Promise(r=>setTimeout(r,300));continue;}
   break;
  }
  if([301,302,303,307,308].includes(response.status)){
   const location=response.headers.get('location');await response.body?.cancel().catch(()=>{});if(!location||hop===2)throw Error('Invalid update redirect.');
   // For archives a redirect must retain the exact immutable SHA in its path.
   const next=new URL(location,target);
   if(archive&&next.pathname.split('/').pop()!==target.pathname.split('/').pop())throw Error('Update redirect changed the approved commit.');
   if(!archive&&next.href!==target.href)throw Error('Unexpected GitHub API redirect.');
   target=next;continue;
  }
  if(!response.ok){await response.body?.cancel().catch(()=>{});throw updateHttpError(response);}
  if(Number(response.headers.get('content-length')||0)>cap){await response.body?.cancel().catch(()=>{});throw new Error('Update response exceeds size limit.');}
  const reader=response.body?.getReader();if(!reader)throw Error('No update response body.');
  const chunks=[];let total=0;
  try{for(;;){const item=await reader.read();if(item.done)break;total+=item.value.byteLength;if(total>cap)throw new Error('Update response exceeds size limit.');chunks.push(Buffer.from(item.value));}}catch(error){throw updateNetworkError(error);}finally{await reader.cancel().catch(()=>{});}
  return Buffer.concat(chunks,total);
 }
 throw Error('Invalid update response.');
}
async function json(url,fetchImpl,signal){return JSON.parse((await bytes(url,fetchImpl,4*1024*1024,signal)).toString('utf8'));}
export async function checkStudioUpdate({currentCommit=null,fetchImpl=fetch,transport='rest',gitOptions={}}={}){
 if(currentCommit!==null)sha(currentCommit);
 const latestCommit=transport==='git'?sha(await checkGitUpdate(gitOptions)):sha((await json(API+'/commits/main',fetchImpl,AbortSignal.timeout(15000))).sha);
 return {currentCommit,latestCommit,available:currentCommit!==latestCommit,unknownVersion:currentCommit===null};
}
export async function readInstalledCommit(projectRoot){
 try{const data=JSON.parse(await fs.readFile(path.join(projectRoot,'.studio-version.json'),'utf8'));return data.repo===REPO?sha(data.commit):null;}catch{return null;}
}
export function validateUpdateTree(tree){
 if(!tree||tree.truncated!==false||!Array.isArray(tree.tree)||tree.tree.length>MAX_FILES)throw Error('Incomplete or excessive GitHub source tree.');
 const files=new Map(),keys=new Set();let size=0;
 for(const item of tree.tree){
  if(item.type==='tree'&&item.mode==='040000'){
   if(typeof item.path!=='string'||!allowed(item.path+'/probe.ts'))throw Error('Unexpected source directory.');
   continue;
  }
  if(item.type!=='blob'||!['100644','100755'].includes(item.mode)||!allowed(item.path)||!SHA.test(item.sha)||!Number.isSafeInteger(item.size)||item.size<0||item.size>MAX_FILE)throw Error('Unexpected, unsafe or oversized source entry.');
  const key=item.path.toLowerCase();if(keys.has(key))throw Error('Duplicate source path.');keys.add(key);size+=item.size;if(size>MAX)throw Error('Source tree exceeds size limit.');
  files.set(item.path,{sha:item.sha,size:item.size});
 }
 for(const must of ['package.json','package-lock.json','server.ts','scripts/launch-local.mjs','start-studio.bat','src/App.tsx','index.html'])if(!files.has(must))throw Error('Update is missing required studio files.');
 return files;
}
function blobHash(data){return createHash('sha1').update(Buffer.from('blob '+data.length+'\0')).update(data).digest('hex');}
function signature(b,offset,expected){if(offset<0||offset+4>b.length||b.readUInt32LE(offset)!==expected)throw Error('Invalid ZIP structure.');}
export function verifyUpdateArchive(archive,commit,manifest){
 sha(commit);
 if(!Buffer.isBuffer(archive)||archive.length>MAX||archive.length<22)throw Error('Invalid archive size.');
 // Locate the standard EOCD; ZIP64 and split archives are not supported.
 let end=-1;for(let i=archive.length-22;i>=Math.max(0,archive.length-65557);i--){if(archive.readUInt32LE(i)===0x06054b50&&i+22+archive.readUInt16LE(i+20)===archive.length){end=i;break;}}
 if(end<0||archive.readUInt16LE(end+4)!==0||archive.readUInt16LE(end+6)!==0)throw Error('Invalid/split ZIP archive.');
 const count=archive.readUInt16LE(end+10),cdSize=archive.readUInt32LE(end+12),cdStart=archive.readUInt32LE(end+16);
 if(count!==archive.readUInt16LE(end+8)||count>MAX_FILES||cdStart+cdSize!==end)throw Error('Invalid ZIP directory bounds.');
 const prefix='brief-to-page-app-'+commit+'/';const output=new Map(),seen=new Set();let at=cdStart,total=0;
 for(let i=0;i<count;i++){
  signature(archive,at,0x02014b50);if(at+46>cdStart+cdSize)throw Error('Invalid ZIP entry.');
  const flags=archive.readUInt16LE(at+8),method=archive.readUInt16LE(at+10),compressed=archive.readUInt32LE(at+20),size=archive.readUInt32LE(at+24),n=archive.readUInt16LE(at+28),extra=archive.readUInt16LE(at+30),comment=archive.readUInt16LE(at+32),disk=archive.readUInt16LE(at+34),attrs=archive.readUInt32LE(at+38),offset=archive.readUInt32LE(at+42);
  if(!n||at+46+n+extra+comment>end||disk||flags&1||![0,8].includes(method)||size>MAX_FILE||compressed>MAX)throw Error('Unsupported or unsafe ZIP entry.');
  const name=archive.subarray(at+46,at+46+n).toString('utf8');at+=46+n+extra+comment;
  const kind=(attrs>>>16)&0xf000;
  if(!name.startsWith(prefix)||name.includes('\\')||kind===0xa000||![0,0x4000,0x8000].includes(kind))throw Error('Wrong commit folder or unsupported ZIP entry.');
  const rel=name.slice(prefix.length),key=rel.toLowerCase();if(seen.has(key))throw Error('Duplicate ZIP path.');seen.add(key);
  if(name.endsWith('/')){
   if(size!==0||kind===0x8000||rel&&![...manifest.keys()].some(p=>p.startsWith(rel)))throw Error('Unexpected ZIP directory.');
   continue;
  }
  const entry=manifest.get(rel);if(!allowed(rel)||!entry||entry.size!==size||kind===0x4000)throw Error('ZIP file is not in the approved Git tree.');
  signature(archive,offset,0x04034b50);if(offset+30>cdStart)throw Error('Invalid ZIP local entry.');
  const ln=archive.readUInt16LE(offset+26),lx=archive.readUInt16LE(offset+28),start=offset+30+ln+lx;
  if(start+compressed>cdStart||archive.readUInt16LE(offset+8)!==method||archive.readUInt16LE(offset+6)!==flags||archive.subarray(offset+30,offset+30+ln).toString('utf8')!==name)throw Error('ZIP local/central entry mismatch.');
  const packed=archive.subarray(start,start+compressed);
  const content=method===0?Buffer.from(packed):inflateRawSync(packed,{maxOutputLength:Math.max(1,size)});
  if(content.length!==size||blobHash(content)!==entry.sha)throw Error('Git blob integrity verification failed.');
  total+=size;if(total>MAX)throw Error('Update exceeds expanded size cap.');output.set(rel,content);
 }
 if(at!==end||output.size!==manifest.size)throw Error('Archive does not match complete Git tree.');
 return output;
}
function checkManifest(files){
 let pkg,lock;try{pkg=JSON.parse(files.get('package.json').toString('utf8'));lock=JSON.parse(files.get('package-lock.json').toString('utf8'));}catch{throw Error('Invalid package manifest.');}
 if(pkg.name!=='brief-to-page'||lock.name!==pkg.name||!lock.packages?.['']||!['lint','test','build'].every(x=>typeof pkg.scripts?.[x]==='string'))throw Error('Update package identity or required verification commands missing.');
}
async function npmPath(){
 for(const p of [path.join(path.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js'),path.resolve(path.dirname(process.execPath),'../lib/node_modules/npm/bin/npm-cli.js'),path.resolve(path.dirname(process.execPath),'../node_modules/npm/bin/npm-cli.js')]){
  try{await fs.access(p);return p;}catch{/* next */}
 }
 throw Error('npm executable unavailable; install a supported Node.js release.');
}
async function runNpm(dir,npm,args){
 // Never pass AI API keys or inherited arbitrary npm configuration to the verification child.
 const env={};
 for(const k of ['PATH','Path','SYSTEMROOT','SystemRoot','WINDIR','TEMP','TMP','TMPDIR','USERPROFILE','HOME','APPDATA','LOCALAPPDATA','HTTPS_PROXY','HTTP_PROXY','NO_PROXY','https_proxy','http_proxy','no_proxy'])if(process.env[k])env[k]=process.env[k];
 env.npm_config_userconfig=path.join(dir,'.studio-empty-npmrc');
 await new Promise((resolve,reject)=>{
  const child=spawn(process.execPath,[npm,...args],{cwd:dir,env,stdio:'ignore',shell:false,windowsHide:true});
  const timer=setTimeout(()=>{child.kill();reject(Error('Update verification timed out.'));},300000);
  child.once('error',()=>{clearTimeout(timer);reject(Error('Could not start update verification.'));});
  child.once('exit',code=>{clearTimeout(timer);code===0?resolve():reject(Error('Update dependency install or verification failed: '+args.slice(0,2).join(' ')));});
 });
}
async function verifyStage(dir){
 const npm=await npmPath();await fs.writeFile(path.join(dir,'.studio-empty-npmrc'),'',{flag:'wx',mode:0o600});
 try{
  await runNpm(dir,npm,['ci','--ignore-scripts','--legacy-peer-deps','--no-audit','--no-fund']);
  for(const script of ['lint','test','build'])await runNpm(dir,npm,['run',script]);
  writeDependencyStamp(dir,lockSignature(dir));
 }finally{await fs.unlink(path.join(dir,'.studio-empty-npmrc')).catch(()=>{});}
}
/** Recheck the verified stage manifest before activation, without accessing user data. */
export async function verifyStagedSource(stageDir,commit){
 sha(commit);
 const markerPath=path.join(stageDir,'.studio-update-manifest.json');
 const stat=await fs.lstat(markerPath);
 if(!stat.isFile()||stat.isSymbolicLink()||stat.size>1024*1024)throw Error('Staged source manifest is invalid.');
 const manifest=JSON.parse(await fs.readFile(markerPath,'utf8'));
 if(manifest.repo!==REPO||manifest.commit!==commit)throw Error('Staged source manifest identity mismatch.');
 const expected=validateUpdateTree({truncated:false,tree:manifest.entries});
 const directories=new Set();
 for(const rel of expected.keys()){
  const parts=rel.split('/');parts.pop();while(parts.length){directories.add(parts.join('/'));parts.pop();}
 }
 async function walk(dir,relative=''){
  for(const name of await fs.readdir(dir)){
   const rel=relative?relative+'/'+name:name;
   if(!relative&&['node_modules','dist','.studio-version.json','.studio-update-manifest.json'].includes(name))continue;
   const file=path.join(dir,name),st=await fs.lstat(file);
   if(st.isSymbolicLink())throw Error('Staged source was modified.');
   if(st.isDirectory()){if(!directories.has(rel))throw Error('Unexpected staged source directory.');await walk(file,rel);continue;}
   const entry=expected.get(rel);if(!st.isFile()||!entry||st.size!==entry.size)throw Error('Staged source was modified.');
   const payload=await fs.readFile(file);
   if(createHash('sha1').update('blob '+payload.length+'\0').update(payload).digest('hex')!==entry.sha)throw Error('Staged source was modified.');
   expected.delete(rel);
  }
 }
 await walk(stageDir);
 if(expected.size)throw Error('Staged source is incomplete.');
 return true;
}
/** Stage independently; old files never overwritten, including on verification failure.
 * The caller must explicitly approve the exact SHA before calling this. */
/** An unmarked source ZIP can become managed only if every tracked byte
 * matches the exact current official commit. No untracked file is read. */
export async function adoptCurrentSource({projectRoot,commit,fetchImpl=fetch,transport='rest',gitOptions={}}){
 sha(commit);const root=await fs.realpath(projectRoot);
 for(const name of ['.studio-version.json','.studio-update-manifest.json']){try{await fs.lstat(path.join(root,name));return false;}catch(e){if(e.code!=='ENOENT')throw e;}}
 const signal=AbortSignal.timeout(20000);
 const tree=transport==='git'?(await fetchGitRelease(commit,gitOptions)).tree:await fetchRestTree(commit,fetchImpl,signal);
 const manifest=validateUpdateTree(tree);
 for(const [rel,entry] of manifest){
  let file=root;const parts=rel.split('/');
  try{for(const [i,part] of parts.entries()){file=path.join(file,part);const stat=await fs.lstat(file);if(stat.isSymbolicLink()||i<parts.length-1&&!stat.isDirectory()||i===parts.length-1&&(!stat.isFile()||stat.size!==entry.size))return false;}
   const content=await fs.readFile(file);if(createHash('sha1').update('blob '+content.length+'\0').update(content).digest('hex')!==entry.sha)return false;
  }catch(e){if(e.code==='ENOENT')return false;throw e;}
 }
 const record=JSON.stringify({repo:REPO,commit,entries:[...manifest.entries()].map(([path,v])=>({path,mode:'100644',type:'blob',sha:v.sha,size:v.size}))})+'\n';
 const versionPath=path.join(root,'.studio-version.json'),manifestPath=path.join(root,'.studio-update-manifest.json');
 await fs.writeFile(manifestPath,record,{flag:'wx',mode:0o600});
 try{await fs.writeFile(versionPath,JSON.stringify({repo:REPO,commit})+'\n',{flag:'wx',mode:0o600});}catch(e){await fs.unlink(manifestPath).catch(()=>{});throw e;}
 return true;
}
async function fetchRestTree(commit,fetchImpl,signal){const details=await json(API+'/commits/'+commit,fetchImpl,signal);if(details.sha!==commit)throw Error('Commit identity changed.');const treeSha=sha(details.commit?.tree?.sha),tree=await json(API+'/git/trees/'+treeSha+'?recursive=1',fetchImpl,signal);if(tree.sha!==treeSha)throw Error('GitHub source tree identity changed.');return tree;}
export async function stageStudioUpdate({projectRoot,commit,fetchImpl=fetch,verify=verifyStage,transport='rest',gitOptions={}}){
 sha(commit);const root=await fs.realpath(projectRoot);const stat=await fs.stat(root);if(!stat.isDirectory()||JSON.parse(await fs.readFile(path.join(root,'package.json'),'utf8')).name!=='brief-to-page')throw Error('Invalid studio root.');
 const signal=AbortSignal.timeout(60000);
 const release=transport==='git'?await fetchGitRelease(commit,gitOptions):null;
 const tree=release?release.tree:await fetchRestTree(commit,fetchImpl,signal);
 const manifest=validateUpdateTree(tree);
 const archive=release?release.archive:await bytes('https://codeload.github.com/'+REPO+'/zip/'+commit,fetchImpl,MAX,signal,true);
 const files=verifyUpdateArchive(archive,commit,manifest);checkManifest(files);
 // Unique sibling. The old folder is neither renamed nor copied into a candidate.
 const stageDir=await fs.mkdtemp(path.join(path.dirname(root),'.brief-to-page-stage-'+commit.slice(0,8)+'-'));
 try{
  for(const [rel,content] of files){const file=path.join(stageDir,...rel.split('/'));await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,content,{flag:'wx'});}
  await verify(stageDir);
  await fs.writeFile(path.join(stageDir,'.studio-update-manifest.json'),JSON.stringify({repo:REPO,commit,entries:[...manifest.entries()].map(([path,v])=>({path,mode:'100644',type:'blob',sha:v.sha,size:v.size}))})+'\n',{flag:'wx',mode:0o600});
  await verifyStagedSource(stageDir,commit);
  await fs.writeFile(path.join(stageDir,'.studio-version.json'),JSON.stringify({repo:REPO,commit})+'\n',{flag:'wx',mode:0o600});
  return {commit,stageDir,ready:true};
 }catch(error){
  // Retain failed candidate without a ready version marker, never remove or touch the installed root.
  await fs.writeFile(path.join(stageDir,'.studio-update-failed'),'Update was not activated. The existing installation is unchanged.\n',{flag:'wx',mode:0o600}).catch(()=>{});
  throw error;
 }
}
