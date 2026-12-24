import assert from 'node:assert/strict';
import {once} from 'node:events';
import {test} from 'node:test';
import {app} from '../server';
import {reviewDraft} from '../src/utils/articleQuality';

test('research and writing recover from router failures without confusing articles or accepting truncated work', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); server.closeAllConnections(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const realFetch = globalThis.fetch;
  const topic = 'How a lens focuses light';
  const aiConfig = {baseUrl:'http://127.0.0.1:32011/v1',model:'test',apiKey:'test-only'};
  const submit = async (stage:string, fields:object) => {
    const res = await realFetch('http://127.0.0.1:' + address.port + '/api/auto-blog/' + stage, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({topic,aiConfig,...fields}),
    });
    return {status:res.status,data:await res.json()};
  };
  const sections = [
    {type:'key_takeaways', takeaways:['Light bends at a boundary.']},
    {type:'heading_text', heading:'Refraction', body:'Incoming rays change direction at the glass surface. '.repeat(50),sourceIds:[1]},
    {type:'heading_text', heading:'An example', body:'Imagine a distant point and a converging lens. '.repeat(50)},
    {type:'faq',faqItems:[{question:'Which lens?',answer:'A converging lens.'}]}
  ];
  const reply = (value:unknown, finish_reason='stop') => Response.json({
    model:'mock',choices:[{message:{content:JSON.stringify(value)},finish_reason}]
  });
  const prompts:string[]=[];
  t.mock.method(globalThis,'fetch',async (url:string,init:RequestInit)=>{
    assert.equal(url, aiConfig.baseUrl+'/chat/completions');
    const prompt=JSON.parse(String(init.body)).messages.at(-1).content;
    prompts.push(prompt);
    switch(prompts.length){
      case 1: return new Response(null,{status:413});
      case 2: return reply({keyFindings:['Incomplete']},'length');
      case 3: return reply({keyFindings:[null,'','Light changes direction.'],sourceIds:[1]});
      case 4: return reply({title:topic,sections:sections.slice(0,3)});
      case 5: return reply({title:topic,sections});
      default: return reply({title:topic,sections},'length');
    }
  });
  const brief=await submit('research',{enableWebSurf:false,enableStoreSearch:false,contentStyle:'explainer_guide',
    pinnedPages:[{url:'https://example.org/lens',title:'Lens',content:Array.from({length:60},(_,i)=>
      'Example '+i+' shows how a lens changes the direction of light through refraction.').join('\n')}]});
  assert.equal(brief.status,200);
  const {research}=brief.data;
  assert.deepEqual(research.keyFindings,['Light changes direction.']);
  assert.ok(prompts[1].length < prompts[0].length);
  assert.ok(prompts[2].includes('https://example.org/lens'));
  assert.equal((await submit('write',{research,topic:'Wrong topic'})).status,400);
  const draft=await submit('write',{research,targetWordCount:900});
  assert.equal(draft.status,200);
  assert.equal(draft.data.review.attempts,2);
  assert.match(prompts[4],/reader questions/);
  assert.deepEqual(draft.data.article.sections[1].sourceIds,[1]);
  assert.deepEqual(draft.data.article.sources,brief.data.sources);
  assert.equal((await submit('write',{research,targetWordCount:900})).status,502);
  assert.equal(prompts.length,7);
});

test('model discovery only reads a catalogue and explains HTTP or format failures', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); server.closeAllConnections(); });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const realFetch = globalThis.fetch;
  let count=0;
  t.mock.method(globalThis, 'fetch', async (url:string, init:RequestInit) => {
    assert.equal(url, 'http://127.0.0.1:32011/v1/models');
    assert.equal(init.method, 'GET');
    count++;
    if(count===1) return Response.json({data:[{id:'auto'},{id:'auto'},{id:'free-router'},null,{}]});
    if(count===2) return new Response('must not echo this body',{status:401});
    return Response.json({invalid:[]});
  });
  const probe = async () => {
    const r = await realFetch('http://127.0.0.1:'+address.port+'/api/ai/probe', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({baseUrl:'http://127.0.0.1:32011/v1',apiKey:'test-only'})});
    return {status:r.status,data:await r.json()};
  };
  const result = await probe();
  assert.deepEqual(result.data.models,['auto','free-router']);
  assert.equal(result.data.activeModel,'');
  assert.ok(result.data.latencyMs>=0);
  assert.match(result.data.message,/No completion sent/);
  const auth = await probe();
  assert.equal(auth.status,502);
  assert.match(auth.data.error,/Authentication rejected/);
  assert.doesNotMatch(auth.data.error,/must not echo/);
  const malformed = await probe();
  assert.equal(malformed.status,502);
  assert.match(malformed.data.error,/invalid model catalogue/);
  assert.equal(count,3);
});

