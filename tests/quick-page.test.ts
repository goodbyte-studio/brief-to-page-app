import test from 'node:test';import assert from 'node:assert/strict';
import {deriveQuickMeta,composeQuickPage,validQuickSources,attachQuickSources,validateQuickMeta} from '../src/utils/quickPage';
test('quick composer derives a usable headline and keywords without changing input prose',()=>{
 const passage='A small herb garden grows well on a bright windowsill.\n\n## Water and light\nKeep the soil slightly moist. Check the herb garden each morning.';
 const meta=deriveQuickMeta(passage);assert.ok(meta.title.length>0);assert.ok(meta.primaryKeyword.length>0);const a=composeQuickPage(passage,meta,'synthetic','2026-12-29');assert.equal(a.sections[0].body,passage.split('\n\n')[0]);assert.equal(a.sections[1].body,'Keep the soil slightly moist. Check the herb garden each morning.');assert.equal(a.sources?.length,0);assert.equal(deriveQuickMeta('# My supplied title\n\n'+passage).title,'My supplied title');assert.equal(validateQuickMeta({...meta,description:'https://example.com'}),null);
});
test('quick source suggestions require fetched readable HTTPS pages and preserve literal citation numbering',()=>{
 const pages=[{url:'https://example.edu/guide',title:'University guide',content:'Readable horticulture information. '.repeat(7),fetchedOk:true},{url:'https://example.org/unreadable',title:'Unavailable',content:'Readable material. '.repeat(8),fetchedOk:false},{url:'javascript:alert(1)',title:'Bad',content:'foo '.repeat(80),fetchedOk:true}];
 const suggestions=validQuickSources(pages);assert.equal(suggestions.length,1);const p='A note about a plant [6, 7].';const a=composeQuickPage(p,deriveQuickMeta(p),'synthetic','2026-12-29');assert.throws(()=>attachQuickSources(a,suggestions),/numbered citations/i);
});

test('topic focus follows the introduction instead of a repeated secondary phrase',()=>{const text='A wallet can look compact on a shop page but feel bulky when filled. The best slim wallet fits your routine. This guide compares wallet layouts.\n\n## Capacity\n'+('Several plastic cards can fit into a holder. ').repeat(12);const meta=deriveQuickMeta(text);assert.match(meta.primaryKeyword,/wallet/);assert.doesNotMatch(meta.title,/plastic cards/i);assert.ok(meta.description.length<=155);});
