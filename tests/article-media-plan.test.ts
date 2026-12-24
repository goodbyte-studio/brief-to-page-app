import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCommonsImages,rankProductCommonsImages} from '../src/server/reusableImages';
import {planArticleMedia} from '../src/server/mediaCandidatePlan';
import {applyReviewedMedia,validMediaCandidate} from '../src/utils/articleMediaPlan';
import {generateArticleHtml} from '../src/utils/generators';
import type {ArticleData} from '../src/types';
const credit={author:'Test photographer',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',sourceUrl:'https://commons.wikimedia.org/wiki/File:Test.jpg'};
const image=(title:string,description='',width=1200)=>({title,description,width,height:800,url:'https://upload.wikimedia.org/wikipedia/commons/a/ab/'+encodeURIComponent(title)+'.jpg',thumbnail:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/'+encodeURIComponent(title)+'.jpg',credit});
const draft:ArticleData={id:'test-draft',title:'Raspberry Pi boards for home servers',slug:'pi-home-server',category:'Tech',readTime:'3 min',date:'2026-12-24',author:'Editor',description:'A guide',heroLabel:'Journal',canonicalBase:'https://example.com',sections:[
 {id:'pi5',type:'product_pick',productName:'Raspberry Pi 5',productUrl:'https://example.com/pi5'},
 {id:'pi4',type:'product_pick',productName:'Raspberry Pi 4',productUrl:'https://example.com/pi4'},
 {id:'intro',type:'heading_text',heading:'Introduction',body:'Private body never sent to image service'},
 {id:'power',type:'heading_text',heading:'USB-C power supply',body:'Check voltage'},
 {id:'already',type:'image_caption',heading:'Existing photo',imageUrl:'https://example.com/user-photo.jpg'},
],affiliateDisclosure:true,standaloneCss:false,showTableOfContents:false,updatedAt:'2026-12-24'};
test('strict product identity rejects conflicting one-digit models, families, SKU and misleading image titles',()=>{
 const candidates=[image('Raspberry Pi 4'),image('Raspberry Pi 4 on desk','Compare against Raspberry Pi 5'),image('Raspberry Pi 5'),image('Raspberry Pi 5 vs 4'),image('Raspberry Pi 5 logo'),image('Raspberry Pi 5 Memory Chip'),image('Raspberry Pi 5 & 400 GPIO'),image('Desk workspace')];
 assert.deepEqual(rankProductCommonsImages(candidates,'Raspberry Pi 5').map(x=>x.title),['Raspberry Pi 5']);
 assert.equal(rankProductCommonsImages(candidates,'Raspberry Pi 5 4GB').length,0);
 assert.deepEqual(rankProductCommonsImages([image('Logitech G502 X'),image('Logitech G502 Hero')],'Logitech G502 HERO wired gaming mouse').map(x=>x.title),['Logitech G502 Hero']);
});
test('Commons metadata supports new official thumbnail host and canonical HTTPS CC0 license',()=>{
 const candidates=parseCommonsImages({query:{pages:{a:{title:'File:Raspberry Pi 4 B.png',imageinfo:[{mime:'image/png',width:350,height:240,url:'https://upload.wikimedia.org/wikipedia/commons/2/2a/Raspberry_Pi_4_B.png',thumburl:'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/Raspberry_Pi_4_B.png/330px-Raspberry_Pi_4_B.png',descriptionurl:'https://commons.wikimedia.org/wiki/File:Raspberry_Pi_4_B.png',extmetadata:{LicenseShortName:{value:'CC0'},LicenseUrl:{value:'http://creativecommons.org/publicdomain/zero/1.0/deed.en'},Artist:{value:'Batocera Team'}}}]}}}});
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].credit.licenseUrl,'https://creativecommons.org/publicdomain/zero/1.0/deed.en');
 assert.match(candidates[0].thumbnail,/thumb.wikimedia.org/);
 assert.ok(validMediaCandidate(candidates[0]));
 assert.equal(validMediaCandidate({...candidates[0],credit:{...candidates[0].credit,license:'CC BY 4.0'}}),false);
});
test('article planning suggests bounded per-slot context, reuses hero/product lookup, no fake or auto-inserted photos',async()=>{
 const calls:Array<{subject:string,mode:string|undefined}>=[],before=JSON.stringify(draft);
 const plan=await planArticleMedia(draft,{search:async(subject,_signal,_context,mode)=>{
  calls.push({subject,mode});
  if(subject==='Raspberry Pi 5')return [image('Raspberry Pi 4'),image('Raspberry Pi 5')];
  if(subject==='Raspberry Pi 4')return [image('Raspberry Pi 5')];
  if(subject==='USB-C power supply')return [image('USB-C power supply on a table')];
  return [];
 }});
 assert.equal(JSON.stringify(draft),before);
 assert.equal(calls.length,3);
 assert.equal(calls.filter(x=>x.subject==='Raspberry Pi 5').length,1);
 assert.deepEqual(plan.slots.map(s=>[s.id,s.status,s.candidates.map(x=>x.title)]),[
   ['featured','review',['Raspberry Pi 5']],['product:pi5','review',['Raspberry Pi 5']],['product:pi4','unfilled',[]],['section:power','review',['USB-C power supply on a table']]
 ]);
 assert.match(plan.slots[2].reason||'',/Keep empty/);
 assert.ok(calls.every(c=>!c.subject.includes('Private body')));
});
test('affirmative review preserves credits and product link fields, rejects stale and unmatched candidates, inserts section visual',async()=>{
 const plan=await planArticleMedia(draft,{search:async subject=>subject==='USB-C power supply'?[image('USB-C power supply on a table')]:[image(subject)]});
 const product=plan.slots.find(x=>x.id==='product:pi5')!;
 const hero=plan.slots.find(x=>x.kind==='featured')!;
 const section=plan.slots.find(x=>x.id==='section:power')!;
 const img=product.candidates[0];
 assert.throws(()=>applyReviewedMedia(draft,plan,product.id,img.url,false),/Review/);
 assert.throws(()=>applyReviewedMedia(draft,plan,product.id,'https://example.com/unlicensed.jpg',true),/valid candidate/);
 assert.throws(()=>applyReviewedMedia({...draft,sections:draft.sections.map(s=>s.id==='pi5'?{...s,productName:'Some other product'}:s)},plan,product.id,img.url,true),/changed/);
 const updated=applyReviewedMedia(draft,plan,product.id,img.url,true);
 assert.equal(updated.sections[0].productUrl,draft.sections[0].productUrl);
 assert.equal(updated.sections[0].productImageUrl,img.url);
 assert.deepEqual(updated.sections[0].productImageCredit,credit);
 assert.equal(draft.sections[0].productImageUrl,undefined);
 assert.throws(()=>applyReviewedMedia(updated,plan,product.id,img.url,true),/already set/);
 const withHero=applyReviewedMedia(updated,plan,hero.id,hero.candidates[0].url,true);
 const withSection=applyReviewedMedia(withHero,plan,section.id,section.candidates[0].url,true);
 assert.equal(withSection.sections.find(s=>s.type==='image_caption'&&s.id.startsWith('power-'))?.imageCredit?.author,credit.author);
 const html=generateArticleHtml(withSection);
 assert.match(html,/Test photographer/);
 assert.ok(html.includes('https://example.com/pi5'));assert.ok(html.includes(img.url));
});
test('search failure and limited budget leave explicit unfilled states; never invent placeholders',async()=>{
 const plan=await planArticleMedia(draft,{maxSlots:2,search:async()=>{throw Error('unavailable');}});
 assert.equal(plan.slots.length,2);assert.ok(plan.slots.every(s=>s.status==='unfilled'&&s.candidates.length===0&&s.reason?.includes('unavailable')));
});