test('unverified anecdotes, figures and unlinked evidence are flagged for the editor',()=>{
  const result=reviewDraft({sources:[{title:'Guide',uri:'https://example.org'}],
    sections:[{type:'heading_text',body:"I've seen a 30% gain."}]} as any);
  assert.ok(result.notes.some(n=>n.includes('anecdotes')));
  assert.ok(result.notes.some(n=>n.includes('figure')));
  assert.ok(result.notes.some(n=>n.includes('linking')));
});

test('source recovery accepts only exact claim and evidence pairs', async t => {
  const {recoverSourceLinks}=await import('../src/server/articleWriter');
  const excerpt='A convex lens can bring parallel rays to a focus.';
  const body='A converging lens focuses parallel light rays at a point.';
  const article:any={sections:[{id:'sec_1',type:'heading_text',body},{id:'sec_2',type:'heading_text',body}]};
  const input:any={research:{sources:[{uri:'https://example.org/lens',excerpt}]},
    overrides:{baseUrl:'http://127.0.0.1:32011/v1',model:'test',apiKey:'test-only'}};
  const links=[
    {sectionId:'sec_1',sourceId:1,claim:body,passage:excerpt},
    {sectionId:'sec_2',sourceId:1,claim:body,passage:excerpt+' invented'},
    {sectionId:'sec_2',sourceId:1,claim:body+' extra',passage:excerpt},
    {sectionId:'sec_2',sourceId:9,claim:body,passage:excerpt}
  ];
  const mock=t.mock.method(globalThis,'fetch',async()=>Response.json({
    choices:[{message:{content:JSON.stringify({links})}}]
  }));
  await recoverSourceLinks(article,input,2000);
  assert.deepEqual(article.sections[0].sourceIds,[1]);
  assert.equal(article.sections[1].sourceIds,undefined);
  await recoverSourceLinks(article,input,2000);
  assert.equal(mock.mock.callCount(),1);
});

test('automatic editorial intent uses whitelist fallback and manual choices remain authoritative',async t=>{
 const server=app.listen(0,'127.0.0.1');t.after(()=>{server.close();server.closeAllConnections();});await once(server,'listening');
 const address=server.address();assert.ok(address&&typeof address==='object');
 const realFetch=globalThis.fetch; const calls:string[]=[];
 t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
   assert.equal(url,'http://127.0.0.1:32011/v1/chat/completions');
   const body=JSON.parse(String(init.body)); const prompt=body.messages.at(-1).content; calls.push(prompt);
   const value=calls.length===1?{format:'not-real',styleId:'made-up'}:{detectedType:'news_analysis',keyFindings:['A general observation'],includesProducts:false};
   return Response.json({model:'mock',choices:[{message:{content:JSON.stringify(value)},finish_reason:'stop'}]});
 });
 const submit=async(format:string,style:string)=>{
 const r=await realFetch('http://127.0.0.1:'+address.port+'/api/auto-blog/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:'How to understand a bicycle brake mechanism',contentStyle:format,editorialStyle:style,workingTitleOverride:format==='auto'?'':'Understanding a bicycle brake mechanism',enableWebSurf:false,enableStoreSearch:false,aiConfig:{baseUrl:'http://127.0.0.1:32011/v1',model:'test',apiKey:'test-only'}})});
 assert.equal(r.status,200);return (await r.json()).research;
 };
 const auto=await submit('auto','auto');assert.equal(auto.detectedType,'howto_tutorial');assert.equal(auto.editorialIntent.formatSource,'fallback');assert.equal(auto.editorialIntent.styleId,'technical_authority');assert.equal(auto.editorialIntent.styleSource,'fallback');
 const manual=await submit('explainer_guide','conversational_essay');assert.equal(manual.detectedType,'explainer_guide');assert.equal(manual.editorialIntent.styleId,'conversational_essay');assert.equal(manual.editorialIntent.formatSource,'manual');assert.equal(manual.editorialIntent.styleSource,'manual');assert.equal(calls.length,3);
});

