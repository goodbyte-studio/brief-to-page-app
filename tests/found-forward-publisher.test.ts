import test from 'node:test';
import assert from 'node:assert/strict';
import {composeSuppliedArticle,EMPTY_PUBLISHING_INPUT} from '../src/utils/publishingInput';
import {applySiteProfile,articlePermalink} from '../src/utils/siteProfile';
import {BUILTIN_THEMES} from '../src/utils/themeEngine';
import {generateArticleHtml} from '../src/utils/generators';
import {sendFoundForward,FOUND_FORWARD_ENDPOINT,selectPublisher} from '../src/server/foundForwardPublisher';

const theme=BUILTIN_THEMES.find(x=>x.id==='found-forward-live')!;
const article=applySiteProfile(composeSuppliedArticle({...EMPTY_PUBLISHING_INPUT,title:'Synthetic site test',article:'An original synthetic editorial paragraph.\n\n## What matters\n\nKeep the source visible.',description:'Synthetic review only.',author:'Test author',references:'Source | https://example.org/source'},'synthetic','2026-12-25T00:00:00Z'),theme);
const html=generateArticleHtml({...article,standaloneCss:true,floatingAffiliateBar:false},theme);
const payload={schema:'brief-found-forward-v1',draftId:article.id,themeId:theme.id,operation:'check',slug:article.slug,canonical:articlePermalink(article),html,title:article.title,description:article.description,category:article.category,author:article.author,date:article.date,readTime:article.readTime,tags:[]};
const token='synthetic-only-token-not-a-live-secret-123';

