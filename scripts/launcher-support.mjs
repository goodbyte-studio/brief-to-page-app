import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function supportedNodeVersion(version=process.versions.node){
 const m=/^v?(\d+)\.(\d+)\.(\d+)$/.exec(version);
 return !!m&&([24,26].includes(Number(m[1]))||(Number(m[1])===22&&Number(m[2])>=13));
}
const digest=data=>crypto.createHash('sha256').update(data).digest('hex');
export function computeStudioIdentity(root,mode='development'){
 const actual=fs.realpathSync(root);const h=crypto.createHash('sha256');
 const files=['package.json','package-lock.json','server.ts','index.html','vite.config.ts','scripts/launch-local.mjs','scripts/launcher-support.mjs'];
 const walk=(dir)=>{if(!fs.existsSync(path.join(actual,dir)))return;for(const item of fs.readdirSync(path.join(actual,dir),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const relative=dir+'/'+item.name;if(item.isSymbolicLink())continue;if(item.isDirectory())walk(relative);else if(item.isFile())files.push(relative);}};
 walk('src');walk('public');walk('scripts');
 for(const rel of files.sort()){const full=path.join(actual,rel);if(!fs.existsSync(full)||!fs.lstatSync(full).isFile())continue;h.update(rel+'\0');h.update(fs.readFileSync(full));h.update('\0');}
 return {name:'brief-to-page',projectId:digest(process.platform==='win32'?actual.toLowerCase():actual).slice(0,24),buildId:h.digest('hex').slice(0,24),mode};
}
export function healthMatches(response,identity){
 const v=response?.data?.studio;
 return response?.ok===true&&response.data.status==='ok'&&response.data.webSurferReady===true&&v?.name===identity.name&&v.projectId===identity.projectId&&v.buildId===identity.buildId&&v.mode===identity.mode;
}
export async function resolveTargetPort(preferred,identity,ops){
 const first=Number.isInteger(preferred)&&preferred>=1024&&preferred<=65535?preferred:3000;
 for(let port=first;port<=Math.min(65535,first+14);port++){
  const health=await ops.probe(port);
  if(healthMatches(health,identity))return {port,alreadyRunning:true};
  if(await ops.free(port))return {port,alreadyRunning:false};
 }
 throw Error('No available local port. Close an old server yourself or change PORT.');
}
export function lockSignature(root,nodeVersion=process.versions.node,platform=process.platform,arch=process.arch){
 const lock=fs.readFileSync(path.join(root,'package-lock.json'));
 return digest(Buffer.concat([lock,Buffer.from('|'+nodeVersion+'|'+platform+'|'+arch)]));
}
export function missingDependencies(root){
 const pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')),lock=JSON.parse(fs.readFileSync(path.join(root,'package-lock.json'),'utf8'));
 const required=Object.keys({...pkg.dependencies,...pkg.devDependencies});const missing=[];
 for(const name of required){const expected=lock.packages?.['node_modules/'+name]?.version;try{const actual=JSON.parse(fs.readFileSync(path.join(root,'node_modules',name,'package.json'),'utf8')).version;if(!expected||actual!==expected)missing.push(name);}catch{missing.push(name);}}
 if(!fs.existsSync(path.join(root,'node_modules/tsx/dist/cli.mjs')))missing.push('tsx-cli');
 return missing;
}
export function dependencyStampMatches(root,signature){
 try{return JSON.parse(fs.readFileSync(path.join(root,'node_modules/.brief-setup.json'),'utf8')).signature===signature;}catch{return false;}
}
export function writeDependencyStamp(root,signature){fs.writeFileSync(path.join(root,'node_modules/.brief-setup.json'),JSON.stringify({signature}),'utf8');}
/** Allowlist only numerical npm activity and known error codes, never raw output. */
export function safeNpmSummary(raw){
 const text=String(raw||'').slice(0,250000);
 const counts={};for(const match of text.matchAll(/\b(added|removed|changed|audited)\s+(\d{1,7})\s+packages?\b/gi))counts[match[1].toLowerCase()]=Number(match[2]);
 const code=text.match(/npm (?:ERR!|error) code\s+(E(?:ACCES|PERM|NOENT|INTEGRITY|RESOLVE|CONNRESET|CONNREFUSED|TIMEDOUT|NETUNREACH|AI_AGAIN|LOCKVERIFY|USAGE))\b/i)?.[1];
 return {...counts,...(code?{errorCode:code.toUpperCase()}:{})};
}
const EVENTS=new Set(['startup','identity','node-unsupported','dependency-verified','dependency-install','dependency-result','dependency-failed','env-created','env-retained','port-selected','port-unavailable','existing-instance','ready','readiness-timeout','server-exit','server-error','fatal']);
const REASONS=new Set(['missing-lock','missing-packages','lock-changed','npm-failed','verification-failed','different-build-or-port','no-free-port','node-version','process-exit','launch-error','startup-error','timeout','browser-not-opened']);
const NUMBERS=new Set(['port','preferredPort','exitCode','missingCount','added','removed','changed','audited']);
/** A setup log deliberately excludes topics, environment variables, paths, raw provider/server output and credentials. */
export function createSetupLogger(root,{maxBytes=128*1024,now=()=>new Date()}={}){
 const directory=path.join(root,'logs'),filename=path.join(directory,'setup.log');
 try{fs.mkdirSync(directory,{recursive:true});}catch{return ()=>{};}
 return (event,fields={})=>{
   if(!EVENTS.has(event))return;
   const safe={};
   for(const [k,v] of Object.entries(fields)){
    if(NUMBERS.has(k)&&Number.isInteger(v)&&Math.abs(v)<=10_000_000)safe[k]=v;
    else if(['node','npm'].includes(k)&&typeof v==='string'&&/^v?\d{1,3}\.\d{1,3}\.\d{1,4}$/.test(v))safe[k]=v;
    else if(['buildId','projectId'].includes(k)&&typeof v==='string'&&/^[a-f0-9]{24}$/.test(v))safe[k]=v;
    else if(k==='reason'&&REASONS.has(v))safe[k]=v;
    else if(k==='errorCode'&&/^E[A-Z_]{2,20}$/.test(String(v)))safe[k]=v;
    else if(k==='success'&&typeof v==='boolean')safe[k]=v;
   }
   try{if(fs.existsSync(filename)&&fs.statSync(filename).size>=maxBytes){fs.rmSync(filename+'.1',{force:true});fs.renameSync(filename,filename+'.1');}fs.appendFileSync(filename,JSON.stringify({time:now().toISOString(),event,...safe})+'\n',{encoding:'utf8',mode:0o600});}catch{/* Logging failure does not prevent local use. */}
 };
}
