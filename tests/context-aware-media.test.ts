import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCommonsQuery,parseCommonsImages,rankCommonsImages,searchCommonsImages} from '../src/server/reusableImages';
import {createManualMediaCredit,renderMediaCredit,safeEditorialImageUrl,featuredImageFigure} from '../src/utils/mediaRights';

const credit={author:'Fixture photographer',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',sourceUrl:'https://commons.wikimedia.org/wiki/File:Fixture.jpg'};
function item(title:string,description='',id=title){return {title,description,url:'https://upload.wikimedia.org/'+encodeURIComponent(id)+'.jpg',thumbnail:'https://upload.wikimedia.org/'+encodeURIComponent(id)+'.jpg',credit};}
function fixture(title:string,license='CC BY 4.0',licenseUrl=credit.licenseUrl,description='',size={width:1200,height:800}){
 const name=encodeURIComponent(title);
 return {title:'File:'+title+'.jpg',imageinfo:[{url:'https://upload.wikimedia.org/'+name+'.jpg',thumburl:'https://upload.wikimedia.org/thumb/'+name+'.jpg',descriptionurl:'https://commons.wikimedia.org/wiki/File:'+name+'.jpg',mime:'image/jpeg',...size,extmetadata:{LicenseShortName:{value:license},LicenseUrl:{value:licenseUrl},Artist:{value:'<a>Fixture photographer</a>'},ImageDescription:{value:description}}}]};
}
test('article and section topics select real specific terms, not generic stock or wrong model',()=>{
 assert.equal(buildCommonsQuery('Best 10 wireless headphones in 2026'),'wireless headphone');
 const headphones=[item('Sony WH 1000XM5 wireless headphones'),item('Sony WH 1000XM4 wireless headphones'),item('Generic desk with coffee'),item('Sony WH 1000XM5 logo'),item('Desk scene','A headphone'),item('Sony WH 1000XM5 placeholder')];
 assert.deepEqual(rankCommonsImages(headphones,'Sony WH-1000XM5 review').map(x=>x.title),['Sony WH 1000XM5 wireless headphones']);
 assert.equal(rankCommonsImages([item('iPhone 14 Pro'),item('iPhone 15 Pro')],'iPhone 15 Pro').map(x=>x.title).join(','),'iPhone 15 Pro');
 assert.deepEqual(rankCommonsImages([item('Generic lifestyle workspace')],'Why do sunsets turn red?'),[]);
 assert.deepEqual(rankCommonsImages([item('An ancient clock')],'Overview'),[]);
 assert.match(buildCommonsQuery('Battery life','Sony WH-1000XM5 review'),/sony wh 1000xm5/);
 assert.deepEqual(rankCommonsImages([item('Sony WH 1000XM5','Battery life and charging'),item('Phone battery life')],'Battery life','Sony WH 1000XM5 review').map(x=>x.title),['Sony WH 1000XM5']);
});
test('license URL and name agree, no restricted or junk candidates',()=>{
 const candidates=parseCommonsImages({query:{pages:{a:fixture('Cambridge coffee brewer'),b:fixture('Wrong license','CC BY 4.0','https://creativecommons.org/licenses/by-nc/4.0/'),c:fixture('Wrong version','CC BY 4.0','https://creativecommons.org/licenses/by/3.0/'),d:fixture('Tiny','CC BY 4.0',credit.licenseUrl,'',{width:100,height:100}),e:fixture('CC0 photo','CC0 1.0','https://creativecommons.org/publicdomain/zero/1.0/'),f:fixture('Public domain archive','Public domain',''),g:fixture('Cambridge coffee brewer')}}});
 assert.equal(candidates.length,3);
 assert.deepEqual(candidates.map(x=>x.title),['Cambridge coffee brewer','CC0 photo','Public domain archive']);
});
test('search entry point sends bounded specific query and returns only ranked images',async t=>{
 const original=globalThis.fetch;
 const calls:string[]=[];
 t.after(()=>globalThis.fetch=original);
 globalThis.fetch=async(input,init)=>{
   const url=new URL(String(input));calls.push(url.href);
   assert.equal(url.origin,'https://commons.wikimedia.org');assert.equal(init?.redirect,'error');
   assert.equal(url.searchParams.get('gsrsearch'),'espresso machine');
   return Response.json({query:{pages:{a:fixture('Espresso machine close-up'),b:fixture('Coffee table and laptop'),c:fixture('Espresso machine logo')}}});
 };
 const results=await searchCommonsImages('Best espresso machine guide');
 assert.equal(calls.length,1);assert.equal(results.length,1);assert.equal(results[0].title,'Espresso machine close-up');
 assert.match(results[0].relevance||'',/espresso, machine/);
});
test('local authorized uploads retain credit even without public source, safe URLs only',()=>{
 const local=createManualMediaCredit('Photographer <Om>','My own work');
 assert.match(renderMediaCredit(local),/Photographer &lt;Om&gt; · My own work/);
 assert.throws(()=>createManualMediaCredit('Photographer','Permission','javascript:alert(1)'));
 assert.equal(safeEditorialImageUrl('data:image/svg+xml;base64,PHN2Zz4='),'');
 assert.match(featuredImageFigure({title:'Article',featuredImageUrl:'data:image/png;base64,AAAA',featuredImageAlt:'A real photo',featuredImageCredit:local}),/My own work/);
 assert.doesNotMatch(renderMediaCredit({...credit,sourceUrl:'javascript:alert(1)',licenseUrl:'javascript:alert(2)'}),/javascript:/);
});
