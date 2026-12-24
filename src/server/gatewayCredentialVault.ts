import fs from 'node:fs';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {validateCustomAiEndpointUrl} from './urlSafety';

const MAX_KEY=8192,MAX_FILE=64*1024;
const FILE='gateway-credential.json';
const VERSION=1;
export interface GatewayCredentialStatus {supported:boolean;hasSaved:boolean;endpoint?:string;model?:string;unreadable?:boolean}
export interface GatewayCredentialProtector {protect(plaintext:Buffer):Buffer;unprotect(ciphertext:Buffer):Buffer}
type Payload={version:1;endpoint:string;model:string;apiKey:string};
type Options={directory?:string;protector?:GatewayCredentialProtector|null};

/** Never disclose the supplied URL/model in validation errors. */
export function normalizeGatewayCredentialScope(baseUrl:unknown,model:unknown):{endpoint:string;model:string}{
 if(typeof baseUrl!=='string'||baseUrl.length>512||/[?#\\%\x00-\x1f\x7f]/.test(baseUrl))throw Error('Enter a clean local gateway base URL without credentials, query or fragment.');
 let endpoint:string;
 try{endpoint=validateCustomAiEndpointUrl(baseUrl.trim(),true);}catch{throw Error('Enter a valid local gateway base URL.');}
 const url=new URL(endpoint);
 // Saved credentials only for the direct loopback service. Other providers remain session-only.
 if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||!['http:','https:'].includes(url.protocol)||url.username||url.password||!/^\/[A-Za-z0-9_./-]*$/.test(url.pathname))throw Error('Secure saved keys are available for loopback gateways only; use a session key for other servers.');
 if(typeof model!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.:/@+-]{0,199}$/.test(model.trim())||/^(?:sk-|freellmapi-)/i.test(model.trim()))throw Error('Enter a valid model ID.');
 return {endpoint,model:model.trim()};
}
function validKey(input:unknown):string{
 if(typeof input!=='string'||input.length>MAX_KEY||!/^[\x21-\x7e]+$/.test(input.trim()))throw Error('Enter a valid API key.');
 const key=input.trim();if(key==='local')throw Error('Enter the actual gateway API key.');
 return key;
}
/** Use Windows DPAPI CurrentUser. The static command never contains user credentials.
 * All protected/natural bytes travel on stdin/stdout, not argv, logs or a temporary file. */
