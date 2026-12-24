/** Sanitized update diagnostics and local-only rate-limit holds. No secrets, raw
 * provider bodies, URL credentials, or user content are stored here. */
import fs from 'node:fs/promises';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
export class UpdateTransportError extends Error {
 constructor(code,message,{status=0,retryAt,transient=false}={}){super(message);this.name='UpdateTransportError';this.code=code;this.status=status;this.retryAt=retryAt;this.transient=transient;}
}
const retryIso=(value,now)=>{const number=Number(value);let ms;if(typeof value==='string'&&/^\d+$/.test(value))ms=now+number*1000;else if(value)ms=Date.parse(value);return Number.isFinite(ms)&&ms>now?ms:0;};
export function updateHttpError(response,now=Date.now()){
 const status=response.status,remain=response.headers.get('x-ratelimit-remaining'),reset=response.headers.get('x-ratelimit-reset'),retry=response.headers.get('retry-after');
 if(status===429||status===403&&(remain==='0'||retry!==null)){
  const resetMs=reset&&/^\d+$/.test(reset)?Number(reset)*1000:0;
  const reported=Math.max(retryIso(retry,now),resetMs>now&&Number.isFinite(resetMs)?resetMs:0);
  const at=new Date(reported>now&&reported<=8640000000000000?reported:now+3600000).toISOString();
  return new UpdateTransportError('rate-limited','GitHub’s anonymous update-request limit has been reached. Wait until the displayed retry time. No files changed.',{status,retryAt:at});
 }
 if(status===401||status===403)return new UpdateTransportError('access-denied','The official update service refused access. Check repository accessibility or use the official manual download. No files changed.',{status});
 if(status===404||status===410)return new UpdateTransportError('not-found','The published update could not be found. Verify the official repository and try again later. No files changed.',{status});
 if(status>=500&&status<=599)return new UpdateTransportError('service-unavailable','GitHub’s update service is temporarily unavailable. Retry later. No files changed.',{status,transient:true});
 return new UpdateTransportError('http-error','The official update service returned HTTP '+status+'. No files changed.',{status});
}
export function updateNetworkError(error){
 if(error instanceof UpdateTransportError)return error;
 const code=error?.cause?.code||error?.code||'';
 if(code==='ENOTFOUND'||code==='EAI_AGAIN')return new UpdateTransportError('dns','The official GitHub update host could not be resolved. Check internet or DNS connectivity. No files changed.',{transient:code==='EAI_AGAIN'});
 if(['ETIMEDOUT','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT'].includes(code)||error?.name==='TimeoutError'||error?.name==='AbortError')return new UpdateTransportError('timeout','The official update request timed out. Check connectivity and try again. No files changed.',{transient:true});
 if(['ECONNRESET','ECONNREFUSED','EHOSTUNREACH','ENETUNREACH','UND_ERR_SOCKET'].includes(code))return new UpdateTransportError('connection','Could not connect to the official update service. Check internet connectivity. No files changed.',{transient:code==='ECONNRESET'||code==='UND_ERR_SOCKET'});
 return new UpdateTransportError('connection','Could not reach or verify the official update service. No files changed.');
}
export function safeUpdateFailure(error){
 if(error instanceof UpdateTransportError)return {code:error.code,error:error.message,...(error.retryAt?{retryAt:error.retryAt}:{}),status:error.status===429||error.code==='rate-limited'?429:error.status===403?403:502};
 // Git transport uses its own documented safe codes; never expose raw git stderr.
 const gitCode=typeof error?.code==='string'?error.code:'';
 const messageByCode={
  'GIT_DNS':'Git could not resolve the official GitHub host. Check internet or DNS connectivity. No files changed.',
  'GIT_TIMEOUT':'The official Git update request timed out. No files changed.',
  'GIT_ACCESS_DENIED':'The official Git service refused access. No files changed.',
  'GIT_INVALID_SHA':'Git could not verify the expected public release. No files changed.',
  'GIT_INVALID_REF':'Git could not verify the expected repository branch. No files changed.',
  'GIT_INVALID_TREE':'Git returned an invalid or unsafe source tree. No files changed.',
  'GIT_LIMIT':'The official Git release exceeded the safe download limit. Existing installation unchanged.',
  'GIT_UNAVAILABLE':'The installed Git program could not be started. No files changed.',
  'GIT_FAILED':'The official Git request failed. Check connectivity and try again later. No files changed.',
 };
 return {code:messageByCode[gitCode]?gitCode:'verification-failed',error:messageByCode[gitCode]||'The official update could not be verified. The existing installation is unchanged.',status:gitCode==='GIT_ACCESS_DENIED'?403:502};
}
const sha=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const iso=v=>typeof v==='string'&&v.length<=30&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():undefined;
function normalize(data){
 if(!data||typeof data!=='object')return {};
 return {...(sha(data.lastKnownCommit)?{lastKnownCommit:data.lastKnownCommit}:{}),...(iso(data.lastCheckedAt)?{lastCheckedAt:iso(data.lastCheckedAt)}:{}),...(iso(data.blockedUntil)?{blockedUntil:iso(data.blockedUntil)}:{}),...(['git','rest'].includes(data.transport)?{transport:data.transport}:{})};
}
export async function readUpdateCheckCache(projectRoot){
 const p=path.join(projectRoot,'data','update-check.json');
 try{const dir=await fs.lstat(path.dirname(p));if(!dir.isDirectory()||dir.isSymbolicLink())return {};const st=await fs.lstat(p);if(!st.isFile()||st.isSymbolicLink()||st.size>4096)return {};return normalize(JSON.parse(await fs.readFile(p,'utf8')));}catch{return {};}
}
export async function writeUpdateCheckCache(projectRoot,data){
 const dir=path.join(projectRoot,'data');
 try{await fs.mkdir(dir,{recursive:true});const stat=await fs.lstat(dir);if(!stat.isDirectory()||stat.isSymbolicLink())return false;const target=path.join(dir,'update-check.json');try{const old=await fs.lstat(target);if(!old.isFile()||old.isSymbolicLink())return false;}catch(e){if(e.code!=='ENOENT')return false;}
  const temp=path.join(dir,'update-check-'+randomBytes(6).toString('hex')+'.tmp');try{await fs.writeFile(temp,JSON.stringify(normalize(data))+'\n',{flag:'wx',mode:0o600});await fs.rename(temp,target);return true;}finally{await fs.unlink(temp).catch(()=>{});}
 }catch{return false;}
}
export function cachedUpdateHold(data,now=Date.now()){
 const cache=normalize(data),until=Date.parse(cache.blockedUntil||'');if(!Number.isFinite(until)||until<=now)return null;
 return {code:'rate-limited',error:'GitHub’s update-request limit is active. Another check has not been sent. Wait until the displayed retry time. No files changed.',retryAt:cache.blockedUntil,...(cache.lastKnownCommit?{lastKnownCommit:cache.lastKnownCommit}:{}),...(cache.lastCheckedAt?{lastCheckedAt:cache.lastCheckedAt}:{}),status:429};
}
