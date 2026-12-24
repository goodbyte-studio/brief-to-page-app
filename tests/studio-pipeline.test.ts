import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DOMParser} from 'linkedom';
import {requestCompletion, endpointApiKey, retrySeconds} from '../src/server/aiTransport';
import {collectEvidence,rankSearchResults} from '../src/server/researchSources';
import {cleanLlmJsonText} from '../src/server/aiProvider';
import {normalizeSections} from '../src/server/articleWriter';
import {fetchPublicWebPage,extractReadableTextFromHtml,surfWebMultiQuery} from '../src/server/webSurfer';
import {generateArticleHtml,generateSchemaJson} from '../src/utils/generators';
import {importHtmlToArticle} from '../src/utils/htmlImporter';
import {STARTER_TEMPLATES} from '../src/constants/templates';
import {productOffer} from '../src/utils/offer';
import {reviewDraft} from '../src/utils/articleQuality';

const baseUrl='http://127.0.0.1:31415/v1';
const options={baseUrl, headers:{}, body:{},timeoutMs:120000};
test('server key is scoped to the exact normalized endpoint and overridable in memory',()=>{
  const env={LOCAL_AI_BASE_URL:baseUrl,LOCAL_AI_API_KEY:'test-key'};
  assert.equal(endpointApiKey(baseUrl.slice(0,-3),'local',env),'test-key');
  assert.equal(endpointApiKey(baseUrl,'temporary',env),'temporary');
  assert.equal(endpointApiKey(baseUrl+'/other','local',env),'');
  assert.equal(endpointApiKey('https://example.org/v1',undefined,env),'');
});

test('retry once on a transient response, honor Retry-After, never follow redirects',async()=>{
  let calls=0; const waits:number[]=[];
  const result=await requestCompletion({...options,fetchFn:async(_,init)=>{
    assert.equal(init?.redirect,'error');
    if (!calls++) return new Response('busy',{status:503,headers:{'Retry-After':'3'}});
    return Response.json({choices:[{message:{content:'done'}}]});
  },wait:async ms=>{waits.push(ms);}});
  assert.deepEqual(waits,[3000]);
  assert.equal(result.choices[0].message.content,'done');
  assert.equal(retrySeconds(new Date(15000).toUTCString(),10000),5);
});

test('fatal auth errors and long cooldowns do not loop or echo upstream bodies',async()=>{
  for (const status of [401,403,429]) {
    let attempts=0;
    await assert.rejects(requestCompletion({...options,fetchFn:async()=>{
      attempts++;return new Response('sensitive text',{status,headers:{'retry-after':'3'}});
    }}),(err:Error)=>!err.message.includes('sensitive text'));
    assert.equal(attempts,1);
  }
});

test('cancellation stops the router before the request starts',async()=>{
  await assert.rejects(requestCompletion({...options,signal:AbortSignal.abort(),fetchFn:async()=>assert.fail()}),{name:'AbortError'});
});

test('repair a missing comma without changing quoted text or accepting a truncated array',()=>{
  const repaired=cleanLlmJsonText('{"note":"keep ,] and }" "rows":[1,2,]}');
  assert.deepEqual(JSON.parse(repaired),{note:'keep ,] and }',rows:[1,2]});
  assert.throws(()=>JSON.parse(cleanLlmJsonText('{"rows":[{"value":1}')));
});

test('ranks topical results and ignores blocked pages, empty pins and repeated URLs',()=>{
  const results=['Black hole','Moon illusion','Optical illusion'].map(title=>({title,snippet:'',url:'https://example.org/'+title,source:'wikipedia' as const}));
  assert.deepEqual(rankSearchResults('Why does the Moon look bigger near the horizon?',results).map(r=>r.title),['Moon illusion']);
  const page={url:'https://example.org/test',domain:'example.org',title:'Moon',fetchedOk:true,content:'The Moon appears larger near the horizon. '.repeat(5)+'The effect is a matter of visual perception.',snippet:'',wordCount:20};
  const selected=collectEvidence([page,{...page,url:page.url+'#again'},{...page,url:'https://example.org/b',fetchedOk:false},{...page,content:''}],'Moon');
  assert.equal(selected.length,1);
});

test('a redirect is checked before requesting another page',async t=>{
  let requests=0;
  t.mock.method(globalThis,'fetch',async()=>{
    requests++;return new Response(null,{status:302,headers:{Location:'http://localhost/'}});});
  assert.equal((await fetchPublicWebPage('https://example.org')).fetchedOk,false);
  assert.equal(requests,1);
});

test('normalize partial model responses and preserve only known product data',()=>{
  const raw=[null, {type:'bad'}, {type:'faq',faqItems:{}},
    {id:'duplicate',type:'heading_text',heading:'First',body:'One',sourceIds:[1,1,2,99]},
    {id:'duplicate',type:'heading_text',heading:'Second',body:'Two'},
    {type:'product_pick',productName:'Lamp',productPrice:'$500',productUrl:'https://example.org/hallucinated',productVerdict:'Small.'}];
  const sections=normalizeSections(raw,1,[{name:'Lamp',productUrl:'https://example.org/verified'}]);
  assert.equal(sections.length,3);
  assert.deepEqual(sections[0].sourceIds,[1]);
  assert.equal(new Set(sections.map(s=>s.id)).size,3);
  assert.equal(sections[2].productPrice,'');
  assert.equal(sections[2].productUrl,'https://example.org/verified');
  assert.equal(normalizeSections(raw,1,[]).length,2);
});

