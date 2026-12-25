import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { STARTER_TEMPLATES } from '../src/constants/templates';
import { preparePublishingReview,prepareEditorialText } from '../src/utils/publishingReview';
import { buildAndValidateArticleSchema,buildLlmsTxt,extractArticleMetrics } from '../src/utils/seoSuite';
import { generateArticleHtml } from '../src/utils/generators';
import type { ArticleData } from '../src/types';

function fixture():ArticleData {
 return {...STARTER_TEMPLATES[0],title:'A useful guide',slug:'keep-this-url',description:'',readTime:'',date:'',updatedAt:'',author:'',heroLabel:'',canonicalBase:'',standaloneCss:true,floatingAffiliateBar:true,featuredImageUrl:'',sections:[{id:'s1',type:'heading_text',heading:'Getting started',body:'Useful evidence explains this practical approach — without making unsupported claims.\n> “A quotation — unchanged.”'}],sources:[{title:'Reference',uri:'https://example.org/reference'}],searchIntent:'informational',frameworkType:'pillar',affiliateDisclosure:false,affiliateTag:undefined};
}

test('publication prep preserves supplied prose default and only derives literal missing metadata',()=>{
 const article=fixture();const original=JSON.stringify(article);
 const result=preparePublishingReview(article);
 assert.equal(JSON.stringify(article),original);
 assert.equal(result.article.sections[0].body,article.sections[0].body);
 assert.equal(result.article.slug,'keep-this-url');
 assert.equal(result.article.description,'Useful evidence explains this practical approach — without making unsupported claims.');
 assert.equal(result.article.readTime,'1 min read');
 assert.equal(result.article.sections.length,1,'Do not force FAQ, padding or new sections');
 assert.match(result.checks.find(c=>c.label==='Source evidence')!.detail,/not independently verified/);
 assert.equal(result.schema.jsonLdObject['@context'],'https://schema.org');
});

test('opt-in punctuation leaves quote, code, URLs, ranges, data and link intact',()=>{
 const input='Clear prose — useful explanation. “Direct — quote.”\n> Block — quote\n`inline — code`\n```js\nconst value = "code — value";\n```\nhttps://example.org/path—a\n[URL — label](https://example.org/a—b)\n10—20\n| A — B | 5 |';
 const output=prepareEditorialText(input,{punctuation:'replace-em-dash'});
 assert.equal(output.replaced,1);
 assert.equal(output.text,input.replace('prose — useful','prose, useful'));
 assert.equal(prepareEditorialText(input).text,input);
 assert.equal(prepareEditorialText('Here is the article:\nA paragraph.\nLet me know if you would like changes.',{removeBoilerplate:true}).text,'A paragraph.\n');
 assert.match(prepareEditorialText('A paragraph.\nHere is the article:\nAnother paragraph.',{removeBoilerplate:true}).text,/Here is the article/);
});

test('schema and exported metadata are identical, no fabricated canonical/date/author/offer or unrelated image',()=>{
 const article=fixture();
 article.featuredImageUrl='data:image/png;base64,abc';
 article.sections.push({id:'p',type:'product_pick',productName:'Test device',productPrice:'$19',productUrl:'https://example.org/device',productSourceType:'merchant-lead'});
 const report=buildAndValidateArticleSchema(article);
 const html=generateArticleHtml(article);
 const {document}=parseHTML(html);
 const node=document.querySelector('script[type="application/ld+json"]')!;
 assert.deepEqual(JSON.parse(node.textContent!),report.jsonLdObject);
 const articleNode=(report.jsonLdObject['@graph'] as any[])[0];
 for(const key of ['@id','mainEntityOfPage','author','publisher','datePublished','dateModified','image'])assert.equal(articleNode[key],undefined,key);
 assert.doesNotMatch(html,/property="og:image"|rel="canonical"|SECTION_CLICKED_IN_PREVIEW/);
 assert.doesNotMatch(node.textContent!,/"offers"|"BreadcrumbList"|aggregateRating/);
 assert.ok(document.querySelector('img[src="data:image/png;base64,abc"]'));
 assert.equal(extractArticleMetrics(article).imagesWithAlt,0);
 assert.match(buildLlmsTxt(article),/Canonical URL: Not configured/);
});

test('configured paths match canonical, structured data and llms; unsafe image and links cannot make active attributes',()=>{
 const article=fixture();
 article.title='Escaped </script><script>globalThis.evil=1</script>';
 article.canonicalBase='https://example.org';
 article.articleDirectory='guides/tech';
 article.date='2026-12-24';
 article.featuredImageUrl='javascript:alert(1)';
 article.sources=[{title:'Bad',uri:'https://user:pass@example.org'}];
 article.sections.push({id:'bad',type:'product_pick',productName:'Bad',productUrl:'javascript:alert(1)',productImageUrl:'data:text/html,<script>alert(1)</script>'});
 article.sections.push({id:'table',type:'comparison_table',comparisonRows:[{id:'r',item:'Row',bestFor:'',price:'',verdict:'',url:'javascript:alert(1)',imageUrl:'data:text/html,alert(1)'}]});
 article.sections.push({id:'i',type:'image_caption',imageUrl:'javascript:alert(1)',imageAlt:'Unsafe image'});
 const html=generateArticleHtml(article);
 const {document}=parseHTML(html);
 const canonical='https://example.org/guides/tech/keep-this-url.html';
 assert.equal(document.querySelector('link[rel="canonical"]')?.getAttribute('href'),canonical);
 assert.match(buildLlmsTxt(article),new RegExp(canonical.replaceAll('.','\\.')));
 const schema=JSON.parse(document.querySelector('script[type="application/ld+json"]')!.textContent!);
 assert.equal(schema['@graph'][0].mainEntityOfPage['@id'],canonical);
 assert.ok(!schema['@graph'][0].citation);
 assert.doesNotMatch(html,/<script>globalThis\.evil|href="javascript:|src="javascript:|src="data:text\/html|id="ff-floating-bar"/);
 assert.equal(document.querySelectorAll('img[src=""]').length,0);
});

test('explicit available public image and supplied FAQ are present; valid sourced offer only',()=>{
 const article=fixture(); article.featuredImageUrl='https://example.org/picture.png';
 article.sections.push({id:'faq',type:'faq',faqItems:[{id:'question',question:'How does it work?',answer:'The supplied answer.'}]});
 article.sections.push({id:'p',type:'product_pick',productName:'Test device',productPrice:'$19',productUrl:'https://example.org/device',productSourceType:'merchant-link',productSourceUrl:'https://example.org/device',productSourceDate:'2026-12-24'});
 const schema=buildAndValidateArticleSchema(article);
 assert.ok(schema.detectedTypes.includes('FAQPage'));
 assert.match(schema.jsonLdScript,/"price": "19"/);
 assert.match(generateArticleHtml(article),/name="twitter:image" content="https:\/\/example.org\/picture.png"/);
});
