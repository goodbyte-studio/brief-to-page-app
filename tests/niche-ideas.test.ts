import {test} from 'node:test';
import assert from 'node:assert/strict';
import {discoverNicheIdeas} from '../src/server/nicheIdeas';
import type {RecentResearch} from '../src/server/recentResearch';
import type {MultiQuerySurfReport} from '../src/server/webSurfer';
const year=String(new Date().getFullYear());
const recent:RecentResearch={days:30,hits:[{title:'Riding gear new helmet update',url:'https://news.example.net/gear',date:year+'-12-01T00:00:00Z',dateBasis:'indexed',source:'GDELT'},{title:'Unrelated coffee launch',url:'https://news.example.net/coffee',date:year+'-12-01T00:00:00Z',dateBasis:'posted',source:'Hacker News'}],coverage:[{source:'GDELT',status:'ok',count:2},{source:'Hacker News',status:'ok',count:0}]};
function surf(pages:MultiQuerySurfReport['pages']):MultiQuerySurfReport{return {query:'riding gear',queriesExecuted:['riding gear'],browseLog:[],results:[],pages,sources:[],providerUsed:'mock',searchDiagnostics:[{provider:'duckduckgo',status:'blocked',query:'riding gear',count:0,detail:'HTTP 202'}]};}
test('topic ideas derive distinct editorial angles from only relevant readable pages and dated leads',async()=>{
 const pages=[{title:'Riding gear: comparison, fit and maintenance guide',url:'https://maker.example.net/riding-gear',domain:'maker.example.net',snippet:'',content:'Riding gear features include fit, maintenance and material selection. Buyers should compare features and types before buying. '.repeat(12),wordCount:130,fetchedOk:true},
 {title:'Riding gear price',url:'https://blocked.example.net/gear',domain:'blocked.example.net',snippet:'',content:'Riding gear buying recommendations. '.repeat(30),wordCount:120,fetchedOk:false},
 {title:'Unrelated film',url:'https://film.example.net/new',domain:'film.example.net',snippet:'',content:'Film design and movie maintenance. '.repeat(20),wordCount:100,fetchedOk:true}];
 const r=await discoverNicheIdeas('riding gear',undefined,{recent:async()=>recent,surf:async(_queries,options)=>{assert.deepEqual(options?.referenceUrls,['https://news.example.net/gear']);assert.equal(options?.publicOnly,true);return surf(pages)}});
 assert.equal(r.readableCount,1);assert.equal(r.recentCount,1);assert.ok(r.ideas.length>=3);assert.equal(new Set(r.ideas.map(x=>x.format)).size,r.ideas.length);
 assert.ok(r.ideas.some(x=>x.status==='sourced-context'&&x.references.some(ref=>ref.url===pages[0].url)));
 const trend=r.ideas.find(x=>x.format==='trend');assert.equal(trend?.status,'recent-lead');assert.equal(trend?.references[0].url,'https://news.example.net/gear');assert.equal(trend?.references[0].dateBasis,'indexed');
 assert.ok(r.ideas.every(x=>x.references.every(ref=>[pages[0].url,'https://news.example.net/gear'].includes(ref.url))));assert.ok(r.coverage.some(x=>x.status==='blocked'));
});
test('failed providers give explicitly unverified brainstorm, no fabricated products or metrics',async()=>{
 const r=await discoverNicheIdeas('coffee tools',undefined,{recent:async()=>{throw Error('unavailable')},surf:async()=>{throw Error('unavailable')}});
 assert.equal(r.ideas.length,1);assert.equal(r.ideas[0].status,'brainstorm');assert.deepEqual(r.ideas[0].references,[]);assert.equal(r.recentCount,0);assert.equal(r.readableCount,0);assert.ok(r.coverage.every(x=>x.status==='unavailable'));
});
test('invalid niche or cancelled request never starts another provider',async()=>{
 let calls=0;const deps={recent:async()=>{calls++;return recent},surf:async()=>{calls++;return surf([])}};
 await assert.rejects(discoverNicheIdeas('x',undefined,deps));assert.equal(calls,0);
 const c=new AbortController();c.abort();await assert.rejects(discoverNicheIdeas('riding gear',c.signal,deps));assert.equal(calls,0);
});
