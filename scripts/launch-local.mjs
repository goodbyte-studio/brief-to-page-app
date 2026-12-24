#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {supportedNodeVersion,computeStudioIdentity,healthMatches,resolveTargetPort,lockSignature,missingDependencies,dependencyStampMatches,writeDependencyStamp,safeNpmSummary,createSetupLogger} from './launcher-support.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
process.chdir(root);
const log=createSetupLogger(root);
function npmCommand(args){
 const execDir=path.dirname(process.execPath);
 const cli=[path.join(execDir,'node_modules/npm/bin/npm-cli.js'),path.resolve(execDir,'../lib/node_modules/npm/bin/npm-cli.js'),path.resolve(execDir,'../node_modules/npm/bin/npm-cli.js')].find(p=>fs.existsSync(p));
 const options={cwd:root,encoding:'utf8',maxBuffer:4*1024*1024,windowsHide:true,shell:false};
 if(cli)return spawnSync(process.execPath,[cli,...args],options);
 if(process.platform==='win32')return spawnSync('cmd.exe',['/d','/s','/c','npm.cmd '+args.join(' ')],options);
 return spawnSync('npm',args,options);
}
function ensureDependencies(){
 const signature=lockSignature(root),missing=missingDependencies(root);
 if(!missing.length&&dependencyStampMatches(root,signature)){log('dependency-verified',{success:true});console.log('[OK] Locked dependencies verified.');return true;}
 log('dependency-install',{missingCount:missing.length,reason:missing.length?'missing-packages':'lock-changed'});
 console.log('[INFO] Preparing dependencies from package-lock.json. First setup may take a few minutes.');
 const res=npmCommand(['ci','--no-audit','--no-fund']);
 const summary=safeNpmSummary(String(res.stdout||'')+'\n'+String(res.stderr||''));
 log('dependency-result',{exitCode:Number.isInteger(res.status)?res.status:1,success:res.status===0,...summary});
 if(res.status!==0||missingDependencies(root).length){
   log('dependency-failed',{reason:res.status!==0?'npm-failed':'verification-failed',success:false});
   console.error('[ERROR] Dependency installation failed. Check internet/storage and logs/setup.log. Existing data and .env are not modified.');
   if(summary.errorCode)console.error('[ERROR] npm error: '+summary.errorCode);
   return false;
 }
 writeDependencyStamp(root,signature);console.log('[OK] Locked dependencies installed and verified.');return true;
}
function ensureEnvFile(){
 const env=path.join(root,'.env'),example=path.join(root,'.env.example');
 if(fs.existsSync(env)){log('env-retained');return;}
 if(fs.existsSync(example)){fs.copyFileSync(example,env,fs.constants.COPYFILE_EXCL);log('env-created');console.log('[INFO] Created new .env from example. Connect an AI provider manually if desired.');}
}
function configuredPort(){
 const direct=Number(process.env.PORT);if(Number.isInteger(direct)&&direct>=1024&&direct<=65535)return direct;
 try{const raw=fs.readFileSync(path.join(root,'.env'),'utf8'),m=raw.match(/^\s*PORT\s*=\s*(\d+)/m),port=Number(m?.[1]);if(Number.isInteger(port)&&port>=1024&&port<=65535)return port;}catch{}
 return 3000;
}
function probe(port,timeout=1200){
 return new Promise(resolve=>{const req=http.get('http://127.0.0.1:'+port+'/api/health',{timeout},res=>{let data='';res.on('data',chunk=>{data+=chunk;if(data.length>65_536)req.destroy();});res.on('end',()=>{try{resolve({ok:res.statusCode===200,data:JSON.parse(data)});}catch{resolve({ok:false});}});res.on('error',()=>resolve({ok:false}));});req.on('error',()=>resolve({ok:false}));req.on('timeout',()=>{req.destroy();resolve({ok:false});});});
}
function free(port){return new Promise(resolve=>{const s=net.createServer();s.once('error',()=>resolve(false));s.once('listening',()=>s.close(()=>resolve(true)));s.listen(port,'127.0.0.1');});}
function browser(url){
 if(process.argv.includes('--no-browser')||process.env.BRIEF_NO_BROWSER==='1'){console.log('[INFO] Open '+url+' in your browser.');return;}
 let cmd,args;
 if(process.platform==='win32'){cmd='rundll32.exe';args=['url.dll,FileProtocolHandler',url];}
 else if(process.platform==='darwin'){cmd='open';args=[url];}
 else{cmd='xdg-open';args=[url];}
 try{const child=spawn(cmd,args,{detached:true,stdio:'ignore',shell:false});child.on('error',()=>console.log('[INFO] Open '+url+' manually.'));child.unref();}catch{console.log('[INFO] Open '+url+' manually.');}
}
async function main(){
 const node=process.versions.node;log('startup',{node});console.log('[INFO] Brief to Page setup and startup');console.log('[INFO] Setup diagnostics: logs/setup.log (no model prompts or keys).');
 if(!supportedNodeVersion()){log('node-unsupported',{node,reason:'node-version'});console.error('Use Node 22.13+, 24 or 26 LTS. Run setup.bat or install from nodejs.org.');process.exitCode=1;return;}
 const npm=npmCommand(['--version']);const npmVersion=String(npm.stdout||'').trim();log('startup',{node,npm:npmVersion});
 const identity=computeStudioIdentity(root);log('identity',identity);
 let target;
 try{target=await resolveTargetPort(configuredPort(),identity,{probe,free});}catch{log('port-unavailable',{reason:'no-free-port'});console.error('No available local port. Keep your existing server running or stop it yourself, then try again.');process.exitCode=1;return;}
 const preferredPort=configuredPort(),{port,alreadyRunning}=target;log('port-selected',{port,preferredPort,...(port!==preferredPort?{reason:'different-build-or-port'}:{})});
 if(port!==preferredPort&&process.env.BRIEF_REQUIRE_PORT==='1')throw Error('The original browser port became busy. Close the conflicting process and restart the update; no draft data was erased.');
 if(port!==preferredPort)console.warn('[INFO] Preferred port is busy with a different installation or build. Using '+port+'. No old server stopped. Browser drafts are per localhost port; use Download backup/Restore backup to move them.');
 if(alreadyRunning&&!process.argv.includes('--verify-only')){log('existing-instance',{port});console.log('[OK] Reusing exact Brief to Page build on localhost:'+port);browser('http://localhost:'+port);return;}
 if(!ensureDependencies()){process.exitCode=1;return;}
 ensureEnvFile();
 if(process.argv.includes('--verify-only')){console.log('[OK] Setup verification complete (no server or AI request).');return;}
 // Only launch the local app, never contact a configured model during setup.
 const child=spawn(process.execPath,['--import','tsx',path.join(root,'server.ts'),'--port',String(port),'--host','127.0.0.1'],{cwd:root,env:{...process.env,PORT:String(port),NODE_ENV:'development'},stdio:'inherit',shell:false});
 let alive=true;
 child.on('error',()=>{alive=false;log('server-error',{reason:'launch-error'});process.exitCode=1;});
 child.on('exit',(code,signal)=>{alive=false;log('server-exit',{exitCode:Number.isInteger(code)?code:0,reason:'process-exit'});if(code!==0&&!['SIGINT','SIGTERM'].includes(signal))process.exitCode=code||1;});
 for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{if(alive)child.kill(sig);});
 console.log('[INFO] Starting on http://localhost:'+port+'. Keep this window open.');
 const deadline=Date.now()+60_000;
 while(alive&&Date.now()<deadline){if(healthMatches(await probe(port,1000),identity)){log('ready',{port});console.log('[READY] http://localhost:'+port);browser('http://localhost:'+port);return;}await new Promise(r=>setTimeout(r,400));}
 if(alive){log('readiness-timeout',{port,reason:'timeout'});console.error('[ERROR] Server did not report the expected build ready. See setup log. Stop this instance with Ctrl+C if needed.');}
}
main().catch(()=>{log('fatal',{reason:'startup-error'});console.error('[ERROR] Setup could not complete. Verify the extracted source and see logs/setup.log.');process.exitCode=1;});