test('research router timeout preserves readable evidence as an explicitly labeled fallback brief',async t=>{
 const server=app.listen(0,'127.0.0.1');t.after(()=>{server.close();server.closeAllConnections();});await once(server,'listening');const address=server.address();assert.ok(address&&typeof address==='object');const realFetch=globalThis.fetch;
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;if(calls===1)return Response.json({choices:[{message:{content:JSON.stringify({format:'explainer_guide',styleId:'technical_authority',workingTitle:'How a lens focuses light'})}}]});return new Response('',{status:504,headers:{'Retry-After':'120'}})});
 const r=await realFetch('http://127.0.0.1:'+address.port+'/api/auto-blog/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic:'How a lens focuses light',editorialStyle:'auto',contentStyle:'auto',enableWebSurf:false,enableStoreSearch:false,pinnedPages:[{url:'https://example.org/lens',title:'Lens focusing light',wordCount:100,content:'A lens focuses light by refraction. Light rays bend at the surface of glass. '.repeat(40)}],aiConfig:{baseUrl:'http://127.0.0.1:32011/v1',model:'test',apiKey:'test-only'}})});
 assert.equal(r.status,200);const data=await r.json();assert.equal(data.researchFallback,true);assert.ok(data.research.sources.some((e:any)=>e.uri==='https://example.org/lens'));assert.match(data.browseLog.join(' '),/retained|Retained/);assert.equal(calls,2);
});

test('topic alone discovers usable web sources and retains blocked-page diagnostics, then writes with automatic length', async t=>{
 const server=app.listen(0,'127.0.0.1');t.after(()=>{server.close();server.closeAllConnections()});await once(server,'listening');const address=server.address();assert.ok(address&&typeof address==='object');
 const realFetch=globalThis.fetch,topic='How a lens focuses light',aiConfig={baseUrl:'http://127.0.0.1:32011/v1',model:'test',apiKey:'test-only'};const html='<html><title>How a lens focuses light</title><meta property="og:image" content="https://example.org/images/lens.jpg"><meta property="og:image:alt" content="Lens on optical bench"><main><article><svg>'+ 'x'.repeat(900)+'</svg></article><h1>Lens focusing</h1><p>'+ 'A lens refracts light and changes ray direction to focus a distant object. '.repeat(8)+'</p></main></html>';
 let models=0;const prompts:string[]=[];
 t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
   if(url===aiConfig.baseUrl+'/chat/completions'){
      models++;prompts.push(JSON.parse(String(init.body)).messages.at(-1).content);
      const data=models===1?{format:'explainer_guide',styleId:'editorial_journalist',workingTitle:topic,targetWords:700,queries:['lens focuses light']}:
        models===2?{detectedType:'explainer_guide',keyFindings:['A lens changes ray direction through refraction.'],sourceIds:[1],includesProducts:false}:
        {title:topic,description:'Learn how a lens changes the direction of light and why focus depends on shape and distance using clear examples.',sections:[{type:'key_takeaways',takeaways:['A lens changes ray direction.']},{type:'heading_text',heading:'Refraction',body:'Incoming light rays change direction at the glass boundary. '.repeat(67),sourceIds:[1]},{type:'heading_text',heading:'An example',body:'Imagine a distant point and a simple converging lens. '.repeat(28)},{type:'faq',faqItems:[{question:'Which lens can focus distant light?',answer:'A converging lens.'}]}]};
      return Response.json({model:'mock',choices:[{message:{content:JSON.stringify(data)},finish_reason:'stop'}]});
   }
   if(url.includes('duckduckgo.com'))return new Response('<a class="result__a" href="https://example.org/lens">How a lens focuses light</a><a class="result__a" href="https://example.org/blocked">Lens refraction and light</a>');
   if(url==='https://example.org/lens')return new Response(html,{headers:{'content-type':'text/html'}});
   if(url==='https://example.org/blocked')return new Response(null,{status:403});
   if(url.includes('hn.algolia'))return Response.json({hits:[]});
   if(url.includes('api.gdelt'))return Response.json({articles:[]});
   if(url.includes('wikipedia'))return Response.json({query:{search:[]}});
   throw Error('Unexpected request: '+url);
 });
 const submit=async(stage:string,body:object)=>{const r=await realFetch('http://127.0.0.1:'+address.port+'/api/auto-blog/'+stage,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic,aiConfig,...body})});return {status:r.status,data:await r.json()};};
 const research=await submit('research',{editorialStyle:'auto',contentStyle:'auto',enableRecentTrends:true});assert.equal(research.status,200,JSON.stringify(research.data));
 assert.equal(research.data.research.editorialIntent.targetWords,700);assert.equal(research.data.research.sources.length,1);assert.equal(research.data.research.sourceImageLeads[0].imageUrl,'https://example.org/images/lens.jpg');assert.equal(research.data.research.sourceImageLeads[0].rights,'unknown');assert.ok(research.data.pagesRead.some((p:any)=>p.diagnostic?.includes('HTTP 403')));
 const written=await submit('write',{research:research.data.research,targetWordCount:research.data.research.editorialIntent.targetWords});assert.equal(written.status,200,JSON.stringify(written.data));assert.equal(written.data.article.targetWordCount,700);assert.equal(written.data.article.sources.length,1);assert.equal(written.data.article.researchEvidence.sourceImageLeads[0].alt,'Lens on optical bench');assert.ok(!written.data.article.featuredImageUrl);assert.ok(prompts[2].includes('Length goal: 700'));
});

