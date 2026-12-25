import {mkdtemp,mkdir,writeFile,readFile,copyFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import assert from 'node:assert/strict';
import {composeSuppliedArticle,EMPTY_PUBLISHING_INPUT} from '../src/utils/publishingInput';
import {applySiteProfile,articlePermalink} from '../src/utils/siteProfile';
import {BUILTIN_THEMES} from '../src/utils/themeEngine';
import {generateArticleHtml} from '../src/utils/generators';
const tmp=await mkdtemp(join(tmpdir(),'ff-bridge-'));const site=join(tmp,'site'),privateDir=join(tmp,'private');
await mkdir(join(site,'blog'),{recursive:true});await mkdir(privateDir);
const entries=[{slug:'existing',title:'Old article',description:'Preserved',category:'Journal',date:'2025-01-01',readTime:'1 min'}];
const old=JSON.stringify(entries);
await writeFile(join(site,'blog/posts.json'),old);await writeFile(join(site,'blog/posts.txt'),old);
await writeFile(join(site,'sitemap.xml'),'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://foundnforward.42web.io/blog/existing.html</loc></url></urlset>');
await writeFile(join(site,'blog/existing.html'),'unchanged');
await copyFile('integrations/found-forward/publish-api.php',join(site,'publish-api.php'));
const net=createServer();await new Promise<void>(r=>net.listen(0,'127.0.0.1',r));const port=(net.address() as any).port;await new Promise<void>(r=>net.close(()=>r()));
const token='fixture-only-publisher-token-not-production';
const child=spawn('php',['-S','127.0.0.1:'+port,'-t',site],{env:{...process.env,FOUND_FORWARD_PUBLISH_TOKEN:token,FOUND_FORWARD_PUBLISH_PRIVATE_DIR:privateDir},stdio:'inherit'});
const endpoint='http://127.0.0.1:'+port+'/publish-api.php';
try{
 let ready=false;
 for(let i=0;i<50;i++){try{await fetch(endpoint);ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}
 assert.ok(ready,'PHP staging server started');
 const theme=BUILTIN_THEMES.find(t=>t.id==='found-forward-live')!;
 const article=applySiteProfile(composeSuppliedArticle({...EMPTY_PUBLISHING_INPUT,title:'Synthetic bridge article',article:'This is an original local test.\n\n## A small table\n\n| Item | Value |\n|---|---|\n| One | Two |',description:'Original test description.',author:'Test author',references:'Reference | https://example.org/info'},'fixture','2026-12-25T00:00:00Z'),theme);
 const html=generateArticleHtml({...article,standaloneCss:true,floatingAffiliateBar:false},theme);
 const p={schema:'brief-found-forward-v1',operation:'check',slug:article.slug,canonical:articlePermalink(article),html,title:article.title,description:article.description,author:article.author,date:article.date,category:article.category,tags:['test'],readTime:article.readTime};
 const request=(body:any,secret=token)=>fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+secret},body:JSON.stringify(body)});
 let r=await request(p,'bad');assert.equal(r.status,401);
 r=await request({...p,html:html.replace('</body>','<script>alert(1)</script></body>')});assert.equal(r.status,400);
 r=await request(p);assert.equal(r.status,200,await r.text()); // body consumed only in assertion message; fetch subsequent check is unnecessary
 assert.equal(await readFile(join(site,'blog/posts.json'),'utf8'),old);
 r=await request({...p,operation:'publish'});const result=await r.json();assert.equal(r.status,200,JSON.stringify(result));assert.equal(result.status,'published');
 assert.equal(await readFile(join(site,'blog',article.slug+'.html'),'utf8'),html);
 const index=await readFile(join(site,'blog/posts.json'),'utf8');assert.equal(index,await readFile(join(site,'blog/posts.txt'),'utf8'));
 const merged=JSON.parse(index);assert.equal(merged[0].canonical,p.canonical);assert.deepEqual(merged[1],entries[0]);
 assert.match(await readFile(join(site,'sitemap.xml'),'utf8'),new RegExp(article.slug));
 assert.equal(await readFile(join(site,'blog/existing.html'),'utf8'),'unchanged');
 r=await request({...p,operation:'publish'});assert.equal(r.status,409);assert.equal(await readFile(join(site,'blog/posts.json'),'utf8'),index);
 console.log('Actual local PHP check, refusal, publish, slug conflict, article/index/sitemap and old content preservation verified.');
}finally{child.kill();await new Promise(r=>setTimeout(r,150));await rm(tmp,{recursive:true,force:true});}
