import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {ArticleData,Section} from '../src/types';
import {planArticleLayout,ARTICLE_LAYOUT_PRESETS} from '../src/utils/articleLayoutPlan';
const base:ArticleData={id:'layout-draft',title:'Article',slug:'article',category:'Guide',readTime:'3 min',date:'2026-12-24',author:'Editor',description:'A guide',heroLabel:'Journal',canonicalBase:'https://test.example/',sections:[],affiliateDisclosure:true,standaloneCss:false,showTableOfContents:true,updatedAt:'2026-12-24',sources:[{title:'Official specifications',uri:'https://maker.test/specs'},{title:'Original report',uri:'https://report.test/findings'}]};
const prose=(id:string,heading='Details'):Section=>({id,type:'heading_text',heading,body:'Existing substantive editorial text.'});
const card=(id:string,productName:string,extra:Partial<Section>={}):Section=>({id,type:'product_pick',productName,productVerdict:'Actual researched verdict.',productUrl:'https://merchant.test/p/'+id,productSourceUrl:'https://maker.test/'+id,...extra});
const article=(sections:Section[],format?:string,extra:Partial<ArticleData>={}):ArticleData=>({...base,sections,editorialIntent:format?{format,styleId:'editorial_journalist',styleLabel:'Editorial',formatSource:'manual',styleSource:'manual'}:undefined,...extra});
test('validated editorial format chooses the corresponding actual semantic layout',()=>{
 const table:Section={id:'comparison',type:'comparison_table',heading:'Options',comparisonRows:[{id:'a',item:'A',bestFor:'Small desk',price:'',verdict:'One screen'},{id:'b',item:'B',bestFor:'Large desk',price:'',verdict:'Two screens'}]};
 const tutorial:Section={id:'steps',type:'how_to_steps',tutorialSteps:[{id:'1',stepNumber:1,title:'Turn off device',instruction:'Unplug it first'},{id:'2',stepNumber:2,title:'Inspect',instruction:'Inspect the connector'}]};
 assert.equal(planArticleLayout(article([card('a','A'),card('b','B')],'product_roundup')).preset,'buying-guide');
 assert.equal(planArticleLayout(article([table],'comparison')).preset,'comparison');
 assert.equal(planArticleLayout(article([card('a','A')],'single_review')).preset,'product-review');
 assert.equal(planArticleLayout(article([tutorial],'howto_tutorial')).preset,'how-to');
 assert.equal(planArticleLayout(article([prose('a')],'explainer_guide')).preset,'deep-explainer');
 assert.equal(planArticleLayout(article([prose('a')],'news_analysis')).preset,'trend-editorial');
 assert.equal(planArticleLayout(article([prose('a')],'listicle_ideas')).preset,'deep-explainer');
 assert.equal(planArticleLayout(article([card('a','A')],undefined,{frameworkType:'review'})).selection,'framework');
});
test('invalid or unsupported overrides fail closed to actual content; valid override only selects existing compatible design',()=>{
 const a=article([prose('a'),prose('b')],'product_roundup');
 assert.equal(planArticleLayout(a).preset,'deep-explainer');
 assert.equal(planArticleLayout(a).selection,'content-fallback');
 assert.equal(planArticleLayout(a,'<script>alert(1)</script>').preset,'deep-explainer');
 assert.equal(planArticleLayout(a,'standard').selection,'override');
 assert.equal(planArticleLayout(a,'comparison').preset,'deep-explainer');
 assert.equal(planArticleLayout(article([],'bogus-format')).preset,'standard');
 assert.ok(ARTICLE_LAYOUT_PRESETS.includes(planArticleLayout(a).preset));
});
test('true authored source-linked summary is highlighted without moving content or inventing facts',()=>{
 const a=article([prose('intro','Introduction'),{id:'facts',type:'key_takeaways',heading:'Key findings',takeaways:['An actual fact.','Another fact.'],sourceIds:[1,2,2,99]},prose('close','Conclusion')],'explainer_guide');
 const before=JSON.stringify(a),p=planArticleLayout(a);
 assert.equal(JSON.stringify(a),before);
 assert.deepEqual(p.sections.map(x=>x.sectionId),['intro','facts','close']);
 assert.deepEqual(p.sections.map(x=>x.anchor),['section-1','section-2','section-3']);
 assert.deepEqual(p.atAGlance?.items,['An actual fact.','Another fact.']);
 assert.equal(p.atAGlance?.kind,'authored-summary');assert.equal(p.atAGlance?.index,1);
 assert.deepEqual(p.atAGlance?.evidence.map(r=>r.url),['https://maker.test/specs','https://report.test/findings']);
 assert.ok(p.sections.every(x=>x.headingLevel===2||x.headingLevel===null));
 const noLink=article([{id:'summary',type:'key_takeaways',takeaways:['Uncited claim']},prose('x')],'explainer_guide');
 assert.equal(planArticleLayout(noLink).atAGlance,undefined);
});
test('actual comparison rows require distinct source-linked substantive data; no fabrication or duplicate rows',()=>{
 const rows=[{id:'a',item:'A',bestFor:'Small desks',price:'',verdict:'One screen',sourceUrl:'https://maker.test/a',url:'https://shop.test/a'},
 {id:'a2',item:'A',bestFor:'Repeat',price:'',verdict:'Duplicate',sourceUrl:'https://maker.test/a'},
 {id:'b',item:'B',bestFor:'Shared work',price:'',verdict:'Two screens',sourceUrl:'https://maker.test/b'},
 {id:'c',item:'C',bestFor:'',price:'',verdict:'TBD',sourceUrl:'https://maker.test/c'},
 {id:'d',item:'D',bestFor:'Useful',price:'',verdict:'Maybe',sourceUrl:'javascript:alert(1)'}];
 const a=article([{id:'t',type:'comparison_table',comparisonRows:rows}],'comparison');
 const before=JSON.stringify(a),plan=planArticleLayout(a);
 assert.equal(plan.atAGlance?.kind,'authored-comparison');
 assert.deepEqual(plan.atAGlance?.rowIndexes,[0,2]);
 assert.deepEqual(plan.atAGlance?.evidence.map(x=>x.url),['https://maker.test/a','https://maker.test/b']);
 assert.equal(plan.sections[0].presentation,'scroll-table');
 assert.equal(JSON.stringify(a),before);assert.equal(a.sections[0].comparisonRows![0].url,'https://shop.test/a');
 const missing=article([{id:'t',type:'comparison_table',comparisonRows:rows.map(x=>({...x,sourceUrl:undefined}))}],'comparison');
 assert.equal(planArticleLayout(missing).atAGlance,undefined);
});
test('presentation preserves merchant URLs, review gates, mobile semantics and existing ad policy',()=>{
 const a=article([prose('intro','Introduction'),card('a','A',{productLinkReview:true}),card('b','B',{productUrl:'https://amazon.com/'}),{id:'image',type:'image_caption',imageUrl:'https://owner.test/photo.jpg'},prose('end','Conclusion')],'product_roundup',{reserveAdSlots:false,adSlotsOverride:'off'});
 const plan=planArticleLayout(a);
 assert.equal(plan.sections[1].purchaseLink,'review-required');assert.equal(plan.sections[2].purchaseLink,'missing');
 assert.equal(a.sections[1].productUrl,'https://merchant.test/p/a');
 assert.equal(plan.sections[3].headingLevel,null);assert.equal(plan.sections[3].role,'visual');
 assert.equal(plan.responsive.mobileFlow,'single-column');assert.equal(plan.responsive.minimumTouchTargetPx,44);
 assert.ok(plan.responsive.respectReducedMotion);assert.equal(plan.responsive.tableOverflow,'horizontal-scroll');
 assert.equal(plan.ads.neverInsertAds,true);assert.deepEqual(plan.ads.protectedSectionIndexes,[0,1,2,3,4]);assert.equal(a.adSlotsOverride,'off');
});
test('incomplete empty or unknown blocks are plain, not decorative fake products/tables',()=>{
 const empty=article([{id:'p',type:'product_pick',productName:'TBD',productUrl:'https://amazon.com/'},{id:'table',type:'comparison_table',comparisonRows:[]}],'product_roundup');
 const p=planArticleLayout(empty);
 assert.equal(p.preset,'standard');assert.ok(p.sections.every(x=>!x.populated&&x.presentation==='plain'));
 assert.equal(p.atAGlance,undefined);
});

