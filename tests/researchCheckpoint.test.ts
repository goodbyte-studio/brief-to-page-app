import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkpointScope,readCheckpoint,saveCheckpoint,clearCheckpoint,CHECKPOINT_KEY} from '../src/utils/researchCheckpoint';
function store(){const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)||null,setItem:(k:string,v:string)=>{m.set(k,v)},removeItem:(k:string)=>{m.delete(k)}}}
test('research checkpoint scope excludes credentials and separates topic/site/model and settings',()=>{
 const a={providerMode:'custom',baseUrl:'http://127.0.0.1:31415/v1?secret=bad',model:'auto',apiKey:'DO-NOT-PERSIST'};const site={themeId:'a',canonicalBase:'https://example.org',articleDirectory:'articles'};
 const changedKey={...a,apiKey:'different'};const key=checkpointScope('A topic',site,a,['auto']);assert.equal(key,checkpointScope('A topic',site,changedKey,['auto']));assert.notEqual(key,checkpointScope('A topic',{...site,themeId:'b'},a,['auto']));assert.notEqual(key,checkpointScope('A topic',site,{...a,model:'other'},['auto']));assert.notEqual(key,checkpointScope('Another topic',site,a,['auto']));assert.notEqual(key,checkpointScope('A topic',site,a,['manual']));assert.ok(!key.includes('DO-NOT-PERSIST'));
 const s=store();const result={research:{topic:'A topic',keyFindings:['Read evidence'],apiKey:'secret'},engine:{model:'auto',authorization:'secret'},apiKey:'secret',unknown:'private'};
 assert.equal(saveCheckpoint(key,'A topic',result,s,1000),true);const raw=s.getItem(CHECKPOINT_KEY)!;assert.ok(!raw.includes('secret'));assert.ok(!raw.includes('private'));assert.equal(readCheckpoint(key,s,1100)?.result.research.keyFindings[0],'Read evidence');assert.equal(readCheckpoint('other',s,1100),null);assert.equal(readCheckpoint(key,s,1000+46*60000),null);assert.equal(s.getItem(CHECKPOINT_KEY),null);
});
test('checkpoint does not accept other topics or oversized/malformed research, and can be cleared',()=>{
 const s=store();assert.equal(saveCheckpoint('a','topic',{research:{topic:'wrong',keyFindings:['fact']}},s),false);assert.equal(saveCheckpoint('a','topic',{research:{topic:'topic',keyFindings:['x'.repeat(200001)]}},s),false);assert.equal(saveCheckpoint('a','topic',{research:{topic:'topic',keyFindings:['fact']}},s),true);clearCheckpoint('a',s);assert.equal(readCheckpoint('a',s),null);
});
