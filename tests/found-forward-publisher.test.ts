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
const payload={schema:'brief-found-forward-v1',operation:'check',slug:article.slug,canonical:articlePermalink(article),html,title:article.title,description:article.description,category:article.category,author:article.author,date:article.date,readTime:article.readTime,tags:[]};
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
  return Response.json({ok:true,status:'available',canonical:payload.canonical});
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
 const mocked:typeof fetch=async(u,init)=>{assert.equal(u,base+'/publish-api.php');assert.equal(new Headers(init?.headers).get('authorization'),'Bearer '+token);return Response.json({ok:true,status:'available',canonical:body.canonical});};
 assert.equal((await sendFoundForward(body,token,mocked,base)).status,'available');
});