test('source links, comparison fields and commercial data survive an HTML round trip',()=>{
  Object.assign(globalThis,{DOMParser});
  const article={...STARTER_TEMPLATES[0],sources:[{title:'A & B',uri:'https://example.org/a_b_c'}],
    sections:normalizeSections([
      {type:'heading_text',sourceIds:[1],heading:'Finding',body:'The evidence.'},
      {type:'comparison_table',heading:'Choices',comparisonRows:[{item:'A',strength:'Fast',weakness:'Cost',verdict:'Try it.'},{item:'B'}]},
      {type:'product_pick',productName:'Lamp',productVerdict:'Compact.'},
    ],1,[{name:'A'},{name:'B'},{name:'Lamp'}])};
  const html=generateArticleHtml(article);
  const doc=new DOMParser().parseFromString(html,'text/html');
  const ids=[...doc.querySelectorAll('[id]')].map(el=>el.id);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(!html.includes('<th>Retailer</th>'));
  const saved=importHtmlToArticle(html).article;
  assert.deepEqual(saved.sources,article.sources);
  assert.deepEqual(saved.sections[0].sourceIds,[1]);
  assert.equal(saved.sections[1].comparisonRows?.[0].verdict,'Try it.');
  assert.equal(saved.sections[1].comparisonRows?.[0].strength,'Fast');
  assert.equal(saved.sections[2].productRating,undefined);
  assert.deepEqual(saved.sections[2].productPros,[]);
  assert.doesNotMatch(generateSchemaJson(article),/"offers"/);
  assert.equal(productOffer('₹1,999','https://example.org')?.priceCurrency,'INR');
  assert.equal(productOffer('Check price','https://example.org'),undefined);
  assert.ok(reviewDraft(article).issues.length);
});

test('a delayed model response is cancelled by its scoped timeout, without a new request',async()=>{
 let calls=0;
 await assert.rejects(requestCompletion({...options,timeoutMs:25,fetchFn:async(_,init)=>{calls++;return new Promise<Response>((resolve,reject)=>{const timer=setTimeout(()=>resolve(Response.json({choices:[{message:{content:'too late'}}]})),200);init?.signal?.addEventListener('abort',()=>{clearTimeout(timer);reject(init.signal!.reason)},{once:true});});}}),(err:any)=>err.status===504&&/timed out/i.test(err.message));
 assert.equal(calls,1);
});


test('extracts substantial main content instead of an incidental nested article',()=>{
  const relevant='G502 HERO and G502 X are wired gaming mouse models. Compare specifications, weight and documented controls. ';
  const html='<html><title>Gaming mouse comparison</title><body><main><article><svg>'+ 'x'.repeat(1000)+'</svg><p>Related card</p></article><h1>G502 comparison</h1><p>'+relevant.repeat(5)+'</p></main></body></html>';
  const extracted=extractReadableTextFromHtml(html);
  assert.ok(extracted.text.includes('Compare specifications'));
  assert.ok(extracted.text.length>300);
});

test('source diagnostics preserve blocked references without treating them or file pages as evidence',async t=>{
  const relevant='Logitech G502 gaming mouse comparison. This official source identifies the models and describes their documented features. '.repeat(4);
  t.mock.method(globalThis,'fetch',async(url:string)=>{
    if(url==='https://example.org/blocked')return new Response(null,{status:403});
    if(url==='https://example.org/unsafe')return new Response(null,{status:302,headers:{Location:'http://localhost/'}});
    if(url==='https://example.org/official')return new Response('<html><title>G502 mouse</title><main><p>'+relevant+'</p></main></html>',{headers:{'content-type':'text/html'}});
    if(url==='https://commons.wikimedia.org/wiki/File:G502.jpg')return new Response('<html><title>G502 image file</title><main><p>'+relevant+'</p></main></html>',{headers:{'content-type':'text/html'}});
    return new Response('<html></html>',{headers:{'content-type':'text/html'}});
  });
  const report=await surfWebMultiQuery(['Logitech G502 gaming mouse'],{maxPages:4,referenceUrls:['https://example.org/blocked','https://example.org/unsafe','https://example.org/official','https://commons.wikimedia.org/wiki/File:G502.jpg']});
  assert.equal(report.pages.length,4);
  assert.match(report.pages[0].diagnostic||'',/HTTP 403/);
  assert.match(report.pages[1].diagnostic||'',/Unsafe/);
  assert.deepEqual(collectEvidence(report.pages,'Logitech G502 gaming mouse').map(s=>s.uri),['https://example.org/official']);
});

