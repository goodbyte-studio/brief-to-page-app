import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

test('theme API persists reviewed native layout and profile metadata in an isolated disk store',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'brief-theme-profile-'));
 const serverUrl=pathToFileURL(path.resolve('server.ts')).href;
 const source=`
 import assert from 'node:assert/strict';
 import {once} from 'node:events';
 import {readFile} from 'node:fs/promises';
 const {app}=await import(${JSON.stringify(serverUrl)});
 const server=app.listen(0,'127.0.0.1');
 await once(server,'listening');
 const endpoint='http://127.0.0.1:'+server.address().port+'/api/themes';
 try {
  const profile={id:'fixture-theme',name:'Fixture profile',layoutVariant:'found-forward-v5',siteName:'Fixture journal',siteBaseUrl:'https://journal.example/site/',siteArticleDirectory:'stories',siteAdSlotsDefault:false,siteAuthor:'Writer',htmlTemplate:'',customCss:''};
  const save=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({theme:profile})});
  assert.equal(save.status,200);
  const data=await save.json();
  assert.equal(data.theme.layoutVariant,'found-forward-v5');
  assert.equal(data.theme.siteBaseUrl,'https://journal.example/site');
  assert.equal(data.theme.siteArticleDirectory,'stories');
  assert.equal(data.theme.siteAdSlotsDefault,false);
  assert.equal(data.theme.siteAuthor,'Writer');
  const disk=JSON.parse(await readFile('data/themes.json','utf8'));
  assert.equal(disk[0].layoutVariant,'found-forward-v5');
  const loaded=await (await fetch(endpoint)).json();
  assert.deepEqual(loaded.themes,disk);
  const unsafe=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({theme:{...profile,id:'unsafe',layoutVariant:'arbitrary',siteBaseUrl:'javascript:alert(1)',siteArticleDirectory:'../../secret',htmlTemplate:'<script>evil()</script><main>{{TITLE}}{{CONTENT}}</main>'}})});
  assert.equal(unsafe.status,200);
  const clean=(await unsafe.json()).theme;
  assert.equal(clean.layoutVariant,undefined);
  assert.equal(clean.siteBaseUrl,undefined);
  assert.equal(clean.siteArticleDirectory,'blog');
  assert.doesNotMatch(clean.htmlTemplate,/<script/);
 } finally {server.close();server.closeAllConnections();}
 `;
 try{
  const result=await promisify(execFile)(process.execPath,['--import',import.meta.resolve('tsx'),'--input-type=module','--eval',source],{cwd:dir,timeout:30000,env:{PATH:process.env.PATH,HOME:dir,USERPROFILE:dir,NODE_ENV:'test',SYSTEMROOT:process.env.SYSTEMROOT}});
  assert.ok(result);
 }finally{await rm(dir,{recursive:true,force:true})}
});
