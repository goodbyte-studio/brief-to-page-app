import {lookup} from 'node:dns/promises';
import {request as httpsRequest} from 'node:https';
import {isIP} from 'node:net';
import {checkServerIdentity as requirePublisherCert} from 'node:tls';
import {createHash,randomBytes} from 'node:crypto';
/** Explicit, fixed-origin publishing bridge. Never forwards a credential to an arbitrary URL. */
export const FOUND_FORWARD_BASE = 'https://foundnforward.42web.io';
export const FOUND_FORWARD_ENDPOINT = FOUND_FORWARD_BASE + '/publish-api.php';

export function validatedPublisherOrigin(raw:string) {
  const u=new URL(raw);
  if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||u.port||!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(u.hostname)||/\.(local|internal|localhost)$/i.test(u.hostname))throw new Error('Use an explicitly configured public HTTPS website origin.');
  return u.origin;
}
export function validPublishRequest(body:any,base=FOUND_FORWARD_BASE) {
  if (!body || typeof body !== 'object' || !['check','publish'].includes(body.operation) ||
      body.schema !== 'brief-found-forward-v1' ||
      typeof body.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.slug) || body.slug.length > 100 ||
      body.canonical !== base + '/blog/' + body.slug + '.html' ||
      typeof body.html !== 'string' || Buffer.byteLength(body.html) > 10000000 ||
      !body.html.startsWith('<!doctype html>')) throw new Error('Invalid Found & Forward article or destination.');
  for (const [k,n] of Object.entries({title:180,description:600,category:100,author:100,date:40,readTime:50})) {
    if (typeof body[k] !== 'string' || body[k].length>n || (k==='title'&&!body[k].trim())) throw new Error('Invalid article metadata.');
  }
  if (typeof body.draftId!=='string'||!body.draftId||body.draftId.length>200||typeof body.themeId!=='string'||!body.themeId||body.themeId.length>200)throw new Error('Select a stable draft and site theme.');
  if (!Array.isArray(body.tags) || body.tags.length>20 || body.tags.some((v:any)=>typeof v!=='string'||v.length>80)) throw new Error('Invalid tags.');
  if (body.operation==='publish' && body.confirmed!==true) throw new Error('Confirm the exact article and destination.');
  return {schema:body.schema,operation:body.operation,slug:body.slug,canonical:body.canonical,html:body.html,title:body.title,
    description:body.description,category:body.category,author:body.author,date:body.date,readTime:body.readTime,tags:body.tags,draftId:body.draftId,themeId:body.themeId};
}
export async function sendFoundForward(body:any,token:string|undefined,transport:typeof fetch=pinnedHttps,base=FOUND_FORWARD_BASE) {
  const origin=validatedPublisherOrigin(base);
  const payload=validPublishRequest(body,origin);
  if (!token || !/^[A-Za-z0-9_-]{32,256}$/.test(token)) throw new Error('Found & Forward publisher is not configured. Use the local ZIP fallback.');
  let response:Response;
  try {
    response=await transport(origin+'/publish-api.php',{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{'Authorization':'Bearer '+token,'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({...payload,...(payload.operation==='publish'?{remoteReceipt:body.remoteReceipt}: {})})});
  } catch { throw new Error('Website connection unavailable. Check the website before retrying; no automatic retry.'); }
  if (response.status===409) throw new Error('Article slug already exists. Choose a new slug or verify a previous attempt.');
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Website publisher rejected the request or is not installed. Use the ZIP fallback.');
  const reader=response.body?.getReader(); if(!reader)throw new Error('Invalid website response.');
  const chunks:Uint8Array[]=[]; let bytes=0;
  while(true){const {done,value}=await reader.read();if(done)break; bytes+=value.length;if(bytes>32768){await reader.cancel();throw new Error('Invalid website response.');}chunks.push(value);}
  let result:any;
  try{result=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new Error('Invalid website response.');}
  if(result?.ok!==true || result.canonical!==payload.canonical || result.status!==(payload.operation==='check'?'available':'published')) throw new Error('Website did not confirm the expected result. Check the website before retrying.');
  if(payload.operation==='check'&&(typeof result.receipt!=='string'||!/^\d{10}\.[a-f0-9]{64}$/.test(result.receipt)))throw new Error('Website did not return a valid content-bound check receipt.');
  return {ok:true,status:result.status,canonical:payload.canonical,receipt:payload.operation==='check'?result.receipt:undefined};
}

/** The browser supplies only a requested site; locally configured exact origins
 * are the entire endpoint allowlist. Never accept a browser-provided token/URL. */
export function selectPublisher(body:any,env:NodeJS.ProcessEnv) {
  const base=validatedPublisherOrigin(body?.site||FOUND_FORWARD_BASE);
  if(base===FOUND_FORWARD_BASE)return {base,token:env.FOUND_FORWARD_PUBLISH_TOKEN};
  let options:any;
  try{options=JSON.parse(env.CUSTOM_PUBLISH_TARGETS_JSON||'{}');}catch{throw new Error('Custom website publisher configuration is invalid.');}
  if(!options||typeof options!=='object'||!Object.hasOwn(options,base)||typeof options[base]!=='string')throw new Error('This website has no configured private publisher. Add its exact HTTPS origin/token locally or use ZIP export.');
  return {base,token:options[base] as string};
}

/** Only globally routable unicast addresses: conservative exclusion of special
 * purpose, transition, documentation, multicast, local and mapped ranges. */
export function isPublicPublisherIp(address:string):boolean {
  const kind=isIP(address);
  if(kind===4){
    const [a,b,c]=address.split('.').map(Number);
    return !([0,10,127].includes(a)||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||
      (a===172&&b>=16&&b<=31)||(a===192&&(b===168||(b===0&&(c===0||c===2))||(b===88&&c===99)))||
      (a===198&&([18,19].includes(b)||(b===51&&c===100)))||(a===203&&b===0&&c===113));
  }
  if(kind!==6||address.includes('%'))return false;
  const canon=new URL('http://['+address+']/').hostname.slice(1,-1).toLowerCase();
  const [a,b]=canon.split(':').map(v=>parseInt(v||'0',16));
  return a>=0x2000&&a<=0x3fff&&!(a===0x2001&&(b<0x0200||b===0x0db8))&&a!==0x2002&&a!==0x3fff;
}
type Address={address:string;family:number};
export async function resolvePinnedAddress(hostname:string,resolver:(host:string)=>Promise<Address[]>=h=>lookup(h,{all:true,verbatim:true})) {
  let timer:ReturnType<typeof setTimeout>|undefined;
  const addresses=await Promise.race([resolver(hostname),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('DNS timed out')),5000);})]).finally(()=>clearTimeout(timer));
  if(!addresses.length||addresses.some(a=>!isPublicPublisherIp(a.address)||isIP(a.address)!==a.family))throw Error('Publisher domain has a non-public or invalid DNS address.');
  // Pin one of the validated results, no second DNS resolution or fallback.
  return addresses[0];
}
/** Called from a later stream event: never throw outside the request promise. */
export function settlePublisherResponse(status:unknown,contentType:string,body:Buffer,resolve:(response:Response)=>void,reject:(reason:unknown)=>void) {
  try {
    if(typeof status!=='number'||!Number.isInteger(status)||(status!==200&&(status<400||status>599)))throw Error('Unexpected publisher HTTP status.');
    resolve(new Response(body.toString('utf8'),{status,headers:{'content-type':contentType}}));
  } catch(error) { reject(error); }
}
export const pinnedHttps:typeof fetch=async(input,init)=>{
  const u=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
  if(validatedPublisherOrigin(u.origin)!==u.origin||u.pathname!=='/publish-api.php'||u.search||u.hash||init?.method!=='POST'||typeof init.body!=='string')throw Error('Invalid publisher request');
  const pin=await resolvePinnedAddress(u.hostname);
  const headers=Object.fromEntries(new Headers(init.headers));
  headers['content-length']=String(Buffer.byteLength(init.body));
  const payload=init.body;
  return await new Promise<Response>((resolve,reject)=>{
    // Passing a numeric approved address avoids a second lookup; SNI and
    // certificate verification retain the original exact hostname.
    const req=httpsRequest({hostname:pin.address,port:443,path:u.pathname,method:'POST',servername:u.hostname,
      rejectUnauthorized:true,headers:{...headers,host:u.hostname},agent:false,
      checkServerIdentity:(_host,cert)=>requirePublisherCert(u.hostname,cert)},res=>{
      const chunks:Buffer[]=[];let size=0;
      res.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>32768){req.destroy(Error('Response too large'));return;}chunks.push(chunk);});
      res.on('error',reject);
      res.on('end',()=>settlePublisherResponse(res.statusCode,String(res.headers['content-type']||''),Buffer.concat(chunks),resolve,reject));
    });
    const deadline=setTimeout(()=>req.destroy(Error('Publisher request timed out')),25000);
    const abort=()=>req.destroy(Error('Publisher request cancelled'));
    init.signal?.addEventListener('abort',abort,{once:true});
    if(init.signal?.aborted)abort();
    req.on('error',reject);req.on('close',()=>{clearTimeout(deadline);init.signal?.removeEventListener('abort',abort);});
    req.end(payload);
  });
};
export function localPublisherOrigin(remote:string|undefined,headers:Record<string,unknown>,json:boolean) {
  const host=headers.host;
  return ['127.0.0.1','::1','::ffff:127.0.0.1'].includes(remote||'')&&typeof host==='string'&&/^(?:127\.0\.0\.1|localhost):[0-9]+$/.test(host)
    &&headers.origin==='http://'+host&&json&&!Object.keys(headers).some(k=>/^(?:forwarded|x-forwarded-|x-real-ip|via)/i.test(k));
}
export function publisherFingerprint(body:any,base:string) {
 const {operation,...snapshot}=validPublishRequest(body,base);
 return createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
}
export function createPublisherReceipts(now=()=>Date.now()){
 const pending=new Map<string,{fingerprint:string;expires:number;remoteReceipt:string}>();
 return {
  issue(body:any,base:string,remoteReceipt:string){for(const [key,value] of pending)if(value.expires<now())pending.delete(key);
   while(pending.size>=100)pending.delete(pending.keys().next().value!);
   const receipt=randomBytes(32).toString('hex');
   pending.set(receipt,{fingerprint:publisherFingerprint(body,base),expires:now()+5*60*1000,remoteReceipt});return receipt;},
  consume(body:any,base:string){const key=body?.receipt;if(typeof key!=='string')throw Error('Check this exact article before publishing.');
   const record=pending.get(key);pending.delete(key);
   if(!record||record.expires<now()||record.fingerprint!==publisherFingerprint(body,base))throw Error('Article or destination changed; check again before publishing.');return record.remoteReceipt;}
 };
}