function windowsDpapi():GatewayCredentialProtector|null{
 if(process.platform!=='win32')return null;
 const root=process.env.SystemRoot||process.env.WINDIR;
 if(!root||!path.win32.isAbsolute(root))return null;
 const exe=path.win32.join(root,'System32','WindowsPowerShell','v1.0','powershell.exe');
 if(!fs.existsSync(exe))return null;
 function invoke(operation:'Protect'|'Unprotect',input:Buffer){
  const script=`$ErrorActionPreference='Stop'; try { Add-Type -AssemblyName System.Security; $in=[Convert]::FromBase64String([Console]::In.ReadToEnd().Trim()); $entropy=[Text.Encoding]::UTF8.GetBytes('BriefToPage-GatewayCredential-v1'); $out=[System.Security.Cryptography.ProtectedData]::${operation}($in,$entropy,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($out)) } catch { exit 1 }`;
  const result=spawnSync(exe,['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{input:input.toString('base64'),encoding:'utf8',windowsHide:true,shell:false,timeout:10000,maxBuffer:MAX_FILE});
  if(result.error||result.status!==0||typeof result.stdout!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(result.stdout.trim()))throw Error('Windows secure credential storage unavailable.');
  const output=Buffer.from(result.stdout.trim(),'base64');if(!output.length||output.length>MAX_FILE)throw Error('Windows secure credential storage unavailable.');
  return output;
 }
 return {protect:input=>invoke('Protect',input),unprotect:input=>invoke('Unprotect',input)};
}
function defaultDirectory():string|undefined{
 if(process.platform!=='win32')return undefined;
 const local=process.env.LOCALAPPDATA;
 if(!local||!path.win32.isAbsolute(local))return undefined;
 return path.join(local,'BriefToPage');
}
function directoryReady(directory:string,create:boolean){
 if(create&&!fs.existsSync(directory))fs.mkdirSync(directory,{mode:0o700});
 const stat=fs.lstatSync(directory);if(!stat.isDirectory()||stat.isSymbolicLink())throw Error('Secure credential directory unavailable.');
}
function payloadFrom(plain:Buffer):Payload{
 if(!plain.length||plain.length>MAX_FILE)throw Error('Saved gateway credential unreadable.');
 const raw=JSON.parse(plain.toString('utf8'));
 if(raw.version!==VERSION)throw Error('Saved gateway credential unreadable.');
 const scope=normalizeGatewayCredentialScope(raw.endpoint,raw.model);
 if(scope.endpoint!==raw.endpoint||scope.model!==raw.model)throw Error('Saved gateway credential unreadable.');
 const apiKey=validKey(raw.apiKey);
 return {version:VERSION,...scope,apiKey};
}
/** Server-owned vault outside the repository. Only explicit remember() writes.
 * No plaintext fallback. CurrentUser DPAPI binds the ciphertext to this Windows user. */
export function createGatewayCredentialVault(options:Options={}){
 const directory=options.directory??defaultDirectory();
 const protector=options.protector===undefined?windowsDpapi():options.protector;
 const supported=Boolean(directory&&protector);
 const file=directory?path.join(directory,FILE):undefined;
 let cached:Payload|undefined,unreadable=false;
 let fingerprint:string|undefined;
 const status=():GatewayCredentialStatus=>({supported,hasSaved:Boolean(cached),...(cached?{endpoint:cached.endpoint,model:cached.model}:{}),...(unreadable?{unreadable:true}:{})});
 function inspect(){
  if(!supported||!directory||!file||!protector)return;
  try{
   directoryReady(directory,false);
   const st=fs.lstatSync(file);if(!st.isFile()||st.isSymbolicLink()||st.size>MAX_FILE)throw Error('Invalid saved credential file.');
   const identity=[st.size,st.mtimeMs,st.ctimeMs,st.ino].join(':');
   if(identity===fingerprint)return;
   const envelope=JSON.parse(fs.readFileSync(file,'utf8'));
   if(envelope.version!==VERSION||typeof envelope.dpapi!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(envelope.dpapi))throw Error('Invalid saved credential file.');
   const plain=protector.unprotect(Buffer.from(envelope.dpapi,'base64'));
   try{cached=payloadFrom(plain);}finally{plain.fill(0);}
   fingerprint=identity;unreadable=false;
  }catch(error){
   cached=undefined;fingerprint=undefined;
   unreadable=(error as NodeJS.ErrnoException).code!=='ENOENT';
  }
 }
 function publicStatus(){inspect();return status();}
 function remember(input:{baseUrl:unknown;model:unknown;apiKey:unknown}):GatewayCredentialStatus{
  if(!supported||!directory||!file||!protector)throw Error('Secure key storage is unavailable on this computer. Use a session key instead.');
  const scope=normalizeGatewayCredentialScope(input?.baseUrl,input?.model);
  const apiKey=validKey(input?.apiKey);
  const payload:Payload={version:VERSION,...scope,apiKey};
  const plain=Buffer.from(JSON.stringify(payload),'utf8');
  let encrypted:Buffer;
  try{encrypted=protector.protect(plain);}catch{throw Error('Secure key storage could not encrypt the key. No plaintext was saved.');}finally{plain.fill(0);}
  if(!Buffer.isBuffer(encrypted)||!encrypted.length||encrypted.length>MAX_FILE/2)throw Error('Secure key storage returned an invalid encrypted record.');
  // Verify the encrypted record can be reopened before replacing an existing one.
  try{const check=protector.unprotect(encrypted);try{const reopened=payloadFrom(check);if(reopened.endpoint!==payload.endpoint||reopened.model!==payload.model||reopened.apiKey!==payload.apiKey)throw Error('Credential round trip failed.');}finally{check.fill(0);}}
  catch{encrypted.fill(0);throw Error('Secure key storage could not verify the encrypted key. Existing saved data was not replaced.');}
  const envelope=JSON.stringify({version:VERSION,dpapi:encrypted.toString('base64')})+'\n';
  encrypted.fill(0);
  let temporary:string|undefined;
  try{
   directoryReady(directory,true);
   try{const current=fs.lstatSync(file);if(current.isSymbolicLink()||!current.isFile())throw Error('Unsafe credential file.');}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
   temporary=path.join(directory,'.gateway-'+randomBytes(16).toString('hex')+'.tmp');
   const fd=fs.openSync(temporary,'wx',0o600);
   try{fs.writeFileSync(fd,envelope,'utf8');fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
   fs.renameSync(temporary,file);temporary=undefined;
   fingerprint=undefined;inspect();
   if(!cached)throw Error('Saved credential could not be reopened.');
   return status();
  }catch{throw Error('Could not securely save the gateway key. No plaintext was written.');}
  finally{if(temporary)try{fs.unlinkSync(temporary);}catch{/* Keep encrypted temp only if file removal failed. */}}
 }
 function forget():GatewayCredentialStatus{
  if(!supported||!directory||!file)return status();
  try{
   directoryReady(directory,false);
   const stat=fs.lstatSync(file);if(!stat.isFile()||stat.isSymbolicLink())throw Error('Unsafe credential file.');
   fs.unlinkSync(file);
  }catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw Error('Could not remove the securely saved key.');}
  cached=undefined;fingerprint=undefined;unreadable=false;return status();
 }
 function matchingKey(baseUrl:unknown,model:unknown):string|undefined{
  let scope:{endpoint:string;model:string};
  try{scope=normalizeGatewayCredentialScope(baseUrl,model);}catch{return undefined;}
  inspect();
  return cached&&cached.endpoint===scope.endpoint&&cached.model===scope.model?cached.apiKey:undefined;
 }
 return {status:publicStatus,remember,forget,matchingKey};
}
