/** Official public Git smart-HTTPS transport selected before trying REST.
 * Never call this as a retry after GitHub rejects or rate-limits a request.
 * No checkout, credentials, user config, redirects, shell or arbitrary repository. */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';

const URL='https://github.com/goodbyte-studio/brief-to-page-app.git';
const SHA=/^[a-f0-9]{40}$/;
const MAX_ARCHIVE=32*1024*1024,MAX_GIT_DISK=64*1024*1024;
const GIT_CONFIG=['--no-optional-locks','--no-replace-objects','-c','credential.helper=','-c','core.askPass=','-c','protocol.allow=never','-c','protocol.https.allow=always','-c','http.followRedirects=false','-c','http.sslVerify=true','-c','fetch.fsckObjects=true','-c','transfer.fsckObjects=true','-c','core.autocrlf=false','-c','gc.auto=0','-c','maintenance.auto=false','-c','submodule.recurse=false'];
const fail=(code,message)=>Object.assign(new Error(message),{code});
function exactSha(s){if(typeof s!=='string'||!SHA.test(s))throw fail('GIT_INVALID_SHA','Invalid immutable Git commit.');return s;}
function envFor(cwd){
 const env={};
 for(const key of ['PATH','Path','SystemRoot','SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','PATHEXT'])if(process.env[key])env[key]=process.env[key];
 // Isolated home prevents inherited repository/credential settings; only public TLS.
 Object.assign(env,{HOME:cwd,USERPROFILE:cwd,XDG_CONFIG_HOME:cwd,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_CONFIG_SYSTEM:process.platform==='win32'?'NUL':'/dev/null',GIT_TERMINAL_PROMPT:'0',GCM_INTERACTIVE:'Never',GIT_CONFIG_COUNT:'0',GIT_LFS_SKIP_SMUDGE:'1',GIT_OPTIONAL_LOCKS:'0'});
 return env;
}
async function diskSize(root,cap){
 let total=0,count=0;const stack=[root];
 while(stack.length){const folder=stack.pop();let names;try{names=await fs.readdir(folder);}catch(e){if(e.code==='ENOENT')continue;throw e;}
  for(const name of names){if(++count>4000)return cap+1;const p=path.join(folder,name);let st;try{st=await fs.lstat(p);}catch(e){if(e.code==='ENOENT')continue;throw e;}
   if(st.isSymbolicLink())return cap+1;if(st.isDirectory())stack.push(p);else total+=st.size;if(total>cap)return total;
  }
 }
 return total;
}
/** Execute only caller-built fixed arguments. Output and diagnostics are sanitized. */
export async function runPublicGit(args,{cwd,timeoutMs=15000,maxBytes=1024*1024,maxDiskBytes=0}){
 return new Promise((resolve,reject)=>{
  const child=spawn('git',[...GIT_CONFIG,...args],{cwd,env:envFor(cwd),shell:false,stdio:['ignore','pipe','pipe'],windowsHide:true});
  let total=0,stderr='',reason,finished=false,busy=false;const chunks=[];
  const stop=e=>{if(reason)return;reason=e;child.kill();};
  const timer=setTimeout(()=>stop(fail('GIT_TIMEOUT','Official Git update request timed out. No update was applied.')),timeoutMs);
  const diskTimer=maxDiskBytes?setInterval(async()=>{if(busy||finished)return;busy=true;try{if(await diskSize(cwd,maxDiskBytes)>maxDiskBytes)stop(fail('GIT_LIMIT','Git update exceeds temporary storage limit.'));}catch{stop(fail('GIT_LIMIT','Unable to safely bound temporary Git storage.'));}finally{busy=false;}},100):null;
  const finish=(error,value)=>{if(finished)return;finished=true;clearTimeout(timer);if(diskTimer)clearInterval(diskTimer);error?reject(error):resolve(value);};
  child.stdout.on('data',b=>{if(reason)return;total+=b.length;if(total>maxBytes){stop(fail('GIT_LIMIT','Git response exceeds size limit.'));return;}chunks.push(b);});
  child.stderr.on('data',b=>{stderr=(stderr+b.toString('utf8')).slice(-8192);});
  child.on('error',e=>finish(e.code==='ENOENT'?fail('GIT_NOT_INSTALLED','Git is not installed.'):fail('GIT_UNAVAILABLE','Git could not be started.')));
  child.on('close',async code=>{
   if(reason){finish(reason);return;}
   if(code!==0){const dns=/could not resolve host|could not resolve proxy|getaddrinfo|name or service not known/i.test(stderr), timeout=/timed out|timeout was reached/i.test(stderr);const blocked=/\b(?:403|429)\b|rate limit|access denied|authentication failed|terminal prompts disabled|could not read username/i.test(stderr);
    finish(fail(blocked?'GIT_ACCESS_DENIED':dns?'GIT_DNS':timeout?'GIT_TIMEOUT':'GIT_FAILED',blocked?'Official Git access was refused; stop and retry later.':dns?'GitHub hostname resolution failed.':timeout?'Official Git request timed out.':'Official Git update request failed.'));return;}
   if(maxDiskBytes){try{if(await diskSize(cwd,maxDiskBytes)>maxDiskBytes){finish(fail('GIT_LIMIT','Git update exceeds temporary storage limit.'));return;}}catch{finish(fail('GIT_LIMIT','Unable to verify temporary Git storage.'));return;}}
   finish(null,Buffer.concat(chunks,total));
  });
 });
}
async function isolated(fn){
 const base=await fs.realpath(os.tmpdir());
 const cwd=await fs.mkdtemp(path.join(base,'brief-public-git-'));
 try{return await fn(cwd);}finally{
  // Generated bare repository only, never the user's project.
  if(path.dirname(cwd)===base&&path.basename(cwd).startsWith('brief-public-git-'))await fs.rm(cwd,{recursive:true,force:true,maxRetries:2}).catch(()=>{});
 }
}
export async function gitAvailable({runner=runPublicGit}={}){
 return isolated(async cwd=>{try{const b=await runner(['--version'],{cwd,timeoutMs:3000,maxBytes:4096});return /^git version \d+\.\d+/i.test(b.toString('utf8'));}catch(err){if(err?.code==='GIT_NOT_INSTALLED')return false;throw err;}});
}
export async function checkGitUpdate({runner=runPublicGit}={}){
 return isolated(async cwd=>{
  const data=await runner(['ls-remote','--exit-code',URL,'refs/heads/main'],{cwd,timeoutMs:15000,maxBytes:4096});
  const m=data.toString('utf8').match(/^([a-f0-9]{40})\trefs\/heads\/main\r?\n?$/);
  if(!m)throw fail('GIT_INVALID_REF','Official Git main reference could not be verified.');
  return exactSha(m[1]);
 });
}
export function parseGitTree(raw,treeSha){
 exactSha(treeSha);if(!Buffer.isBuffer(raw)||raw.length>1024*1024)throw fail('GIT_LIMIT','Git tree exceeds size limit.');
 const rows=raw.toString('utf8').split('\0');if(rows.pop()!==''||rows.length>800)throw fail('GIT_INVALID_TREE','Invalid Git tree listing.');
 const tree=[];let total=0;
 for(const line of rows){
  const match=line.match(/^([0-7]{6}) (blob|tree|commit) ([a-f0-9]{40}) +(-|[0-9]+)\t([^\r\n]+)$/);
  if(!match)throw fail('GIT_INVALID_TREE','Invalid Git tree entry.');
  const [,mode,type,sha,sizeText,path]=match;const size=Number(sizeText);
  // Reject non-regular files before archive generation; caller validates source path allowlist.
  if(type!=='blob'||!['100644','100755'].includes(mode)||!Number.isSafeInteger(size)||size<0||size>12*1024*1024)throw fail('GIT_INVALID_TREE','Unsupported or excessive Git source entry.');
  total+=size;if(total>MAX_ARCHIVE)throw fail('GIT_LIMIT','Git source tree exceeds size limit.');
  tree.push({path,mode,type,sha,size});
 }
 return {sha:treeSha,truncated:false,tree};
}
/** Shallow fetch of the exact approved SHA; no branch substitution or checkout. */
export async function fetchGitRelease(commit,{runner=runPublicGit}={}){
 exactSha(commit);
 return isolated(async cwd=>{
  const run=(args,extra={})=>runner(args,{cwd,timeoutMs:15000,maxBytes:1024*1024,...extra});
  await run(['init','--bare','--quiet','--template=']);
  await run(['fetch','--quiet','--depth=1','--no-tags','--no-recurse-submodules',URL,commit],{timeoutMs:60000,maxBytes:65536,maxDiskBytes:MAX_GIT_DISK});
  const fetched=(await run(['rev-parse','--verify','FETCH_HEAD^{commit}'],{maxBytes:4096})).toString('utf8').trim();
  if(fetched!==commit)throw fail('GIT_INVALID_SHA','Fetched Git commit does not match the approved release.');
  const treeSha=exactSha((await run(['rev-parse','--verify',commit+'^{tree}'],{maxBytes:4096})).toString('utf8').trim());
  const tree=parseGitTree(await run(['ls-tree','-rlz','--full-tree',commit]),treeSha);
  const archive=await run(['archive','--format=zip','--prefix=brief-to-page-app-'+commit+'/',commit],{timeoutMs:30000,maxBytes:MAX_ARCHIVE});
  return {tree,archive};
 });
}
