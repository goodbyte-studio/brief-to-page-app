/** Explicit staged update handoff. Old files are never removed or overwritten. */
import fs from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readInstalledCommit,verifyStagedSource} from './studio-update.mjs';

export const STAGED_MARKER='data/staged-update.json';
async function exists(file){try{await fs.lstat(file);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}}
export async function localPortFree(port){return new Promise(resolve=>{const s=net.createServer();s.once('error',()=>resolve(false));s.once('listening',()=>s.close(()=>resolve(true)));s.listen(port,'127.0.0.1');});}
async function inventory(source,target,relative,files){
 if(relative==='data/staged-update.json')return;
 const stat=await fs.lstat(source);if(stat.isSymbolicLink())throw Error('Local settings contain a symbolic link. Use a manual backup and restore instead.');
 if(stat.isDirectory()){
  if(await exists(target)){const d=await fs.lstat(target);if(!d.isDirectory()||d.isSymbolicLink())throw Error('Update folder has conflicting local files. The original is unchanged.');}
  else files.push({kind:'dir',target});
  for(const child of await fs.readdir(source))await inventory(path.join(source,child),path.join(target,child),relative+'/'+child,files);
 }else if(stat.isFile()){
  if(await exists(target))throw Error('Update folder already contains a local file. The original is unchanged.');
  files.push({kind:'file',source,target});
 }else throw Error('Unsupported local settings file. The original is unchanged.');
}
/** @param {string} projectRoot @param {{portFree?:(port:number)=>Promise<boolean>,verifySource?:(stage:string,commit:string)=>Promise<unknown>}} options */
export async function prepareStagedActivation(projectRoot,options={}){
 const root=await fs.realpath(projectRoot);
 const marker=JSON.parse(await fs.readFile(path.join(root,STAGED_MARKER),'utf8'));
 if(!marker||! /^[a-f0-9]{40}$/.test(marker.commit)||typeof marker.stageDir!=='string'||!Number.isInteger(marker.port)||marker.port<1024||marker.port>65535)throw Error('No valid staged update. Check for updates in the running studio first.');
 const stage=await fs.realpath(marker.stageDir);
 if(path.dirname(stage)!==path.dirname(root)||!path.basename(stage).startsWith('.brief-to-page-stage-'+marker.commit.slice(0,8)+'-')||await readInstalledCommit(stage)!==marker.commit||await exists(path.join(stage,'.studio-update-failed')))throw Error('Staged update identity could not be verified. The original is unchanged.');
 if(!await (options.portFree||localPortFree)(marker.port))throw Error('The old studio still occupies this port. Close its launcher and try again. No process was terminated.');
 await (options.verifySource||verifyStagedSource)(stage,marker.commit);
 const files=[];
 for(const name of ['.env','data','logs']){const source=path.join(root,name);if(await exists(source))await inventory(source,path.join(stage,name),name,files);}
 // All targets checked before copying. An interrupted copy leaves both folders for manual recovery.
 for(const item of files){if(item.kind==='dir')await fs.mkdir(item.target);else await fs.copyFile(item.source,item.target,constants.COPYFILE_EXCL);}
 return {stage,port:marker.port,commit:marker.commit};
}
const main=process.argv[1]&&path.resolve(process.argv[1])===path.resolve(fileURLToPath(import.meta.url));
if(main){
 try{
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),ready=await prepareStagedActivation(root);
  console.log('[OK] Staged update verified; copied local settings. Original installation retained.');
  console.log('[INFO] Updated folder: '+ready.stage);
  console.log('[INFO] Use start-studio.bat from the updated folder next time. Opening the same localhost port.');
  const child=spawn(process.execPath,[path.join(ready.stage,'scripts/launch-local.mjs')],{cwd:ready.stage,env:{...process.env,PORT:String(ready.port),BRIEF_REQUIRE_PORT:'1'},stdio:'inherit',shell:false});
  child.on('error',()=>{console.error('Updated launcher could not start. Original folder is still intact.');process.exitCode=1;});
  child.on('exit',code=>{process.exitCode=code||0;});
 }catch(error){console.error('[ERROR] '+(error?.message||'Update activation failed. Original installation intact.'));process.exitCode=1;}
}
