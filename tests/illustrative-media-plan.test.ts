import {test} from 'node:test';
import assert from 'node:assert/strict';
import {visualIllustrativeSubject,visualIllustrativeSubjects} from '../src/utils/visualSubjects';
import {rankIllustrativeCommonsImages,rankProductCommonsImages,searchCommonsImages} from '../src/server/reusableImages';
import {planArticleMedia} from '../src/server/mediaCandidatePlan';
import type {ArticleData} from '../src/types';
const TITLE='What sources confirm about upcomin adventure bike in 2027 India: an outlook';
const credit={author:'Fixture photographer',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',sourceUrl:'https://commons.wikimedia.org/wiki/File:Fixture.jpg'};
const image=(title:string,description='')=>({title,description,width:1200,height:800,url:'https://upload.wikimedia.org/'+encodeURIComponent(title)+'.jpg',thumbnail:'https://upload.wikimedia.org/'+encodeURIComponent(title)+'.jpg',credit});
test('outlook subject extraction strips framing, year and spelling variant while keeping actual category',()=>{
 assert.equal(visualIllustrativeSubject(TITLE,TITLE),'adventure motorcycle');
 assert.equal(visualIllustrativeSubject('What manufacturers have confirmed',TITLE),'adventure motorcycle');
 assert.equal(visualIllustrativeSubject('Adventure touring motorcycle design',TITLE),'adventure motorcycle');
 assert.equal(visualIllustrativeSubject('Upcoming foldable phones in 2028','Upcoming foldable phones in 2028'),'foldable smartphone');
 assert.equal(visualIllustrativeSubject('Upcoming foldable phone in 2028','Upcoming foldable phone in 2028'),'foldable smartphone');
 assert.equal(visualIllustrativeSubject('KTM 390 Adventure review','KTM 390 Adventure review'),undefined);
 assert.equal(visualIllustrativeSubject('Upcoming adventure bike gravel cycling in 2027','Upcoming adventure bike gravel cycling in 2027'),undefined);
 assert.equal(visualIllustrativeSubject('Future interest rates outlook','Future interest rates outlook'),undefined);
});
test('illustrative category candidates require a real category match, reject cycling/renders/placeholders, label clearly',()=>{
 const candidates=[image('Adventure touring motorcycle'),image('BMW R1200GS','Adventure motorcycle on a road'),image('Adventure bicycle'),image('Road scenery'),image('Upcoming adventure motorcycle concept art'),image('Adventure motorcycle logo')];
 const results=rankIllustrativeCommonsImages(candidates,'adventure motorcycle');
 assert.deepEqual(results.map(x=>x.title),['Adventure touring motorcycle']); // model-only filename with description does not qualify
 assert.equal(results[0].illustrative,true);assert.equal(results[0].illustrationContext,'adventure motorcycle');
 assert.match(results[0].relevance||'',/not a photograph of an announced or future model/);
 assert.deepEqual(rankProductCommonsImages([image('KTM 390 Adventure 2025')],'KTM 390 Adventure 2027'),[]);
});
test('plan uses illustrative query without changing actual heading, no product broadening and no automatic insertion',async()=>{
 const article={id:'outlook-test',title:TITLE,sections:[{id:'s1',type:'heading_text',heading:'What manufacturers have confirmed'},{id:'p1',type:'product_pick',productName:'KTM 390 Adventure 2027'},{id:'s2',type:'heading_text',heading:'Adventure touring motorcycle design'}]} as Pick<ArticleData,'id'|'title'|'sections'|'featuredImageUrl'>;
 // Hero normally follows a product slot; use editorial-only version first.
 const editorial={...article,sections:article.sections.filter(s=>s.type!=='product_pick')};
 const calls:Array<{subject:string;mode:string|undefined}>=[],before=JSON.stringify(editorial);
 const search=async(subject:string,_signal?:AbortSignal,_context?:string,mode?:string)=>{calls.push({subject,mode});return [image('Adventure touring motorcycle'),image('Adventure bicycle')]};
 const plan=await planArticleMedia(editorial,{search});
 assert.equal(JSON.stringify(editorial),before);
 assert.equal(calls.length,1);assert.deepEqual(calls[0],{subject:'adventure motorcycle',mode:'illustrative'});
 assert.equal(plan.slots[0].subject,TITLE);
 assert.equal(plan.slots[0].status,'review');
 assert.equal((plan.slots[0] as any).querySubject,'adventure motorcycle');assert.equal((plan.slots[0] as any).illustrative,true);
 assert.equal(plan.slots[1].subject,'What manufacturers have confirmed');
 assert.equal(plan.slots[1].candidates[0].illustrative,true);
 const product=await planArticleMedia(article,{search});
 assert.equal(product.slots[0].status,'unfilled');assert.equal(product.slots.find(x=>x.kind==='product')?.status,'unfilled');
 assert.ok(calls.some(x=>x.mode==='product'&&x.subject==='KTM 390 Adventure 2027'));
});
test('public search uses constrained illustrative query, rights metadata and no raw news framing',async t=>{
 const old=globalThis.fetch;t.after(()=>globalThis.fetch=old);
 globalThis.fetch=async(input,init)=>{
   const url=new URL(String(input));assert.equal(url.searchParams.get('gsrsearch'),'adventure motorcycle');assert.equal(init?.redirect,'error');
   return Response.json({query:{pages:{a:{title:'File:Adventure touring motorcycle.jpg',imageinfo:[{mime:'image/jpeg',width:1000,height:800,url:'https://upload.wikimedia.org/moto.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Moto.jpg',extmetadata:{LicenseShortName:{value:'CC BY 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by/4.0/'},Artist:{value:'Fixture photographer'}}}]}}}});
 };
 const results=await searchCommonsImages('adventure motorcycle',undefined,'','illustrative');
 assert.equal(results.length,1);assert.equal(results[0].illustrationContext,'adventure motorcycle');
});

test('readable official manufacturer titles/path constrain forecast imagery to named candidate options; reject unrelated source names',async()=>{
 const sources=[
  {title:'2027 KTM 390 ADVENTURE S | KTM India',uri:'https://www.ktm.com/en-in/models/travel/2027-ktm-390-adventure-s.html',excerpt:''},
  {title:'Himalayan 450 – Royal Enfield',uri:'https://www.royalenfield.com/in/en/motorcycles/himalayan/',excerpt:''},
  {title:'F 450 GS | BMW Motorrad',uri:'https://www.bmw-motorrad.in/en/models/adventure/f450gs.html',excerpt:''},
  {title:'Tiger 900 GT Pro | Triumph',uri:'https://www.triumphmotorcycles.in/motorcycles/adventure/tiger-900',excerpt:''},
  {title:'KTM 1290 Adventure R',uri:'https://unverified.example.net/ktm',excerpt:''},
 ];
 assert.deepEqual(visualIllustrativeSubjects(TITLE,TITLE,sources),['KTM 390 Adventure S','Royal Enfield Himalayan 450','BMW F 450 GS','Triumph Tiger 900 GT Pro']);
 const article={id:'outlook-evidence',title:TITLE,sections:[{id:'s1',type:'heading_text' as const,heading:'What manufacturers have confirmed'}],researchEvidence:{topic:TITLE,sources}};
 const calls:string[]=[];
 const p=await planArticleMedia(article,{search:async(subject,_signal,_context,mode)=>{calls.push(subject);assert.equal(mode,'illustrative');return subject==='Royal Enfield Himalayan 450'?[image('Royal Enfield Himalayan 450'),image('Royal Enfield Himalayan 411'),image('Royal Enfield Himalayan 450 rally racing')]:[]}});
 assert.deepEqual(calls,['KTM 390 Adventure S','Royal Enfield Himalayan 450']);
 assert.equal(p.slots[0].subject,TITLE);assert.equal((p.slots[0] as any).querySubject,'Royal Enfield Himalayan 450');
 assert.deepEqual(p.slots[0].candidates.map(x=>x.title),['Royal Enfield Himalayan 450']);
 assert.match(p.slots[0].candidates[0].relevance||'',/not proof of an upcoming or future model/);
 assert.equal(p.slots[1].candidates[0].illustrationContext,'Royal Enfield Himalayan 450');
 const empty=await planArticleMedia({...article,researchEvidence:{topic:TITLE,sources:[sources[4]]}},{search:async()=>{throw Error('must not search generic fallback')}});
 assert.ok(empty.slots.every(s=>s.status==='unfilled'&&s.reason?.includes('manufacturer evidence')));
});

test('named model lookup uses exact filename-prefix catalogue on Cirrus busy, retains rights and rejects concept descriptions',async t=>{
 const old=globalThis.fetch;t.after(()=>globalThis.fetch=old);
 const calls:string[]=[];
 globalThis.fetch=async(input)=>{
   const url=new URL(String(input));calls.push(url.searchParams.get('generator')||'');
   if(calls.length===1)return Response.json({error:{code:'cirrussearch-too-busy-error'}});
   assert.equal(url.searchParams.get('gaiprefix'),'BMW F 450 GS');
   return Response.json({query:{pages:{a:{title:'File:BMW F 450 GS EICMA 2024.jpg',imageinfo:[{mime:'image/jpeg',width:1000,height:800,url:'https://upload.wikimedia.org/concept.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Concept.jpg',extmetadata:{LicenseShortName:{value:'CC BY 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by/4.0/'},Artist:{value:'Fixture photographer'},ImageDescription:{value:'Concept BMW F 450 GS'}}}]},b:{title:'File:BMW F450GS production motorcycle.jpg',imageinfo:[{mime:'image/jpeg',width:1000,height:800,url:'https://upload.wikimedia.org/production.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:Production.jpg',extmetadata:{LicenseShortName:{value:'CC BY 4.0'},LicenseUrl:{value:'https://creativecommons.org/licenses/by/4.0/'},Artist:{value:'Fixture photographer'},ImageDescription:{value:'Existing production motorcycle'}}}]}}}});
 };
 const results=await searchCommonsImages('BMW F 450 GS',undefined,'','illustrative');
 assert.deepEqual(calls,['search','allimages']);
 assert.deepEqual(results.map(x=>x.title),['BMW F450GS production motorcycle']);
 assert.equal(results[0].illustrationContext,'BMW F 450 GS');
});
