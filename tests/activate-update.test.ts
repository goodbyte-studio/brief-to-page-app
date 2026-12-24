import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {prepareStagedActivation} from '../scripts/activate-update.mjs';
const commit='a'.repeat(40);
async function fixture(t:any){
 const parent=await fs.mkdtemp(path.join(os.tmpdir(),'b2p-activation-'));t.after(()=>fs.rm(parent,{recursive:true,force:true}));
 const root=path.join(parent,'old'),stage=path.join(parent,'.brief-to-page-stage-'+commit.slice(0,8)+'-fixture');
 await fs.mkdir(path.join(root,'data'),{recursive:true});await fs.mkdir(path.join(root,'logs'));await fs.mkdir(stage);
 await fs.writeFile(path.join(root,'.env'),'local configuration');await fs.writeFile(path.join(root,'data/ai-config.json'),'local configuration');await fs.writeFile(path.join(root,'logs/setup.log'),'setup diagnostics');
 await fs.writeFile(path.join(root,'data/staged-update.json'),JSON.stringify({commit,stageDir:stage,port:3845}));await fs.writeFile(path.join(stage,'.studio-version.json'),JSON.stringify({repo:'goodbyte-studio/brief-to-page-app',commit}));
 return {root,stage};
}
test('activation refuses an occupied port; no old process is stopped or local files copied',async t=>{
 const {root,stage}=await fixture(t);await assert.rejects(prepareStagedActivation(root,{portFree:async()=>false,verifySource:async()=>true}),/old studio still occupies/);assert.equal((await fs.readdir(stage)).length,1);
});
test('activation copies local data without copying pending pointer and preserves old installation',async t=>{
 const {root,stage}=await fixture(t);const result=await prepareStagedActivation(root,{portFree:async()=>true,verifySource:async()=>true});assert.equal(result.port,3845);assert.equal(result.stage,stage);
 assert.equal(await fs.readFile(path.join(stage,'.env'),'utf8'),'local configuration');assert.equal(await fs.readFile(path.join(stage,'data/ai-config.json'),'utf8'),'local configuration');assert.equal(await fs.readFile(path.join(stage,'logs/setup.log'),'utf8'),'setup diagnostics');assert.equal(await fs.readFile(path.join(root,'.env'),'utf8'),'local configuration');await assert.rejects(fs.access(path.join(stage,'data/staged-update.json')));
});
test('activation refuses altered verified source, path mismatch or existing local file and preserves original',async t=>{
 const {root,stage}=await fixture(t);
 await assert.rejects(prepareStagedActivation(root,{portFree:async()=>true,verifySource:async()=>{throw Error('Staged source modified.')}}),/modified/);
 await fs.writeFile(path.join(stage,'.env'),'conflicting');await assert.rejects(prepareStagedActivation(root,{portFree:async()=>true,verifySource:async()=>true}),/already contains/);
 assert.equal(await fs.readFile(path.join(root,'.env'),'utf8'),'local configuration');assert.equal(await fs.readFile(path.join(stage,'.env'),'utf8'),'conflicting');
});