test('profile preserves authored content and configures correct canonical and no ads',()=>{
 assert.match(html,/https:\/\/foundnforward\.42web\.io\/blog\/synthetic-site-test\.html/);
 assert.match(html,/An original synthetic editorial paragraph/);
 assert.match(html,/Found &amp; Forward/);
 assert.match(html,/BreadcrumbList/);assert.match(html,/aria-label="Breadcrumb"/);
 assert.match(html,/https:\/\/example.org\/source/);
 assert.equal(article.reserveAdSlots,false);
 assert.doesNotMatch(html,/class="ff-ad-slot/);
});
test('fixed endpoint, no redirect, exact status and no credential in body',async()=>{
 let calls=0; const remote:typeof fetch=async(u,init)=>{
  calls++; assert.equal(u,FOUND_FORWARD_ENDPOINT);assert.equal(init?.redirect,'error');
  assert.equal(new Headers(init?.headers).get('authorization'),'Bearer '+token);
  assert.ok(!String(init?.body).includes(token));
  return Response.json({ok:true,status:'available',canonical:payload.canonical,receipt:'1234567890.'+'a'.repeat(64)});
 };
 assert.equal((await sendFoundForward(payload,token,remote)).status,'available');
 await assert.rejects(sendFoundForward({...payload,canonical:'https://evil.example'},token,remote));
 await assert.rejects(sendFoundForward({...payload,operation:'publish'},token,remote));
 await assert.rejects(sendFoundForward(payload,undefined,remote));
 assert.equal(calls,1);
 await assert.rejects(sendFoundForward(payload,token,async()=>new Response('Conflict',{status:409})),/already exists/);
 await assert.rejects(sendFoundForward(payload,token,async()=>Response.json({ok:true,status:'published',canonical:payload.canonical})),/expected result/);
});

test('custom website requires exact operator-configured origin and uses separate scoped token',async()=>{
 const base='https://another.example';
 const env={CUSTOM_PUBLISH_TARGETS_JSON:JSON.stringify({[base]:token})};
 assert.deepEqual(selectPublisher({site:base},env),{base,token});
 assert.throws(()=>selectPublisher({site:'https://wrong.example'},env),/no configured/);
 for(const value of ['http://another.example','https://another.example/abc','https://user:pass@another.example','https://127.0.0.1','https://another.example:8443'])assert.throws(()=>selectPublisher({site:value},env));
 const body={...payload,canonical:base+'/blog/'+payload.slug+'.html'};
 const mocked:typeof fetch=async(u,init)=>{assert.equal(u,base+'/publish-api.php');assert.equal(new Headers(init?.headers).get('authorization'),'Bearer '+token);return Response.json({ok:true,status:'available',canonical:body.canonical,receipt:'1234567890.'+'a'.repeat(64)});};
 assert.equal((await sendFoundForward(body,token,mocked,base)).status,'available');
});

import {isPublicPublisherIp,resolvePinnedAddress,localPublisherOrigin,createPublisherReceipts} from '../src/server/foundForwardPublisher';
test('actual remote socket and proxy headers are independently checked',()=>{
 const h={host:'127.0.0.1:3000',origin:'http://127.0.0.1:3000'};
 assert.equal(localPublisherOrigin('127.0.0.1',h,true),true);
 assert.equal(localPublisherOrigin('::ffff:127.0.0.1',h,true),true);
 assert.equal(localPublisherOrigin('192.168.1.2',h,true),false);
 assert.equal(localPublisherOrigin('127.0.0.1',{...h,'x-forwarded-for':'1.2.3.4'},true),false);
 assert.equal(localPublisherOrigin('127.0.0.1',{...h,forwarded:'for=127.0.0.1'},true),false);
 assert.equal(localPublisherOrigin('127.0.0.1',{...h,origin:'https://evil.example'},true),false);
});
test('DNS all-results check denies mixed, mapped, reserved, private and link-local answers',async()=>{
 for(const a of ['127.0.0.1','10.0.0.1','192.168.1.1','169.254.169.254','100.64.0.1','198.18.0.1','192.0.2.1','203.0.113.1','224.0.0.1','::1','::ffff:8.8.8.8','::ffff:127.0.0.1','fe80::1','fc00::1','2001:db8::1','2002:7f00:1::'])assert.equal(isPublicPublisherIp(a),false,a);
 assert.equal(isPublicPublisherIp('8.8.8.8'),true);
 assert.equal(isPublicPublisherIp('2606:4700:4700::1111'),true);
 await assert.rejects(resolvePinnedAddress('fixture.example',async()=>[{address:'8.8.8.8',family:4},{address:'127.0.0.1',family:4}]));
 let resolutions=0;const changing=async()=>++resolutions===1?[{address:'8.8.8.8',family:4}]:[{address:'127.0.0.1',family:4}];
 assert.deepEqual(await resolvePinnedAddress('fixture.example',changing),{address:'8.8.8.8',family:4});
 assert.equal(resolutions,1);await assert.rejects(resolvePinnedAddress('fixture.example',changing));
});
test('preflight receipt is one-use, expires and binds exact draft, theme, site and rendered document',()=>{
 let time=0;const receipts=createPublisherReceipts(()=>time);
 let receipt=receipts.issue(payload,'https://foundnforward.42web.io','remote');
 const publish={...payload,operation:'publish',confirmed:true,receipt};
 assert.equal(receipts.consume(publish,'https://foundnforward.42web.io'),'remote');
 assert.throws(()=>receipts.consume(publish,'https://foundnforward.42web.io'));
 for(const change of [{title:'changed'},{html:payload.html+' '},{draftId:'other'},{themeId:'other'}]){
  receipt=receipts.issue(payload,'https://foundnforward.42web.io','remote');
  assert.throws(()=>receipts.consume({...publish,receipt,...change},'https://foundnforward.42web.io'));
 }
 receipt=receipts.issue(payload,'https://foundnforward.42web.io','remote');time=300001;
 assert.throws(()=>receipts.consume({...publish,receipt},'https://foundnforward.42web.io'));
});

import {settlePublisherResponse} from '../src/server/foundForwardPublisher';
test('stream-end unsupported and malformed HTTP statuses reject without crashing the event loop',async()=>{
 const respond=(status:unknown)=>new Promise<Response>((resolve,reject)=>queueMicrotask(()=>settlePublisherResponse(status,'application/json',Buffer.alloc(0),resolve,reject)));
 for(const status of [204,205,304,301,undefined,0,100,206,600,200.5,NaN,'200'])await assert.rejects(respond(status),/Unexpected publisher HTTP status/);
 assert.equal((await respond(409)).status,409);
 assert.equal((await respond(200)).status,200);
});