test('blocked search is stopped for the whole discovery session, while documented independent news leads are read',async t=>{
 const {createDiscoverySession}=await import('../src/server/webSurfer');
 const {discoveryQueries,normalizeDiscoveryTopic,primaryCatalogLeads}=await import('../src/server/discoveryQueries');
 const topic='Best adventrue bike 2027 in India';const query=discoveryQueries(topic,['upcoming adventure motorcycles India 2027']);
 assert.ok(query[0].includes('adventure motorcycle'));assert.ok(query[0].includes('India'));assert.ok(!query[0].includes('2027'));assert.equal(primaryCatalogLeads('Adventure riding gear India').length,0);
 const session=createDiscoverySession();let ddg=0;
 const relevant='An official adventure motorcycle announcement describes this model for India. Available details cover the current model; the future range remains unconfirmed. '.repeat(4);
 t.mock.method(globalThis,'fetch',async(url:string)=>{
   if(url.includes('duckduckgo.com')){ddg++;return new Response('<form id="challenge-form">CAPTCHA</form>',{status:202})}
   if(url.includes('wikipedia.org/w/api.php'))return Response.json({query:{search:[{title:'Unrelated TV series',snippet:'Cast and episodes'}]}});
   if(url.includes('api.gdeltproject.org'))return Response.json({articles:[{title:'Adventure motorcycle announcement India',url:'https://example.org/bike'}]});
   if(url==='https://example.org/bike')return new Response('<html><title>Adventure motorcycle announcement India</title><main>'+relevant+'</main></html>',{headers:{'content-type':'text/html'}});
   if(primaryCatalogLeads(topic).some(s=>s.url===url))return new Response('',{status:403});
   throw new Error('Unexpected external request');
 });
 const first=await surfWebMultiQuery(['retail query','second query'],{session,skipOpenFallback:true});assert.equal(first.searchDiagnostics?.[0].status,'blocked');
 const report=await surfWebMultiQuery(query,{session,topic,maxPages:5});assert.equal(ddg,1);assert.ok(report.searchDiagnostics?.some(d=>d.provider==='gdelt'&&d.status==='results'));
 assert.ok(report.searchDiagnostics?.some(d=>d.provider==='primary_catalog'&&d.status==='results'));assert.ok(report.relevantCandidateCount!>=1);
 const evidence=collectEvidence(report.pages,normalizeDiscoveryTopic(topic));assert.deepEqual(evidence.map(e=>e.uri),['https://example.org/bike']);assert.ok(!report.pages.some(p=>p.url.includes('Unrelated')));
});

test('unavailable search provider is distinguished from a valid empty result and no unrelated source is crawled',async t=>{
 const urls:string[]=[];t.mock.method(globalThis,'fetch',async(url:string)=>{urls.push(url);if(url.includes('duckduckgo'))return new Response('<html><div class="no-results">No results found</div></html>');if(url.includes('gdelt'))return new Response('',{status:503});if(url.includes('wikipedia'))return Response.json({query:{search:[{title:'Unrelated drama',snippet:'Cast of the show'}]}});throw Error('Unexpected crawl');});
 const report=await surfWebMultiQuery(['Rare kitchen appliance'],{topic:'Rare kitchen appliance in Norway'});
 assert.ok(report.searchDiagnostics?.some(d=>d.provider==='duckduckgo'&&d.status==='empty'));assert.ok(report.searchDiagnostics?.some(d=>d.provider==='gdelt'&&d.status==='unavailable'));assert.equal(report.relevantCandidateCount,0);assert.equal(report.pages.length,0);
});

test('unread merchant lead cannot turn into factual product recommendation or invented price',()=>{
 const items=normalizeSections([{type:'product_pick',productName:'Fixture',productVerdict:'Claim that we tested the product',productPros:['Invented performance'],productCons:['Invented defect'],productPrice:'$999',sourceIds:[1]}],1,[{name:'Fixture',sourceType:'merchant-lead',price:'$999',sourceUrl:'https://example.org/product-1',sourceDate:'2026-12-24',productUrl:'https://example.org/product-1',verdict:'Lead only'}]);
 assert.equal(items[0].productSourceUrl,'https://example.org/product-1');assert.equal(items[0].productSourceType,'merchant-lead');assert.equal(items[0].productPrice,'');assert.deepEqual(items[0].productPros,[]);assert.match(items[0].productVerdict||'',/Listing lead only/);assert.doesNotMatch(items[0].productVerdict||'',/tested/);
});

test('writer-owned retry policy prevents duplicate transport attempts and marks only transient failures',async()=>{
 let calls=0;await assert.rejects(requestCompletion({...options,retryTransient:false,fetchFn:async()=>{calls++;return new Response('',{status:503})}}),(e:any)=>e.retryable===true);assert.equal(calls,1);
 calls=0;await assert.rejects(requestCompletion({...options,fetchFn:async()=>{calls++;return new Response('',{status:429,headers:{'retry-after':'1'}})}}),(e:any)=>e.status===429&&e.retryable===false);assert.equal(calls,1);
});
