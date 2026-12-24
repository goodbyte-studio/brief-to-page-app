import { listingManifest } from '../src/utils/listingManifest';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STARTER_TEMPLATES} from '../src/constants/templates';
import {BUILTIN_THEMES} from '../src/utils/themeEngine';
import {applySiteProfile,normalizedSiteBase} from '../src/utils/siteProfile';
import {generateArticleHtml} from '../src/utils/generators';
import {featuredImageFigure} from '../src/utils/mediaRights';
import {localPublicationReview,youtubeReference} from '../src/utils/publicationExtras';
test('site profiles preserve original draft and use separate per-draft brand/domain',()=>{
 const original=STARTER_TEMPLATES[0], theme={...BUILTIN_THEMES[1],id:'new-profile',siteName:'River Paper',siteBaseUrl:'https://river.example/',siteAuthor:'River Editorial'};
 const profile=applySiteProfile(original,theme);
 assert.equal(profile.themeId,'new-profile');assert.equal(profile.heroLabel,'River Paper');assert.equal(profile.canonicalBase,'https://river.example');
 assert.notEqual(original.canonicalBase,profile.canonicalBase);assert.equal(normalizedSiteBase('https://user:pass@example.org/'),'');
 assert.match(generateArticleHtml(profile,theme),/https:\/\/river\.example\/blog\//);
});
test('safe SEO additions leave existing title, slug and source text unchanged; ad layout and video references opt-in',()=>{
 const original={...STARTER_TEMPLATES[0],description:'',readTime:'',slug:'stable-url',sections:[{id:'s',type:'heading_text' as const,body:'A clearly written first sentence demonstrates the article topic. It explains the context.'},...STARTER_TEMPLATES[0].sections]};
 const {updates}=localPublicationReview(original);
 assert.ok(updates.description);assert.equal(updates.title,undefined);assert.equal(updates.slug,undefined);assert.equal(updates.sections,undefined);
 const video=youtubeReference('https://youtu.be/abcdef12345?si=example');
 assert.deepEqual(video,{url:'https://www.youtube.com/watch?v=abcdef12345',title:'YouTube video reference'});
 assert.equal(youtubeReference('https://youtube.com.evil.example/watch?v=abcdef12345'),null);
 assert.doesNotMatch(generateArticleHtml(original),/data-ad-slot/);
 const sections=Array.from({length:5},(_,i)=>({id:"prose-"+i,type:"heading_text" as const,heading:"A useful section "+i,body:Array(90).fill("Evidence").join(" ")}));
 const rendered=generateArticleHtml({...original,sections,reserveAdSlots:true,videoReferences:[video!]});
 assert.match(rendered,/data-ad-slot="mid-article"/);assert.match(rendered,/YouTube video reference/);assert.doesNotMatch(rendered,/adsbygoogle|<iframe[^>]*youtube/);
});
test('featured image renders alt text and linked license credit without unsafe schemes',()=>{
 const article={title:'Example',featuredImageUrl:'https://upload.wikimedia.org/example.jpg',featuredImageAlt:'Clear description',featuredImageCredit:{author:'A Photographer',license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',sourceUrl:'https://commons.wikimedia.org/wiki/File:Example.jpg'}};
 const fig=featuredImageFigure(article);
 assert.match(fig,/alt="Clear description"/);assert.match(fig,/CC BY 4\.0/);assert.match(fig,/commons.wikimedia.org/);
 assert.equal(featuredImageFigure({...article,featuredImageUrl:'javascript:alert(1)'}),'');
});


test('standalone article export has no fake nav or legacy brand; listing metadata follows configured path',()=>{
 const original={...STARTER_TEMPLATES[0],canonicalBase:'',heroLabel:'',author:'Editorial team',standaloneCss:true,featuredImageUrl:'data:image/png;base64,abc',featuredImageAlt:'Sample photo'};
 const html=generateArticleHtml(original);
 assert.doesNotMatch(html,/<nav class="journal-nav"|Shop the edit|Setup lab|Back to Journal|href="\.\.\/index\.html"|<meta property="og:site_name"|<link rel="canonical"/i);
 assert.doesNotMatch(html,/<title>[^<]*Editorial team/);
 assert.match(html,/data:image\/png;base64,abc/);
 const article={...original,canonicalBase:'https://example.org',articleDirectory:'articles/guides',heroLabel:'River Journal'};
 const manifest=listingManifest(article);
 assert.equal(manifest.canonical,'https://example.org/articles/guides/'+manifest.filename);
 assert.equal(manifest.image?.storage,'embedded');assert.equal(manifest.image?.alt,'Sample photo');assert.equal(manifest.seo.previewOnly,true);
 assert.ok(generateArticleHtml(article).includes(manifest.canonical!));
 assert.equal(listingManifest(original).canonical,null);
});

test('publication review flags generic/unread product links, missing source and visual rights',()=>{
 const article={...STARTER_TEMPLATES[0],frameworkType:'roundup' as const,canonicalBase:'',sections:[{id:'bad',type:'product_pick' as const,productName:'Fixture',productUrl:'https://amazon.com',productSourceType:'merchant-lead',productImageUrl:'/images/placeholder.jpg'}]};
 const review=localPublicationReview(article).checks;for(const label of ['Product links','Product evidence','Image reuse records','Standalone media paths','Canonical site URL','Mobile preview'])assert.equal(review.find(c=>c.label===label)?.ok,false,label);
});

test('profile ad defaults are inherited, explicit overrides stay intact, and final HTML has only hidden unconfigured hooks',()=>{
 const article={...STARTER_TEMPLATES[0],reserveAdSlots:undefined,sections:Array.from({length:6},(_,i)=>({id:'sec'+i,type:'heading_text' as const,heading:'Useful point '+i,body:Array(90).fill('Evidence').join(' ')}))};
 const theme={...BUILTIN_THEMES[0],id:'site-ad-on',siteAdSlotsDefault:true};
 const inherited=applySiteProfile(article,theme);
 assert.equal(inherited.adSlotsOverride,'inherit');assert.equal(inherited.reserveAdSlots,true);
 const html=generateArticleHtml(inherited,theme);
 assert.match(html,/data-ad-state="unconfigured" hidden aria-hidden="true"/);
 assert.doesNotMatch(html,/Reserved advertising space · preview only|adsbygoogle/);
 assert.match(generateArticleHtml(inherited,theme,{draftPreview:true}),/Reserved advertising space · preview only/);
 assert.equal(listingManifest(inherited).adLayout.configured,false);
 assert.doesNotMatch(generateArticleHtml({...inherited,adSlotsOverride:'off'},theme),/data-ad-slot/);
 assert.doesNotMatch(generateArticleHtml(inherited,{...theme,siteAdSlotsDefault:false}),/data-ad-slot/);
});
