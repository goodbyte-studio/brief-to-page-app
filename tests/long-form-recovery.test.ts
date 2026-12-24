import {test} from 'node:test';
import assert from 'node:assert/strict';
import { STARTER_TEMPLATES } from '../src/constants/templates';
import { expandExistingArticle,writeArticle } from '../src/server/articleWriter';
const overrides={baseUrl:'http://127.0.0.1:32011/v1',model:'test',apiKey:'test-only'};
test('expansion timeout leaves the original shorter draft exactly intact',async t=>{
 const original=structuredClone(STARTER_TEMPLATES[0]);
 let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response('',{status:504,headers:{'Retry-After':'120'}})});
 const result=await expandExistingArticle(original,2500,overrides);
 assert.equal(calls,1);assert.equal(result.added,0);assert.equal(result.partial,true);assert.match(result.warning||'',/timed out/);assert.deepEqual(result.article,original);
});
test('a later expansion timeout preserves the successful new section and every original product link and heading',async t=>{
 const original=structuredClone(STARTER_TEMPLATES[0]); let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{
  calls++; if(calls>1)return new Response('',{status:504,headers:{'Retry-After':'120'}});
  return Response.json({model:'mock',choices:[{message:{content:JSON.stringify({sections:[{type:'heading_text',heading:'A useful missing distinction',body:'Consider how your available space and intended use relate to the choice. '.repeat(30)}]})},finish_reason:'stop'}]});
 });
 const result=await expandExistingArticle(original,2500,overrides);
 assert.equal(result.added,1);assert.equal(result.partial,true);assert.match(result.warning||'',/timed out/);
 assert.equal(result.article.title,original.title);assert.equal(result.article.slug,original.slug);assert.equal(result.article.canonicalBase,original.canonicalBase);
 for(const block of original.sections)assert.deepEqual(result.article.sections.find(s=>s.id===block.id),block);
 assert.ok(result.article.sections.some(s=>s.heading==='A useful missing distinction'));
});

const groundedResearch={topic:'How lenses focus light',detectedType:'explainer_guide',primaryKeyword:'lens focus',keyFindings:['Refraction changes direction.'],sources:[{title:'Lens science',uri:'https://example.org/lens',excerpt:'A lens bends incoming light rays at its boundary and changes their direction.'}]};
const baseInput={topic:groundedResearch.topic,research:groundedResearch,detectedType:'explainer_guide' as const,target:1800,tone:'conversational',overrides};
const responseArticle={title:groundedResearch.topic,description:'A practical explanation of how a lens changes light direction and produces a focus at a particular distance.',sections:[{type:'key_takeaways',takeaways:['A lens bends light.']},{type:'heading_text',heading:'Refraction',body:'Incoming rays change direction at a curved glass boundary due to refraction. '.repeat(48),sourceIds:[1]},{type:'heading_text',heading:'Practical model',body:'Imagine a converging lens and a distant lamp on an optical bench. '.repeat(15),sourceIds:[1]},{type:'faq',faqItems:[{question:'What changes the direction?',answer:'Refraction at the boundary.'}]}]};
test('an explicit compact retry uses the same endpoint, original evidence and bounded output without automatic expansion',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
  calls++;assert.equal(url,'http://127.0.0.1:32011/v1/chat/completions');const request=JSON.parse(String(init.body));assert.equal(request.model,'test');assert.ok(request.max_tokens<=2600);assert.match(request.messages.at(-1).content,/800 words/);assert.match(request.messages.at(-1).content,/A lens bends incoming light/);
  return Response.json({model:'mock',choices:[{message:{content:JSON.stringify(responseArticle)},finish_reason:'stop'}]});
 });
 const result=await writeArticle({...baseInput,compactRetry:true});assert.equal(calls,1);assert.equal(result.partial,true);assert.equal(result.article.targetWordCount,800);assert.equal(result.article.sources?.[0].uri,'https://example.org/lens');assert.match(result.warning||'',/Compact draft saved/);
});
test('a first writer timeout reports precise stage and cached-research remedy, no model switch',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response('',{status:504,headers:{'Retry-After':'120'}})});
 await assert.rejects(writeArticle({...baseInput,target:1000}),{message:/Writing timed out.*Research is retained.*compact draft/});assert.equal(calls,1);
});
test('optional expansion timeout returns coherent article with original source and explicit partial warning',async t=>{
 let calls=0;t.mock.method(globalThis,'fetch',async()=>{calls++; if(calls>1)return new Response('',{status:504,headers:{'Retry-After':'120'}});return Response.json({model:'mock',choices:[{message:{content:JSON.stringify(responseArticle)},finish_reason:'stop'}]});});
 const result=await writeArticle({...baseInput,target:1200});assert.equal(calls,2);assert.equal(result.partial,true);assert.match(result.warning||'',/shorter draft/);assert.equal(result.article.sources?.[0].uri,'https://example.org/lens');assert.ok(result.article.sections.some(s=>s.heading==='Refraction'));
});
