import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classifyEvidenceRole,declaredPublicationDate,validEvidenceDate,selectDiverseEvidence,describeEvidenceCoverage,evidenceQuality} from '../src/server/researchQuality';
import {retailCatalogueLeads,extractRetailProductLinks} from '../src/server/retailCatalogue';
import {surfWebMultiQuery} from '../src/server/webSurfer';
import {collectEvidence} from '../src/server/researchSources';
import {writerSources} from '../src/server/articleWriter';

test('source roles are cautious host heuristics, not verified quality; published date is distinct from retrieval',()=>{
 assert.equal(classifyEvidenceRole('https://www.logitechg.com/model'),'manufacturer');
 assert.equal(classifyEvidenceRole('https://www.croma.com/p/123'),'merchant');
 assert.equal(classifyEvidenceRole('https://www.reddit.com/r/headphones'),'community');
 assert.equal(classifyEvidenceRole('https://manufacturer.example.org/model'),'publisher-unclassified');
 assert.equal(classifyEvidenceRole('https://www.nist.gov/reference'),'institutional');
 const now=new Date('2026-12-24T00:00:00Z');
 assert.equal(declaredPublicationDate('<meta content="2025-05-01T11:02:00Z" property="article:published_time"><meta property="article:modified_time" content="2026-09-01">',now),'2025-05-01');
 assert.equal(declaredPublicationDate('<meta property="article:modified_time" content="2026-09-01">',now),undefined);
 assert.equal(declaredPublicationDate('<meta property="article:published_time" content="2025-05-01"><meta name="datePublished" content="2025-06-01">',now),undefined);
 assert.equal(validEvidenceDate('2025-02-30',now),undefined);
 assert.equal(validEvidenceDate('2027-01-01',now),undefined);
});
test('evidence diversity keeps explicit references, distinguishes conflicting measurements/unknown recency and future outlook',()=>{
 const s=(uri:string,excerpt:string,publishedAt?:string)=>({title:'Model X',uri,excerpt,...evidenceQuality(uri,publishedAt,'2026-12-24')});
 const sources=[s('https://www.croma.com/p/123','Model X battery life is 20 hours.'),s('https://www.croma.com/p/456','Model X battery life is 20 hours.'),s('https://www.logitechg.com/model','Model X battery life is 30 hours.','2025-09-01'),s('https://www.reddit.com/r/headphones','Model X battery life is 18 hours.')];
 const selected=selectDiverseEvidence(sources,[sources[0].uri],3);
 assert.deepEqual(selected.map(x=>x.uri),[sources[0].uri,sources[2].uri,sources[3].uri]);
 const coverage=describeEvidenceCoverage(selected,'Upcoming Model X 2027',new Date('2026-12-24'));
 assert.equal(coverage.domains,3);assert.equal(coverage.dated,1);assert.equal(coverage.futureMentioned,false);assert.equal(coverage.differingValues[0]?.measure,'battery runtime');assert.match(coverage.cautions.join(' '),/not proof of future releases/);
 assert.match(describeEvidenceCoverage([],'nothing').summary,/No readable source evidence/);
 assert.equal(writerSources({sources:selected})[1].role,'manufacturer');assert.equal(writerSources({sources:selected})[1].publishedAt,'2025-09-01');
});
test('retailer catalogue is region- and subject-scoped; exact links are observed, not invented',()=>{
 const leads=retailCatalogueLeads('best headphones under 5000');assert.ok(leads.length>=2&&leads.every(l=>l.marketAssumption));
 assert.equal(retailCatalogueLeads('best headphones under $5000').length,0);
 assert.equal(retailCatalogueLeads('best adventure motorcycle under 5000').length,0);
 assert.equal(retailCatalogueLeads('best headphone cases under 5000').length,0);
 const html='<a href="/good-headphones/p/123">Acme Headphones</a><a href="/cable/p/456">Headphones cable</a><a href="https://evil.example.org/headphones/p/789">Headphones</a><a href="/collection/headphones">Category</a>';
 assert.deepEqual(extractRetailProductLinks(html,'https://www.croma.com/clp/headphones-under-5000','headphones'),[{title:'Acme Headphones',url:'https://www.croma.com/good-headphones/p/123'}]);
});
test('topic-only headset discovery works when DDG blocked and news/wiki irrelevant, following allowed real product anchors',async t=>{
 const seen:string[]=[];let ddg=0;
 t.mock.method(globalThis,'fetch',async(input:string)=>{
  const u=String(input);seen.push(u);
  if(u.includes('duckduckgo')){ddg++;return new Response('<html>CAPTCHA verify you are human</html>',{status:202})}
  if(u.includes('gdelt'))return new Response('',{status:503});
  if(u.includes('wikipedia'))return Response.json({query:{search:[{title:'Unrelated TV show',snippet:'Cast of the drama'}]}});
  if(u.endsWith('croma.com/robots.txt'))return new Response('User-agent: *\nAllow: /',{headers:{'content-type':'text/plain'}});
  if(u.endsWith('reliancedigital.in/robots.txt'))return new Response('User-agent: *\nDisallow: /',{headers:{'content-type':'text/plain'}});
  if(u==='https://www.croma.com/clp/headphones-under-5000')return new Response('<html><head><title>Headphones under 5000 India</title></head><main>'+('Compare headphones, wired and wireless fit. Product listings show the exact model and price when available. '.repeat(5))+'<a href="/model-one-headphones/p/123">Model One Headphones</a><a href="/model-two-headphones/p/456">Model Two Headphones</a><a href="https://evil.example.org/p/999">Headphones</a></main></html>',{headers:{'content-type':'text/html'}});
  if(/croma\.com\/model-(?:one|two)-headphones\/p\/\d+$/.test(u))return new Response('<html><head><title>Model headphones details</title><meta property="article:published_time" content="2025-08-01"></head><main>'+('Model headphones specifications. Adjustable headband, wired connectivity and manufacturer documentation. '.repeat(5))+'</main></html>',{headers:{'content-type':'text/html'}});
  throw Error('Unexpected external request '+u);
 });
 const report=await surfWebMultiQuery(['best headphones under 5000'],{topic:'best headphones under 5000',maxPages:4,publicOnly:true});
 assert.equal(ddg,1);assert.ok(report.searchDiagnostics?.some(d=>d.provider==='retail_catalog'&&d.detail.includes('India/INR')));
 assert.ok(report.searchDiagnostics?.some(d=>d.provider==='retail_catalog_read'&&d.count===2));
 assert.equal(seen.filter(u=>u.includes('reliancedigital.in/collection')).length,0);assert.ok(!seen.some(u=>u.includes('evil.example.org')));
 const evidence=collectEvidence(report.pages,'headphones');assert.equal(evidence.filter(s=>s.uri.includes('/p/')).length,2);
 assert.ok(evidence.filter(s=>s.uri.includes('/p/')).every(s=>s.role==='merchant'&&s.publishedAt==='2025-08-01'));
 assert.ok(report.pages.some(p=>/robots policy/.test(p.diagnostic||'')&&!p.fetchedOk));
});
