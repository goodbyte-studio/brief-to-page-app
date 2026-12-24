import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { STARTER_TEMPLATES } from '../src/constants/templates';
import { buildSeoReadiness,safeAuditAction } from '../src/utils/seoReviewUi';
import { ArticleAuditPanel } from '../src/components/ArticleAuditPanel';
import { Header } from '../src/components/Header';
import type { ArticleData } from '../src/types';
const draft:ArticleData = {...STARTER_TEMPLATES[0],id:'test-review',title:'A descriptive topic',slug:'stable-slug',readTime:'2 min read',description:'An accurate existing description.',affiliateTag:'',affiliateDisclosure:false,sections:[
 {id:'a',type:'heading_text',heading:'Useful overview',body:'This article explains the topic in plain terms for readers. The final answer is based on available evidence.'},
 {id:'b',type:'heading_text',heading:'Additional context',body:'An example provides details.'},
 {id:'c',type:'heading_text',heading:'A closer look',body:'Review the limitations.'},
]};
const noop=()=>{};
test('empty draft and already complete metadata have different disabled reasons',()=>{
 const empty={...draft,sections:[],description:'',slug:'',readTime:''};
 const result=buildSeoReadiness(empty);
 assert.equal(result.hasDraft,false);
 assert.equal(result.fixCount,0);
 assert.match(result.reason,/Empty drafts/);
 assert.match(renderToStaticMarkup(React.createElement(ArticleAuditPanel,{article:empty,onApplyFix:noop})),/disabled=""[^>]*>Apply safe SEO fixes \(0\)/);
 const complete=buildSeoReadiness(draft);
 assert.equal(complete.fixCount,0);
 assert.match(complete.reason,/remaining items need editorial or site review/);
 assert.equal(complete.checks.find(c=>c.label==='Mobile preview')?.status,'manual');
 const html=renderToStaticMarkup(React.createElement(ArticleAuditPanel,{article:draft,onApplyFix:noop,onOpenReviewControl:noop}));
 assert.match(html,/Open mobile preview/);
 assert.match(html,/Review article sources/);
 assert.match(html,/Configure website profile/);
});
test('safe local fixes are exact missing fields from actual input; AI-generated rewrites are never auto applied',()=>{
 const missing={...draft,description:'',slug:'',readTime:'',showTableOfContents:false};
 const ready=buildSeoReadiness(missing);
 assert.deepEqual(Object.keys(ready.updates).sort(),['description','readTime','slug']);
 assert.equal(ready.updates.description,'This article explains the topic in plain terms for readers.');
 assert.equal(ready.checks.find(c=>c.label==='Search description')?.update?.description,ready.updates.description);
 const item={id:'a',priority:'high' as const,category:'metadata',title:'Change it',explanation:'AI proposal'};
 for(const fixType of ['optimize_meta','add_faq','add_geo_summary','insert_keywords','enable_disclosure'] as const) {
   assert.equal(safeAuditAction({...item,fixType,fixPayload:{title:'fabricated',slug:'changed',description:'unverified'}},missing),undefined);
 }
 assert.deepEqual(safeAuditAction({...item,fixType:'enable_toc'},missing),{showTableOfContents:true});
 assert.equal(safeAuditAction({...item,fixType:'enable_toc'},{...missing,sections:[]}),undefined);
});
test('header has distinct SEO/GEO and Themes destinations and only the active view is marked current',()=>{
 const html=renderToStaticMarkup(React.createElement(Header,{activeTab:"studio",studioSubTab:"themes",hubSubTab:"engine",onOpenResearch:noop,onOpenComposerTool:noop,onOpenStudio:noop,onChangeTab:noop,onOpenDrafts:noop,onDownloadHtml:noop,onOpenPublishModal:noop,draftCount:0}));
 assert.match(html,/SEO &amp; GEO/);
 assert.match(html,/>Themes</);
 assert.doesNotMatch(html,/SEO &amp; Themes/);
 const nav=html.match(/<nav[^>]*>[\s\S]*?<\/nav>/)?.[0]||'';
 assert.equal((nav.match(/aria-current="page"/g)||[]).length,1);
 assert.match(nav,/aria-current="page"[^>]*>[\s\S]*?<span[^>]*>Themes<\/span>/);
});
