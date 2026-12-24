import {test} from 'node:test';
import assert from 'node:assert/strict';
import { resolveEditorialIntent, parseIntentChoice, validatedWorkingTitle } from '../src/server/editorialIntent';
import { BUILTIN_WRITING_SKILLS } from '../src/utils/writingSkills';
test('automatic format and voice use validated AI IDs and no free-form facts',()=>{
 const result=resolveEditorialIntent('best laptop stands','auto','auto',null,{format:'product_roundup',styleId:'affiliate_critic',queries:['laptop stands product specs'],inventedFacts:['fake']});
 assert.equal(result.intent.format,'product_roundup');assert.equal(result.intent.styleId,'affiliate_critic');assert.equal(result.intent.formatSource,'ai');assert.equal(result.intent.styleSource,'ai');assert.deepEqual(result.queries,['laptop stands product specs']);
});
test('invalid model classification falls back to local rules and labels both sources',()=>{
 const result=resolveEditorialIntent('How to understand a bicycle brake mechanism','auto','auto',null,{format:'made-up',styleId:'unknown',queries:['a\nprivate command','a','safe phrase']});
 assert.equal(result.intent.format,'howto_tutorial');assert.equal(result.intent.styleId,'technical_authority');assert.equal(result.intent.formatSource,'fallback');assert.equal(result.intent.styleSource,'fallback');assert.deepEqual(result.queries,['safe phrase']);
});
test('explicit format and manual voice override any contrary AI choice, even a custom manual style',()=>{
 const manual={...BUILTIN_WRITING_SKILLS[0],id:'custom_local_style',name:'My style',isBuiltIn:false};
 const result=resolveEditorialIntent('A shopping guide','explainer_guide',manual.id,manual,{format:'product_roundup',styleId:'affiliate_critic'});
 assert.equal(result.intent.format,'explainer_guide');assert.equal(result.intent.styleId,'custom_local_style');assert.equal(result.intent.formatSource,'manual');assert.equal(result.intent.styleSource,'manual');
});

test('title refinement preserves geography, years and intent; rejects invented claims',()=>{
 const raw='Best adventure bike 2027 in india';
 assert.equal(validatedWorkingTitle(raw,'Adventure Bikes in India for 2027: A Buying Guide'),'Adventure Bikes in India for 2027: A Buying Guide');
 assert.equal(validatedWorkingTitle(raw,'Best Adventure Bikes 2026 in India'),undefined);
 assert.equal(validatedWorkingTitle(raw,'Best Adventure Bikes 2027 in India: Hands-On Tested'),undefined);
 assert.equal(validatedWorkingTitle(raw,'Best Adventure Bikes 2027 in Europe'),undefined);
 const manual=resolveEditorialIntent(raw,'auto','auto',null,{workingTitle:'Wrong 2025 title'},'My own title about adventure bikes in India 2027');
 assert.equal(manual.intent.titleSource,'manual');assert.equal(manual.intent.originalTopic,raw);
});


test('automatic target length is bounded and defaults to concise useful formats',()=>{
  const auto=resolveEditorialIntent('Review of Logitech G502 mouse','auto','auto',null,{format:'single_review',targetWords:999999});
  assert.equal(auto.intent.targetWords,700);assert.equal(auto.intent.lengthSource,'fallback');
  const model=resolveEditorialIntent('Compare wired gaming mice','auto','auto',null,{format:'comparison',targetWords:2200});
  assert.equal(model.intent.targetWords,2200);assert.equal(model.intent.lengthSource,'ai');
});
