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
  if (!Array.isArray(body.tags) || body.tags.length>20 || body.tags.some((v:any)=>typeof v!=='string'||v.length>80)) throw new Error('Invalid tags.');
  if (body.operation==='publish' && body.confirmed!==true) throw new Error('Confirm the exact article and destination.');
  return {schema:body.schema,operation:body.operation,slug:body.slug,canonical:body.canonical,html:body.html,title:body.title,
    description:body.description,category:body.category,author:body.author,date:body.date,readTime:body.readTime,tags:body.tags};
}
export async function sendFoundForward(body:any,token:string|undefined,transport:typeof fetch=fetch,base=FOUND_FORWARD_BASE) {
  const origin=validatedPublisherOrigin(base);
  const payload=validPublishRequest(body,origin);
  if (!token || !/^[A-Za-z0-9_-]{32,256}$/.test(token)) throw new Error('Found & Forward publisher is not configured. Use the local ZIP fallback.');
  let response:Response;
  try {
    response=await transport(origin+'/publish-api.php',{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{'Authorization':'Bearer '+token,'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload)});
  } catch { throw new Error('Website connection unavailable. Check the website before retrying; no automatic retry.'); }
  if (response.status===409) throw new Error('Article slug already exists. Choose a new slug or verify a previous attempt.');
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('Website publisher rejected the request or is not installed. Use the ZIP fallback.');
  const reader=response.body?.getReader(); if(!reader)throw new Error('Invalid website response.');
  const chunks:Uint8Array[]=[]; let bytes=0;
  while(true){const {done,value}=await reader.read();if(done)break; bytes+=value.length;if(bytes>32768){await reader.cancel();throw new Error('Invalid website response.');}chunks.push(value);}
  let result:any;
  try{result=JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new Error('Invalid website response.');}
  if(result?.ok!==true || result.canonical!==payload.canonical || result.status!==(payload.operation==='check'?'available':'published')) throw new Error('Website did not confirm the expected result. Check the website before retrying.');
  return {ok:true,status:result.status,canonical:payload.canonical};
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
