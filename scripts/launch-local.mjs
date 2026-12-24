#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {readInstalledCommit,verifyStagedSource} from './studio-update.mjs';
import {transactionalUpdate,verifyUpdateBaseline} from './transactional-update.mjs';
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
 if(fs.existsSync(path.join(root,'.studio-update.lock'))){console.error('[ERROR] An interrupted update needs recovery. Source and backups are retained. Do not launch until recovery is complete.');process.exitCode=1;return;}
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
 // Own exactly one local server process via an IPC channel. The browser does
 // not control process IDs, commands, paths or ports.
 let child=null,alive=false,updating=false,shuttingDown=false;
 const timeout=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 const recordUpdate=(commit,status)=>{
  try{const dir=path.join(root,'data');fs.mkdirSync(dir,{recursive:true});const temp=path.join(dir,'update-result.'+randomBytes(6).toString('hex')+'.tmp');fs.writeFileSync(temp,JSON.stringify({commit,status,at:new Date().toISOString()})+'\n',{flag:'wx',mode:0o600});fs.renameSync(temp,path.join(dir,'update-result.json'));}catch{/* setup log and installed commit remain authoritative */}
 };
 const stopOwned=async owned=>{
  if(!owned||owned.exitCode!==null||owned.signalCode!==null)return true;
  const gone=once(owned,'exit').then(()=>true,()=>false);
  try{if(owned.connected)owned.send({type:'brief-studio-shutdown'});else owned.kill('SIGTERM');}catch{}
  if(await Promise.race([gone,timeout(6500).then(()=>false)]))return true;
  // A child owned by this launcher, never a PID found on the network.
  try{owned.kill();}catch{}
  return Promise.race([gone,timeout(3500).then(()=>false)]);
 };
 const startOwned=async (_projectRoot,requestedPort,nonce)=>{
  if(requestedPort!==port)throw Error('Unexpected update port.');
  const owned=spawn(process.execPath,['--import','tsx',path.join(root,'server.ts'),'--port',String(port),'--host','127.0.0.1'],{cwd:root,env:{...process.env,PORT:String(port),NODE_ENV:'development',BRIEF_MANAGED_LAUNCHER:'1',BRIEF_UPDATE_NONCE:nonce},stdio:['inherit','inherit','inherit','ipc'],shell:false});
  child=owned;alive=true;
  owned.on('error',()=>{if(child===owned)alive=false;log('server-error',{reason:'launch-error'});if(!updating)process.exitCode=1;});
  owned.on('exit',(code,signal)=>{if(child===owned)alive=false;log('server-exit',{exitCode:Number.isInteger(code)?code:0,reason:'process-exit'});if(!updating&&!shuttingDown&&code!==0&&!['SIGINT','SIGTERM'].includes(signal))process.exitCode=code||1;});
  owned.on('message',message=>{if(child===owned&&!shuttingDown&&message?.type==='brief-update-ready')void doUpdate(owned,message.commit);});
  return owned;
 };
 const waitOwned=async(owned,requestedPort,nonce,timeoutMs=60000)=>{
  const expected=computeStudioIdentity(root),deadline=Date.now()+timeoutMs;
  while(owned.exitCode===null&&owned.signalCode===null&&Date.now()<deadline){
   const health=await probe(requestedPort,1000);
   if(healthMatches(health,expected)&&health.data?.updateNonce===nonce)return true;
   await timeout(400);
  }
  return false;
 };
 const doUpdate=async(owned,commit)=>{
  if(updating||owned!==child||typeof commit!=='string'||!/^[a-f0-9]{40}$/.test(commit))return;
  updating=true;const markerPath=path.join(root,'data','staged-update.json');const oldCommit=await readInstalledCommit(root);
  try{
   const raw=JSON.parse(fs.readFileSync(markerPath,'utf8'));
   if(raw.commit!==commit||raw.port!==port||typeof raw.stageDir!=='string'||path.dirname(path.resolve(raw.stageDir))!==path.dirname(root)||!path.basename(raw.stageDir).startsWith('.brief-to-page-stage-'+commit.slice(0,8)+'-'))throw Error('Invalid update marker.');
   const stage=await fs.promises.realpath(raw.stageDir);
   if(stage!==path.resolve(raw.stageDir)||await readInstalledCommit(stage)!==commit)throw Error('Unverified staged source.');
   await verifyUpdateBaseline(root);await verifyStagedSource(stage,commit);
   console.log('[INFO] Update verified. Restarting this installation on the same port.');
   if(!await stopOwned(owned))throw Error('Owned server did not exit.');
   process.chdir(path.dirname(root));
   await transactionalUpdate({projectRoot:root,stageDir:stage,commit,port,start:startOwned,waitReady:waitOwned,stop:stopOwned});
   child?.ref?.();recordUpdate(commit,'success');log('ready',{port});console.log('[READY] Updated Brief to Page on http://localhost:'+port);
  }catch(error){
   // If preflight or swap failed, keep/restart only the previously verified own app.
   let restored=false;
   try{
    if(!fs.existsSync(path.join(root,'.studio-update.lock'))&&oldCommit&&await readInstalledCommit(root)===oldCommit){await verifyUpdateBaseline(root);restored=true;
     if(!alive){const nonce=randomBytes(24).toString('hex');const restarted=await startOwned(root,port,nonce);if(!await waitOwned(restarted,port,nonce,30000))restored=false;}
     if(restored&&fs.existsSync(markerPath)){const raw=JSON.parse(fs.readFileSync(markerPath,'utf8'));if(raw.commit===commit)fs.unlinkSync(markerPath);}
    }
   }catch{restored=false;}
   child?.ref?.();recordUpdate(commit,restored?'rolled-back':'failed');log('server-error',{reason:'update-failed'});console.error(restored?'[ERROR] Update failed. Previous installation retained. See setup log.':'[ERROR] Update failed; recovery may require the original launcher and retained backup. Do not overwrite your settings.');
  }finally{process.chdir(root);updating=false;}
 };
 for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{if(updating){console.log('[INFO] A verified update is being applied. Wait for recovery or readiness.');return;}shuttingDown=true;if(alive)void stopOwned(child);});
 const nonce=randomBytes(24).toString('hex'),owned=await startOwned(root,port,nonce);
 console.log('[INFO] Starting on http://localhost:'+port+'. Keep this window open.');
 if(await waitOwned(owned,port,nonce)){log('ready',{port});console.log('[READY] http://localhost:'+port);browser('http://localhost:'+port);return;}
 if(alive){log('readiness-timeout',{port,reason:'timeout'});console.error('[ERROR] Server did not report the expected build ready. See setup log. Stop this instance with Ctrl+C if needed.');}

}
main().catch(()=>{log('fatal',{reason:'startup-error'});console.error('[ERROR] Setup could not complete. Verify the extracted source and see logs/setup.log.');process.exitCode=1;});
