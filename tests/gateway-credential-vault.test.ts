import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {createGatewayCredentialVault,normalizeGatewayCredentialScope,type GatewayCredentialProtector} from '../src/server/gatewayCredentialVault';
const base='http://127.0.0.1:31415',model='auto',key='synthetic-test-key-123';
const encryptionKey=randomBytes(32);
const protector:GatewayCredentialProtector={
 protect(plain){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',encryptionKey,iv),body=Buffer.concat([cipher.update(plain),cipher.final()]);return Buffer.concat([iv,cipher.getAuthTag(),body]);},
 unprotect(data){const decipher=createDecipheriv('aes-256-gcm',encryptionKey,data.subarray(0,12));decipher.setAuthTag(data.subarray(12,28));return Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]);},
};
function fixture(fn:(dir:string,file:string)=>void){const parent=fs.mkdtempSync(path.join(os.tmpdir(),'brief-vault-test-')),dir=path.join(parent,'vault'),file=path.join(dir,'gateway-credential.json');try{fn(dir,file);}finally{fs.rmSync(parent,{recursive:true,force:true});}}
test('encrypted opt-in key survives a new vault instance, only matching scope retrieves key',()=>fixture((directory,file)=>{
 const v=createGatewayCredentialVault({directory,protector});
 assert.deepEqual(v.status(),{supported:true,hasSaved:false});assert.equal(fs.existsSync(directory),false);
 const saved=v.remember({baseUrl:base,model,apiKey:key});
 assert.deepEqual(saved,{supported:true,hasSaved:true,endpoint:base+'/v1',model});
 const persisted=fs.readFileSync(file,'utf8');assert.doesNotMatch(persisted,new RegExp(key));assert.doesNotMatch(persisted,/127\.0\.0\.1|auto/);
 assert.deepEqual(Object.keys(JSON.parse(persisted)).sort(),['dpapi','version']);
 if(process.platform!=='win32')assert.equal(fs.statSync(file).mode&0o777,0o600);
 assert.equal(v.matchingKey(base+'/v1/',model),key);
 assert.equal(v.matchingKey('http://localhost:31415/v1',model),undefined);
 assert.equal(v.matchingKey('http://127.0.0.1:31416/v1',model),undefined);
 assert.equal(v.matchingKey(base+'/other/v1',model),undefined);
 assert.equal(v.matchingKey(base,'different'),undefined);
 assert.equal(v.matchingKey('https://provider.com/v1',model),undefined);
 const reloaded=createGatewayCredentialVault({directory,protector});assert.equal(reloaded.matchingKey(base,model),key);
 assert.equal(JSON.stringify(reloaded.status()).includes(key),false);
 assert.equal(JSON.stringify(reloaded.status()).includes('dpapi'),false);
 assert.deepEqual(v.forget(),{supported:true,hasSaved:false});assert.equal(fs.existsSync(file),false);
 assert.equal(reloaded.matchingKey(base,model),undefined);
}));
test('unsupported platform never writes a plaintext fallback or key file',()=>fixture(directory=>{
 const v=createGatewayCredentialVault({directory,protector:null});assert.deepEqual(v.status(),{supported:false,hasSaved:false});
 assert.throws(()=>v.remember({baseUrl:base,model,apiKey:key}),/session key/);
 assert.equal(v.matchingKey(base,model),undefined);assert.equal(fs.existsSync(directory),false);
}));
test('rejects unsafe endpoint, query, credentials, nonloopback and model values',()=>fixture(directory=>{
 const v=createGatewayCredentialVault({directory,protector});
 for(const baseUrl of ['file:///etc/passwd','http://127.0.0.1:31415/v1?key=secret','http://127.0.0.1:31415/v1#x','http://user:pass@localhost:31415','https://provider.com/v1','http://192.168.1.2:31415','http://127.0.0.1:31415/%2fprivate','http://169.254.169.254/v1']){
  assert.throws(()=>v.remember({baseUrl,model,apiKey:key}));assert.equal(v.matchingKey(baseUrl,model),undefined);
 }
 for(const badModel of ['','model\nheader','sk-example-secret','freellmapi-token', 'a'.repeat(201)])assert.throws(()=>v.remember({baseUrl:base,model:badModel,apiKey:key}));
 for(const badKey of ['','a\nb','a b','local','x'.repeat(8193)])assert.throws(()=>v.remember({baseUrl:base,model,apiKey:badKey}));
 assert.equal(fs.existsSync(directory),false);
 assert.deepEqual(normalizeGatewayCredentialScope('localhost:31415/v1/','auto'),{endpoint:'http://localhost:31415/v1',model:'auto'});
}));
test('corrupt encrypted envelope fails closed without returning stale cached key',()=>fixture((directory,file)=>{
 const v=createGatewayCredentialVault({directory,protector});v.remember({baseUrl:base,model,apiKey:key});
 fs.writeFileSync(file,JSON.stringify({version:1,dpapi:'AAAA'}));
 assert.equal(v.matchingKey(base,model),undefined);assert.deepEqual(v.status(),{supported:true,hasSaved:false,unreadable:true});
 assert.equal(JSON.stringify(v.status()).includes('AAAA'),false);
 v.forget();assert.equal(fs.existsSync(file),false);
}));
test('failed encrypt or round-trip verification preserves previous encrypted record',()=>fixture((directory,file)=>{
 const v=createGatewayCredentialVault({directory,protector});v.remember({baseUrl:base,model,apiKey:key});const bytes=fs.readFileSync(file);
 const fails=createGatewayCredentialVault({directory,protector:{protect(){throw Error('test internal secret');},unprotect:protector.unprotect}});
 assert.throws(()=>fails.remember({baseUrl:base,model,apiKey:'replacement'}),/No plaintext/);assert.deepEqual(fs.readFileSync(file),bytes);
 const corrupt=createGatewayCredentialVault({directory,protector:{protect(){return Buffer.from('invalid ciphertext');},unprotect:protector.unprotect}});
 assert.throws(()=>corrupt.remember({baseUrl:base,model,apiKey:'replacement'}),/not replaced/);assert.deepEqual(fs.readFileSync(file),bytes);
 assert.equal(v.matchingKey(base,model),key);
}));
test('credential symlink is never overwritten/read or deleted', {skip:process.platform==='win32'},()=>fixture((directory,file)=>{
 fs.mkdirSync(directory);const other=path.join(directory,'untouched');fs.writeFileSync(other,'unrelated');fs.symlinkSync(other,file);
 const v=createGatewayCredentialVault({directory,protector});
 assert.equal(v.matchingKey(base,model),undefined);assert.equal(v.status().unreadable,true);
 assert.throws(()=>v.remember({baseUrl:base,model,apiKey:key}),/Could not securely save/);
 assert.throws(()=>v.forget(),/Could not remove/);assert.equal(fs.readFileSync(other,'utf8'),'unrelated');assert.equal(fs.lstatSync(file).isSymbolicLink(),true);
}));