import {generateArticleHtml} from '../src/utils/generators';
import {BUILTIN_THEMES} from '../src/utils/themeEngine';
test('HTML layout presets mark real document structure, preserve order, existing citations, merchant links and ad state',()=>{
 const sections:Section[]=[prose('intro','Introduction'),{id:'summary',type:'key_takeaways',heading:'Key facts',takeaways:['Sourced existing fact.'],sourceIds:[1]},card('a','Alpha'),card('b','Beta'),{id:'comparison',type:'comparison_table',heading:'Compare options',comparisonRows:[{id:'a',item:'Alpha',bestFor:'Small desk',price:'',verdict:'One screen',url:'https://merchant.test/p/a',sourceUrl:'https://maker.test/a'},{id:'b',item:'Beta',bestFor:'Large desk',price:'',verdict:'Two screens',url:'https://merchant.test/p/b',sourceUrl:'https://maker.test/b'}]},prose('closing','Conclusion')];
 const draft=article(sections,'comparison',{standaloneCss:true,adSlotsOverride:'off'});
 const before=JSON.stringify(draft);const html=generateArticleHtml(draft);
 assert.equal(JSON.stringify(draft),before);assert.match(html,/<article[^>]+data-brief-layout="comparison"/);
 assert.match(html,/<div class="takeaways-box"[^>]+data-at-a-glance="true"/);assert.match(html,/<h2>Key facts<\/h2>/);
 assert.match(html,/<div class="comparison-wrap"[^>]+role="region" tabindex="0" aria-label="Scrollable comparison table"/);
 assert.match(html,/<th scope="col">Option<\/th>/);assert.match(html,/href="https:\/\/merchant.test\/p\/a"[^>]+rel="sponsored noopener noreferrer nofollow"/);
 assert.match(html,/href="#source-1"/);assert.doesNotMatch(html,/data-ad-slot=/);assert.equal((html.match(/Sourced existing fact\./g)||[]).length,1);
 assert.deepEqual([...html.matchAll(/id="section-(\d+)" data-section-id="([^"]+)"/g)].map(x=>x[2]),sections.map(s=>s.id));
 assert.match(generateArticleHtml({...draft,layoutOverride:'buying-guide'},BUILTIN_THEMES[0]),/<article[^>]+data-brief-layout="buying-guide"/);
});
test('how-to outputs a real ordered list; overview, buying-guide and trend styles are distinct without fabricated timeline entries',()=>{
 const steps:Section={id:'steps',type:'how_to_steps',tutorialSteps:[{id:'1',stepNumber:1,title:'Inspect',instruction:'Inspect the actual source.'},{id:'2',stepNumber:2,title:'Check',instruction:'Check the details.'}]};
 const draft=article([prose('a'),steps],'howto_tutorial',{standaloneCss:true});
 const html=generateArticleHtml(draft);assert.match(html,/<article[^>]+data-brief-layout="how-to"/);assert.match(html,/<ol class="tutorial-steps-list">[\s\S]*<li class="tutorial-step-card">[\s\S]*<\/ol>/);assert.match(html,/prefers-reduced-motion/);
 assert.match(generateArticleHtml(article([prose('a'),prose('b')],'news_analysis')),/<article[^>]+data-brief-layout="trend-editorial"/);
 assert.match(generateArticleHtml(article([prose('a'),prose('b')],'explainer_guide')),/<article[^>]+data-brief-layout="deep-explainer"/);
});
