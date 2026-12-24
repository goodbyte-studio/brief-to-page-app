import { once } from 'node:events';
import fs from 'node:fs/promises';
import { app } from '../server';
import { BUILTIN_WRITING_SKILLS } from '../src/utils/writingSkills';
import { generateArticleHtml } from '../src/utils/generators';
import { reviewDraft } from '../src/utils/articleQuality';

const requested = process.argv.slice(2);
const cases = JSON.parse(await fs.readFile('scripts/article-topics.json', 'utf8'));
const run = process.env.EVAL_RUN;
if (run && !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,60}$/.test(run)) throw Error('Invalid EVAL_RUN name');
const root = run ? '.studio-runs/batches/' + run : '.studio-runs';
if (requested.some(id => !cases.some((c:any) => c.id === id))) throw Error('Unknown ID. See scripts/article-topics.json');
console.log('Evaluation directory',root);
await fs.mkdir(root, {recursive:true});
const server = app.listen(0,'127.0.0.1');
await once(server, 'listening');
const address = server.address();
if (!address || typeof address === 'string') throw Error('No test address');
const base = 'http://127.0.0.1:' + address.port + '/api/auto-blog/';
async function call(action: string, data: unknown) {
  const response = await fetch(base + action, {method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify(data), signal:AbortSignal.timeout(360000)});
  const json = await response.json();
  if (!response.ok) throw Error(response.status + ' ' + json.error);
  return json;
}
async function read(path: string) {
  try {return JSON.parse(await fs.readFile(path,'utf8'));}
  catch(e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
}
async function save(path: string, value: unknown) {
  await fs.writeFile(path+'.tmp', JSON.stringify(value,null,2));
  await fs.rename(path+'.tmp',path);
}
try {
  const batch = cases.filter((c:any)=>!requested.length || requested.includes(c.id));
  if (!batch.length) throw Error('Use an ID from scripts/article-topics.json');
  for (const c of batch) {
    const dir = root + '/' + c.id;
    await fs.mkdir(dir,{recursive:true});
    const start=Date.now();
    try {
      const common = {topic:c.topic, writingSkill:BUILTIN_WRITING_SKILLS[0],
        aiConfig:{temperature:0.35,maxTokens:6144,model:process.env.EVAL_MODEL || undefined}};
      const inputs = { ...c, skill:common.writingSkill.id };
      const previous = await read(dir+'/inputs.json');
      if (previous && JSON.stringify(previous)!==JSON.stringify(inputs))
        throw Error('Topic settings changed. Select a new EVAL_RUN to avoid mixing drafts.');
      let r = await read(dir+'/research.json');
      if (!r) {
        r = await call('research',{...common,referenceUrls:c.referenceUrls,customNotes:c.customNotes,
          enableWebSurf:true, enableStoreSearch:false, contentStyle:c.format,productCount:3});
        await save(dir+'/research.json',r);
      }
      if(r.research.topic!==c.topic || !r.sources.length) throw Error('Missing or mismatched research');
      console.log(c.id,r.engine.model,r.sources.map((s:any)=>s.title.slice(0,48)));
      if (!previous) await save(dir+'/inputs.json',inputs);
      let w = await read(dir+'/draft.json');
      if (!w) {
        w = await call('write',{...common,research:r.research,targetWordCount:c.targetWordCount});
        await save(dir+'/draft.json',w);
      }
      const review=reviewDraft(w.article);
      console.log(c.id, w.engine.model,review.wordCount,review.issues,review.notes, Math.round((Date.now()-start)/1000)+'s');
      await fs.writeFile(dir+'/draft.html',generateArticleHtml(w.article));
      if (review.issues.some(message => !message.includes('short for'))) process.exitCode=1;
    } catch (error) {
      console.warn(c.id, (error as Error).message);
      process.exitCode=1;
      if ((error as Error).message.startsWith('429')) break;
    }
  }
} finally {server.close();}
