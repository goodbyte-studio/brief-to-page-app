import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseHnRecent, parseGdeltRecent, discoverRecent } from '../src/server/recentResearch';
const now=Date.parse('2026-12-24T12:00:00Z');
test('recent discovery preserves dates, source provenance and engagement, excludes old and private URLs',()=>{
 const hn=parseHnRecent({hits:[
  {title:'Recent story',created_at:'2026-12-23T00:00:00Z',url:'https://example.org/story',points:15,num_comments:4},
  {title:'Old story',created_at:'2026-10-23T00:00:00Z',url:'https://example.org/old'},
  {title:'Private',created_at:'2026-12-23T00:00:00Z',url:'http://127.0.0.1/secret'}
 ]},now);
 assert.equal(hn.length,1); assert.equal(hn[0].points,15);assert.equal(hn[0].dateBasis,'posted');
 const gd=parseGdeltRecent({articles:[{title:'A report',seendate:'20261223T000000Z',url:'https://example.org/news'},{title:'Undated',url:'https://example.org/no-date'}]},now);
 assert.equal(gd.length,1); assert.equal(gd[0].dateBasis,'indexed');
});
test('recent discovery reports partial coverage and uses only fixed public GET endpoints',async t=>{
 const paths:string[]=[];
 t.mock.method(globalThis,'fetch',async (url:string, init:RequestInit)=>{
  paths.push(url); assert.equal(init.redirect,'error'); assert.ok(!init.body);
  if(url.startsWith('https://hn.algolia.com/')) return Response.json({hits:[{title:'A topic',created_at:'2026-12-23T00:00:00Z',url:'https://example.org/story'}]});
  return new Response('',{status:429});
 });
 const result=await discoverRecent('A topic',undefined,now);
 assert.equal(result.hits.length,1);assert.deepEqual(result.coverage.map(s=>s.status),['ok','unavailable']);
 assert.ok(paths[0].includes('numericFilters'));assert.ok(paths[1].includes('timespan=30d'));
});
