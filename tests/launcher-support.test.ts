import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {supportedNodeVersion,computeStudioIdentity,healthMatches,resolveTargetPort,lockSignature,missingDependencies,dependencyStampMatches,writeDependencyStamp,safeNpmSummary,createSetupLogger} from '../scripts/launcher-support.mjs';
function fixture(t:any){const root=fs.mkdtempSync(path.join(os.tmpdir(),'b2p-setup-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.mkdirSync(path.join(root,'src'));fs.writeFileSync(path.join(root,'src/app.ts'),'export const hello=1');fs.writeFileSync(path.join(root,'server.ts'),'//fixture');fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({dependencies:{testpkg:'1.0.0'}}));fs.writeFileSync(path.join(root,'package-lock.json'),JSON.stringify({packages:{'node_modules/testpkg':{version:'1.0.0'}}}));return root;}
test('current supported LTS versions satisfy the locked packages and reject unsupported Node',()=>{
 for(const version of ['22.13.0','22.22.2','24.0.0','26.15.1'])assert.ok(supportedNodeVersion(version));
 for(const version of ['18.20.1','20.20.0','22.12.0','23.1.0','25.0.0','27.0.0-alpha.0','invalid'])assert.equal(supportedNodeVersion(version),false);
});
test('identity is stable for the same code and root, changes when code changes, and never reads .env or drafts',t=>{
 const root=fixture(t),first=computeStudioIdentity(root);
 fs.writeFileSync(path.join(root,'.env'),'SECRET_TOKEN=fictional-secret');fs.mkdirSync(path.join(root,'data'));fs.writeFileSync(path.join(root,'data/private-draft.json'),'private words');
 assert.deepEqual(computeStudioIdentity(root),first);
 fs.writeFileSync(path.join(root,'src/app.ts'),'export const hello=2');const different=computeStudioIdentity(root);assert.notEqual(different.buildId,first.buildId);assert.equal(different.projectId,first.projectId);
 assert.notEqual(computeStudioIdentity(fixture(t)).projectId,first.projectId);
 assert.ok(!JSON.stringify(first).includes(root));
});
test('matching health is required for reuse; old app does not get stopped, port selection never falls back to occupied',async t=>{
 const identity=computeStudioIdentity(fixture(t));const matching={ok:true,data:{status:'ok',webSurferReady:true,studio:identity}};
 assert.ok(healthMatches(matching,identity));assert.equal(healthMatches({ok:true,data:{status:'ok',webSurferReady:true}},identity),false);
 assert.equal(healthMatches({ok:true,data:{status:'ok',webSurferReady:true,studio:{...identity,buildId:'obsolete'}}},identity),false);
 const calls:number[]=[];
 const target=await resolveTargetPort(3000,identity,{probe:async(port:number)=>{calls.push(port);return port===3002?matching:{ok:true,data:{status:'ok'}}},free:async()=>false});
 assert.deepEqual(target,{port:3002,alreadyRunning:true});assert.deepEqual(calls,[3000,3001,3002]);
 assert.deepEqual(await resolveTargetPort(3000,identity,{probe:async()=>({ok:false}),free:async(port:number)=>port===3001}),{port:3001,alreadyRunning:false});
 await assert.rejects(resolveTargetPort(3000,identity,{probe:async()=>({ok:false}),free:async()=>false}),/No available local port/);
});
test('dependency verification checks exact installed package versions and invalidates stamp when lock/runtime changes',t=>{
 const root=fixture(t);assert.deepEqual(missingDependencies(root),['testpkg','tsx-cli']);const sig=lockSignature(root,'24.0.0','win32','x64');
 fs.mkdirSync(path.join(root,'node_modules/testpkg'),{recursive:true});fs.mkdirSync(path.join(root,'node_modules/tsx/dist'),{recursive:true});fs.writeFileSync(path.join(root,'node_modules/testpkg/package.json'),'{"version":"1.0.0"}');fs.writeFileSync(path.join(root,'node_modules/tsx/dist/cli.mjs'),'');
 assert.deepEqual(missingDependencies(root),[]);writeDependencyStamp(root,sig);assert.equal(dependencyStampMatches(root,sig),true);
 assert.equal(dependencyStampMatches(root,lockSignature(root,'26.0.0','win32','x64')),false);
 fs.writeFileSync(path.join(root,'node_modules/testpkg/package.json'),'{"version":"2.0.0"}');assert.deepEqual(missingDependencies(root),['testpkg']);
});
test('shareable setup log allows only safe structured metadata, rotates and excludes credentials, topic and file paths',t=>{
 const root=fixture(t),write=createSetupLogger(root,{maxBytes:250,now:()=>new Date('2026-12-24T00:00:00Z')});
 const unsafe='private topic Authorization: Bearer abc123 https://username:password@example.com/?token=private';
 const summary=safeNpmSummary('added 26 packages\nnpm error code EACCES\n'+unsafe);assert.deepEqual(summary,{added:26,errorCode:'EACCES'});
 write('startup',{node:'24.1.0',npm:'11.1.0',message:unsafe,reason:unsafe,topic:unsafe,root,token:unsafe});
 write('dependency-result',{...summary,success:false,exitCode:1,raw:unsafe});write('ready',{port:3000});write('ready',{port:3001});
 const files=['logs/setup.log','logs/setup.log.1'].map(f=>path.join(root,f)).filter(f=>fs.existsSync(f));assert.ok(files.length>=1);
 const combined=files.map(f=>fs.readFileSync(f,'utf8')).join('\n');assert.match(combined,/ready|dependency-result/);assert.doesNotMatch(combined,/private|Bearer|username|password|token|fixture/);assert.ok(!combined.includes(root));
});