test('future topic with readable current manufacturer context becomes honest outlook; blocked provider is nonfatal',async t=>{
 const server=app.listen(0,'127.0.0.1');t.after(()=>{server.close();server.closeAllConnections()});await once(server,'listening');const address=server.address();assert.ok(address&&typeof address==='object');const realFetch=globalThis.fetch;
 const topic='Best upcoming adventure bike '+(new Date().getFullYear()+1)+' in India';const aiConfig={baseUrl:'http://127.0.0.1:32011/v1',model:'test',apiKey:'test-only'};let modelCalls=0;
 t.mock.method(globalThis,'fetch',async(url:string)=>{
 if(url===aiConfig.baseUrl+'/chat/completions'){modelCalls++;const data=modelCalls===1?{format:'product_roundup',styleId:'product_store_critic',workingTitle:topic,queries:['adventure motorcycle India'],targetWords:900}:{detectedType:'product_roundup',keyFindings:['Current motorcycles are listed.'],includesProducts:true,products:[]};return Response.json({model:'mock',choices:[{message:{content:JSON.stringify(data)},finish_reason:'stop'}]});}
 if(url.includes('duckduckgo.com'))return new Response('Challenge', {status:202});
 if(url.includes('api.gdelt'))return new Response('',{status:503});
 if(url.includes('wikipedia'))return Response.json({query:{search:[]}});
 if(/royalenfield|ktm\.com|bmw-motorrad|triumphmotorcycles/.test(url))return new Response('<html><title>Adventure motorcycle India</title><main><p>'+'The current manufacturer motorcycle page gives information about the adventure motorcycle available in India. '.repeat(18)+'</p></main></html>',{headers:{'content-type':'text/html'}});
 throw Error('Unexpected URL '+url);
 });
 const r=await realFetch('http://127.0.0.1:'+address.port+'/api/auto-blog/research',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic,aiConfig,contentStyle:'auto',editorialStyle:'auto',enableRecentTrends:false})});
 const data=await r.json();assert.equal(r.status,200,JSON.stringify(data));assert.equal(data.research.detectedType,'news_analysis');assert.equal(data.research.includesProducts,false);assert.equal(data.research.products.length,0);assert.ok(data.research.sources.length>=2);assert.match(data.research.reviewWarning,/Future-year outlook/);assert.match(data.browseLog.join(' '),/not a future product ranking/);assert.ok(data.pagesRead.some((p:any)=>/retained as article evidence/.test(p.diagnostic)));assert.ok(data.searchDiagnostics.some((x:any)=>x.status==='blocked'));
});

