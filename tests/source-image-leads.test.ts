import {test} from 'node:test';
import assert from 'node:assert/strict';
import {extractSourceImageLeads,discoverSourceImageLeads} from '../src/server/sourceImageLeads';
const source={title:'KTM 390 Adventure S',uri:'https://www.ktm.com/en-in/adventure/390-s'};
const topic='Best adventure motorcycles in India 2027';
const make=(metadata:string)=>({url:source.uri,html:'<html><head><title>KTM 390 Adventure S</title>'+metadata+'</head></html>'});
test('metadata lead has source and unknown rights, no inferred alt',()=>{
 const [lead]=extractSourceImageLeads(source,topic,make('<meta property="og:image" content="/images/390-s.jpg">'));
 assert.equal(lead.imageUrl,'https://www.ktm.com/images/390-s.jpg');assert.equal(lead.sourceUrl,source.uri);assert.equal(lead.rights,'unknown');assert.equal(lead.alt,undefined);assert.match(lead.reason,/permission require review/);
});
test('reads actual alt and deduplicates twitter image',()=>{
 const out=extractSourceImageLeads(source,topic,make('<meta property="og:image:alt" content="KTM 390 Adventure S"><meta content="https://cdn.ktm.com/images/390.jpg" property="og:image"><meta name="twitter:image" content="https://cdn.ktm.com/images/390.jpg">'));
 assert.equal(out.length,1);assert.equal(out[0].alt,'KTM 390 Adventure S');
});
test('rejects private, unsecured, credentialed, logo, unrelated alt and malformed images',()=>{
 for(const url of ['https://127.0.0.1/image.jpg','https://10.0.0.2/image.jpg','http://www.ktm.com/photo.jpg','https://foo:bar@ktm.com/image.jpg','/images/logo.png','/images/tracking.png','/images/pixel.jpg','javascript:alert(1)','/image.svg']){
  assert.equal(extractSourceImageLeads(source,topic,make('<meta property="og:image" content="'+url+'">')).length,0,url);
 }
 assert.equal(extractSourceImageLeads(source,topic,make('<meta property="og:image" content="/images/390.jpg"><meta property="og:image:alt" content="Basket of eggs">')).length,0);
});
test('only source-aligned Article/Product structured metadata',()=>{
 const out=extractSourceImageLeads(source,topic,make('<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'Organization',name:'KTM',image:'/images/org.jpg'},{'@type':'Product',name:'Another unrelated product',image:'/images/other.jpg'},{'@type':'Product',name:'KTM 390 Adventure S',url:source.uri,image:{url:'/images/390.jpg',caption:'KTM 390 Adventure S'}}]})+'</script>'));
 assert.equal(out.length,1);assert.equal(out[0].imageUrl,'https://www.ktm.com/images/390.jpg');
});
test('mismatched topic, redirected host or access challenge leaves no lead',()=>{
 const p=make('<meta property="og:image" content="/images/390.jpg">');
 assert.equal(extractSourceImageLeads(source,'best espresso grinders',p).length,0);
 assert.equal(extractSourceImageLeads(source,topic,{...p,url:'https://other.com/hijacked'}).length,0);
 assert.equal(extractSourceImageLeads(source,topic,{...p,html:p.html.replace('KTM 390 Adventure S','Access denied')}).length,0);
});
test('reads at most three safe evidence pages and at most two concurrently; never requests images',async()=>{
 const inputs=[{title:'Local',uri:'https://localhost/image.jpg'},source,source,...[1,2,3,4].map(i=>({title:source.title,uri:source.uri+'?v='+i}))];
 const calls:string[]=[];let active=0,max=0;
 const out=await discoverSourceImageLeads(inputs,topic,undefined,async(url)=>{
  calls.push(url);active++;max=Math.max(max,active);await new Promise(r=>setTimeout(r,10));active--;
  return {...make('<meta property="og:image" content="/images/390.jpg">'),url};
 });
 assert.equal(calls.length,3);assert.equal(max,2);assert.ok(calls.every(x=>x.startsWith(source.uri)));assert.equal(out.length,1);
});
test('aborted discovery returns without requests',async()=>{
 const controller=new AbortController();controller.abort();
 const out=await discoverSourceImageLeads([source],topic,controller.signal,async()=>{throw Error('must not request');});
 assert.deepEqual(out,[]);
});
