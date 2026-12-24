import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {ArticleData} from '../src/types';
import type {ArticleMediaPlan} from '../src/utils/articleMediaPlan';
import {stagePendingArticleMedia,projectPendingMediaForPreview,isPendingMediaProjection,isValidPendingArticleMedia,assertNoPendingProjection,reconcilePendingArticleMedia,approvePendingMedia,rejectPendingMedia,highConfidencePendingCandidate,sourcePreviewAllowed} from '../src/utils/pendingArticleMedia';
import {generateArticleHtml} from '../src/utils/generators';

const credit={author:'Fixture photographer',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',sourceUrl:'https://commons.wikimedia.org/wiki/File:Fixture.jpg'};
const photo=(title:string,extra:Record<string,unknown>={})=>({title,url:'https://upload.wikimedia.org/wikipedia/commons/a/b/'+encodeURIComponent(title)+'.jpg',thumbnail:'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/b/'+encodeURIComponent(title)+'.jpg',width:1200,height:800,credit,...extra});
const article:ArticleData={id:'test-draft',title:'Raspberry Pi 5 for home servers',slug:'pi5-home-server',category:'Tech',readTime:'3 min',date:'2026-12-24',author:'Editor',description:'A guide',heroLabel:'Journal',canonicalBase:'https://example.com',sections:[
 {id:'pi5',type:'product_pick',productName:'Raspberry Pi 5',productUrl:'https://example.com/pi5'},
 {id:'pi4',type:'product_pick',productName:'Raspberry Pi 4',productUrl:'https://example.com/pi4',productImageUrl:'https://example.com/authorized-owner-photo.jpg'},
 {id:'power',type:'heading_text',heading:'USB-C power supply',body:'Check the voltage.'},
],affiliateDisclosure:true,standaloneCss:false,showTableOfContents:false,updatedAt:'2026-12-24'};
const actual=photo('Raspberry Pi 5 board'),wrong=photo('Raspberry Pi 4 board',{description:'Can be compared with Raspberry Pi 5'}),section=photo('USB-C power supply on desk');
const plan:ArticleMediaPlan={articleId:article.id,title:article.title,slots:[
 {id:'featured',kind:'featured',sectionId:'pi5',subject:'Raspberry Pi 5',status:'review',candidates:[wrong,actual]},
 {id:'product:pi5',kind:'product',sectionId:'pi5',subject:'Raspberry Pi 5',status:'review',candidates:[wrong,actual]},
 {id:'product:pi4',kind:'product',sectionId:'pi4',subject:'Raspberry Pi 4',status:'review',candidates:[photo('Raspberry Pi 4 board')]},
 {id:'section:power',kind:'section',sectionId:'power',subject:'USB-C power supply',status:'review',candidates:[photo('Power connector'),section]},
]};

test('staging selects exact/high-confidence choices only, preserves manual media, never mutates draft',()=>{
 const before=JSON.stringify(article),pending=stagePendingArticleMedia(article,plan);
 assert.equal(JSON.stringify(article),before);
 assert.deepEqual(pending.items.map(x=>[x.slotId,x.candidate.title]),[['featured',actual.title],['product:pi5',actual.title],['section:power',section.title]]);
 assert.ok(isValidPendingArticleMedia(JSON.parse(JSON.stringify(pending))));
 assert.ok(pending.items.every(x=>x.status==='pending'));
 assert.equal(article.sections[1].productImageUrl,'https://example.com/authorized-owner-photo.jpg');
 assert.equal(article.featuredImageUrl,undefined);
 assert.equal(article.sections[0].productImageUrl,undefined);
 const html=generateArticleHtml(article);
 assert.ok(!html.includes(actual.url)&&!html.includes(section.url));
});
test('preview projection clearly marks pending visuals; physical draft and export remain unchanged',()=>{
 const pending=stagePendingArticleMedia(article,plan);
 const preview=projectPendingMediaForPreview(article,pending);
 assert.ok(isPendingMediaProjection(preview));assert.ok(!isPendingMediaProjection(article));
 assert.throws(()=>assertNoPendingProjection(preview),/cannot be exported/);
 assert.throws(()=>assertNoPendingProjection(JSON.parse(JSON.stringify(preview))),/cannot be exported/);
 assert.doesNotThrow(()=>assertNoPendingProjection(article));
 assert.equal(preview.featuredImageUrl,actual.url);
 assert.match(preview.featuredImageCredit?.license||'',/PENDING VISUAL & RIGHTS REVIEW/);
 assert.equal(preview.sections[0].productImageUrl,actual.url);
 assert.match(preview.sections[0].productImageCredit?.license||'',/PENDING/);
 assert.equal(preview.sections.find(s=>s.id==='power-pending-preview-media')?.imageUrl,section.url);
 assert.equal(article.sections.length,3);assert.equal(article.featuredImageUrl,undefined);
 assert.throws(()=>approvePendingMedia(preview,pending,pending.items[0].id,true),/actual draft/);
 assert.ok(!generateArticleHtml(article).includes(actual.url));
});
test('approval is candidate-specific and explicit, only approved image exports, rejects persist across refresh',()=>{
 const pending=stagePendingArticleMedia(article,plan), selected=pending.items.find(x=>x.slotId==='product:pi5')!;
 assert.throws(()=>approvePendingMedia(article,pending,selected.id,false),/Confirm/);
 const approved=approvePendingMedia(article,pending,selected.id,true);
 assert.equal(approved.article.sections[0].productImageUrl,actual.url);
 assert.deepEqual(approved.article.sections[0].productImageCredit,credit);
 assert.equal(approved.article.sections[0].productUrl,article.sections[0].productUrl);
 assert.equal(approved.article.featuredImageUrl,undefined);
 assert.ok(generateArticleHtml(approved.article).includes(actual.url));
 assert.ok(!generateArticleHtml(approved.article).includes(section.url));
 assert.equal(approved.pending.items.length,pending.items.length-1);
 const rejected=rejectPendingMedia(approved.pending,approved.pending.items.find(x=>x.slotId==='featured')!.id);
 assert.equal(rejected.rejected.length,1);
 const refreshed=stagePendingArticleMedia(approved.article,plan,rejected);
 assert.ok(!refreshed.items.some(x=>x.slotId==='featured'));
 assert.ok(!refreshed.items.some(x=>x.slotId==='product:pi5'));
});
test('high-confidence rejects missing dimensions, unsafe rights, wrong product, component-only, broad editorial and invalid restores',()=>{
 const product=plan.slots[1],editorial=plan.slots[3];
 assert.equal(highConfidencePendingCandidate(product,wrong),false);
 assert.equal(highConfidencePendingCandidate(product,photo('Raspberry Pi 5 GPIO')) ,false);
 assert.equal(highConfidencePendingCandidate(product,photo('Raspberry Pi 5 board',{width:undefined})),false);
 assert.equal(highConfidencePendingCandidate(product,photo('Raspberry Pi 5 board',{credit:{...credit,licenseUrl:'https://creativecommons.org/licenses/by-nc/4.0/'}})),false);
 assert.equal(highConfidencePendingCandidate(editorial,photo('USB power station')),false);
 assert.equal(highConfidencePendingCandidate(editorial,photo('USB-C power supply',{width:120,height:120})),false);
 const pending=stagePendingArticleMedia(article,plan);
 const corrupt=structuredClone(pending);corrupt.items[0].candidate.url='https://unverified.example.com/fake.jpg';
 assert.ok(!isValidPendingArticleMedia(corrupt));
 assert.ok(!isValidPendingArticleMedia({...pending,items:[...pending.items,pending.items[0]]}));
 assert.ok(!isValidPendingArticleMedia({...pending,rejected:Array(49).fill({slotId:'featured',candidateUrl:actual.url})}));
});
test('changed product, changed title, inserted manual image or removed section cannot be auto-approved or projected',()=>{
 const pending=stagePendingArticleMedia(article,plan),item=pending.items.find(x=>x.slotId==='product:pi5')!;
 const manuallyFilled={...article,sections:article.sections.map(s=>s.id==='pi5'?{...s,productImageUrl:'https://example.com/owner-supplied.jpg'}:s)};
 assert.throws(()=>approvePendingMedia(manuallyFilled,pending,item.id,true),/changed|no longer/);
 assert.equal(projectPendingMediaForPreview(manuallyFilled,pending).sections[0].productImageUrl,'https://example.com/owner-supplied.jpg');
 assert.ok(!reconcilePendingArticleMedia(manuallyFilled,pending).items.some(x=>x.slotId==='product:pi5'));
 const changed={...article,sections:article.sections.map(s=>s.id==='pi5'?{...s,productName:'Raspberry Pi 4'}:s)};
 assert.equal(projectPendingMediaForPreview(changed,pending).featuredImageUrl,undefined);
 assert.throws(()=>approvePendingMedia(changed,pending,item.id,true),/changed|no longer/);
 assert.equal(projectPendingMediaForPreview({...article,title:'Different topic'},pending).featuredImageUrl,undefined);
});

test('source-page URL appears only in clearly labeled draft preview and is omitted from HTML until approved',()=>{
 const lead={title:'Manufacturer current model page',sourceUrl:'https://maker.example.org/model',imageUrl:'https://media.example.org/images/motorcycle.jpg',rights:'unknown' as const,reason:'Source-page image metadata; visual identity unverified'};
 const draft={...article,title:'Current market motorcycle outlook',featuredImageUrl:undefined,researchEvidence:{topic:'Motorcycle outlook',sources:[{title:lead.title,uri:lead.sourceUrl,excerpt:'Current-market source'}]},pendingSourceImage:lead};
 assert.equal(sourcePreviewAllowed(draft,lead),true);const preview=generateArticleHtml(draft,undefined,{draftPreview:true});
 assert.ok(preview.includes(lead.imageUrl));assert.match(preview,/Source image — rights not verified/);assert.ok(!generateArticleHtml(draft).includes(lead.imageUrl));
 const projected=projectPendingMediaForPreview(draft);assert.throws(()=>generateArticleHtml(JSON.parse(JSON.stringify(projected))),/cannot be exported/);
 assert.equal(sourcePreviewAllowed({...draft,rejectedSourceImageUrls:[lead.imageUrl]},lead),false);
 assert.equal(sourcePreviewAllowed(draft,{...lead,sourceUrl:'https://unrelated.example.org/model'}),false);
 assert.equal(sourcePreviewAllowed(draft,{...lead,imageUrl:'https://127.0.0.1/image.png'}),false);
 const approved={...draft,pendingSourceImage:undefined,featuredImageUrl:lead.imageUrl,featuredImageAlt:'Reviewed current motorcycle in profile',featuredImageCaption:'Current source illustration',featuredImageCredit:{author:'Owner',license:'Written permission',sourceUrl:lead.sourceUrl,licenseUrl:''}};
 assert.match(generateArticleHtml(approved),/Reviewed current motorcycle in profile/);assert.ok(generateArticleHtml(approved).includes(lead.imageUrl));
});
test('named existing model illustration can stage without matching future headline boilerplate; wrong variants and unrelated source subjects fail',()=>{
 const draft={...article,id:'future',title:'What sources confirm about upcomin adventure bike in 2027 India: an outlook',featuredImageUrl:undefined,sections:[],researchEvidence:{topic:'Adventure bike 2027 India',sources:[{title:'KTM 390 Adventure S',uri:'https://www.ktm.com/en-in/models/adventure/ktm-390-adventure-s',excerpt:''}]}};
 const s={id:'featured',kind:'featured' as const,subject:draft.title,querySubject:'KTM 390 Adventure S',illustrative:true,status:'review' as const,candidates:[photo('KTM 390 Adventure S',{illustrative:true,illustrationContext:'KTM 390 Adventure S'})]};
 const plan={articleId:draft.id,title:draft.title,slots:[s]};
 const pending=stagePendingArticleMedia(draft,plan);assert.equal(pending.items.length,1);
 assert.equal(highConfidencePendingCandidate(s,photo('KTM 390 Adventure R',{illustrative:true,illustrationContext:s.querySubject})),false);
 assert.match(generateArticleHtml({...draft,pendingArticleMedia:pending},undefined,{draftPreview:true}),/Illustrative example/);
 const approved=approvePendingMedia(draft,pending,pending.items[0].id,true).article;assert.match(generateArticleHtml(approved),/Illustrative example/);
 const unrelated={...draft,researchEvidence:{...draft.researchEvidence,sources:[]}};assert.equal(stagePendingArticleMedia(unrelated,plan).items.length,0);
});