test('topic-only headphone research discovers real observed retailer links, keeps evidence provenance and avoids guessed price',async t=>{
 const server=app.listen(0,'127.0.0.1');t.after(()=>{server.close();server.closeAllConnections()});await once(server,'listening');const address=server.address();assert.ok(address&&typeof address==='object');
 const realFetch=globalThis.fetch,topic='best headphones under 5000',aiConfig={baseUrl:'http://127.0.0.1:32011/v1',model:'test',apiKey:'test-only'};
 const p1='https://www.croma.com/model-one-headphones/p/123',p2='https://www.croma.com/model-two-headphones/p/456';let calls=0;const prompts:string[]=[];
 t.mock.method(globalThis,'fetch',async(input:string,init?:RequestInit)=>{
  const url=String(input);
  if(url===aiConfig.baseUrl+'/chat/completions'){
   calls++;const body=JSON.parse(String(init?.body));prompts.push(body.messages.map((m:any)=>m.content).join(' '));
   const data=calls===1?{format:'product_roundup',styleId:'product_store_critic',workingTitle:topic,queries:['headphones under 5000'],targetWords:700}:calls===2?{detectedType:'product_roundup',keyFindings:['Two public product pages were located; exact prices are not established.'],sourceIds:[1],includesProducts:true,products:[{name:'Model One Headphones',productUrl:p1,bestFor:'Wired use',verdict:'Read the product specifications.',price:'₹1'},{name:'Model Two Headphones',productUrl:p2,bestFor:'Wired use',verdict:'Compare features.'}]}:{title:topic,description:'Compare available product-page context and assess fit, specifications and prices separately before choosing headphones.',sections:[{type:'key_takeaways',takeaways:['Confirm the exact model and intended market before comparing.','Two product listings were read, but current prices remain unknown.','Review compatibility and fit independently.'],sourceIds:[1,2]},{type:'comparison_table',heading:'Two documented listing options',sourceIds:[1,2],comparisonRows:[{item:'Model One Headphones',bestFor:'Wired use',strength:'Listed model',weakness:'Price not established',verdict:'Check fit.'},{item:'Model Two Headphones',bestFor:'Wired use',strength:'Listed model',weakness:'Price not established',verdict:'Check fit.'}]},{type:'heading_text',heading:'Check fit and compatibility',body:('Compare the specific variant, connection, fit and available specifications before spending money. Verify its price in the intended market. ').repeat(22),sourceIds:[1,2]},{type:'product_pick',productName:'Model One Headphones',productVerdict:'The retailer page describes the model; verify the exact price separately.',sourceIds:[1],productPrice:'₹1'},{type:'product_pick',productName:'Model Two Headphones',productVerdict:'Compare the documented compatibility and fit.',sourceIds:[2]},{type:'heading_text',heading:'Understand your use case',body:('Consider the device, fit, length of use, return policy and comfort before purchasing. The merchant listing is not an independent performance test. ').repeat(22),sourceIds:[1,2]},{type:'faq',faqItems:[{question:'Are the prices confirmed?',answer:'No. Check the retailer listing for current local price.'},{question:'What should I compare?',answer:'Compatibility, documented features and fit.'}]}]};
   return Response.json({model:'mock',choices:[{message:{content:JSON.stringify(data)},finish_reason:'stop'}]});
  }
  if(url.includes('duckduckgo'))return new Response('CAPTCHA challenge',{status:202});
  if(url.includes('gdelt'))return new Response('',{status:503});
  if(url.includes('wikipedia'))return Response.json({query:{search:[{title:'Unrelated drama',snippet:'television programme'}]}});
  if(url.endsWith('croma.com/robots.txt'))return new Response('User-agent: *\nAllow: /',{headers:{'content-type':'text/plain'}});
  if(url.endsWith('reliancedigital.in/robots.txt'))return new Response('User-agent: *\nDisallow: /',{headers:{'content-type':'text/plain'}});
  if(url==='https://www.croma.com/clp/headphones-under-5000')return new Response('<html><title>Headphones under 5000 India</title><main>'+('Headphones comparison catalogue. Read product details and consult merchant for price. '.repeat(12))+'<a href="/model-one-headphones/p/123">Model One Headphones</a><a href="/model-two-headphones/p/456">Model Two Headphones</a></main></html>',{headers:{'content-type':'text/html'}});
  if(url===p1||url===p2)return new Response('<html><title>'+ (url===p1?'Model One':'Model Two')+' Headphones</title><meta property="article:published_time" content="2025-06-01"><main>'+('Headphones listing describes wired connectivity and adjustable headband. Read exact specifications, compatibility and fit. '.repeat(12))+'</main></html>',{headers:{'content-type':'text/html'}});
  throw Error('Unexpected request: '+url);
 });
 const submit=async(stage:string,body:object)=>{const r=await realFetch('http://127.0.0.1:'+address.port+'/api/auto-blog/'+stage,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic,aiConfig,...body})});return {status:r.status,data:await r.json()};};
 const research=await submit('research',{editorialStyle:'auto',contentStyle:'auto',enableRecentTrends:false});
 assert.equal(research.status,200,JSON.stringify(research.data));assert.equal(research.data.research.products.length,2);assert.ok(research.data.research.products.every((p:any)=>p.price===''));assert.ok(research.data.research.sources.some((s:any)=>s.uri===p2&&s.role==='merchant'&&s.publishedAt==='2025-06-01'));assert.match(research.data.research.reviewWarning,/India\/INR/);assert.ok(research.data.searchDiagnostics.some((d:any)=>d.provider==='retail_catalog_read'&&d.count===2));assert.match(prompts[1],/conflicting claims/i);
 const result=await submit('write',{research:research.data.research,targetWordCount:700});assert.equal(result.status,200,JSON.stringify(result.data));
 assert.ok(result.data.article.sections.filter((s:any)=>s.type==='product_pick').length>=2);assert.ok(result.data.article.sections.filter((s:any)=>s.type==='product_pick').every((s:any)=>!s.productPrice));assert.ok(result.data.article.researchEvidence.sources.some((s:any)=>s.role==='merchant'&&s.publishedAt==='2025-06-01'));assert.match(prompts[2],/community opinions are not performance tests/i);
});
