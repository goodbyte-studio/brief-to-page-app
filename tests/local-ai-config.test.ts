import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadLocalAiConfig,
  hasSavedLocalAiConfig,
  saveLocalAiConfig,
  toServerAiPayload, normalizeServerBaseUrl, sameRememberedGateway, waitForAiSettingsWrites,
} from '../src/utils/localAiConfig';

test('AI keys are used for requests but excluded from both settings stores', async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let stored = '';
  let posted = '';
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      setItem: (_key: string, value: string) => { stored = value; },
      getItem: () => stored,
    },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    posted = String(options.body);
    return new Response('{}');
  });

  assert.equal(hasSavedLocalAiConfig(), false, 'fresh browser must load configured server settings');
  const active = saveLocalAiConfig({ model: 'test-model', apiKey: 'session-only' });
  assert.equal(toServerAiPayload(active).apiKey, 'session-only');
  assert.equal(JSON.parse(stored).model, 'test-model');
  assert.equal(hasSavedLocalAiConfig(), true, 'explicit browser settings should survive a server sync failure');
  assert.equal(JSON.parse(stored).apiKey, undefined);
  await waitForAiSettingsWrites();
  assert.deepEqual(JSON.parse(posted).config, JSON.parse(stored));
  assert.equal(loadLocalAiConfig().apiKey, 'local');

  stored = JSON.stringify(active);
  assert.equal(loadLocalAiConfig().apiKey, 'local', 'ignore legacy keys on reload');
});

test('remembered gateway matches the server canonical /v1 endpoint, never a different model/port',()=>{
 const status={hasSaved:true,endpoint:'http://127.0.0.1:8000/v1',model:'auto'};
 assert.equal(sameRememberedGateway({baseUrl:'http://127.0.0.1:8000',model:'auto'},status),true);
 assert.equal(sameRememberedGateway({baseUrl:'http://127.0.0.1:8000/v1',model:'auto'},status),true);
 assert.equal(sameRememberedGateway({baseUrl:'http://127.0.0.1:8001',model:'auto'},status),false);
 assert.equal(sameRememberedGateway({baseUrl:'http://127.0.0.1:8000',model:'different'},status),false);
});
test('endpoint normalization rejects persisted URL secrets and malformed input',()=>{
 for(const url of ['https://name:pass@example.org/v1','https://example.org/v1?token=fixture','https://example.org/v1#secret','ftp://example.org','bad host','https://'])assert.equal(normalizeServerBaseUrl(url),'');
 assert.equal(normalizeServerBaseUrl('localhost:8000/v1'),'http://localhost:8000');
 assert.equal(normalizeServerBaseUrl('https://example.org/api/v1/'),'https://example.org/api/v1');
});
test('explicit Save barrier waits for earlier nonsecret writes in order',async(t)=>{
 const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>null,setItem:()=>{}}});
 t.after(()=>{if(prior)Object.defineProperty(globalThis,'localStorage',prior);else Reflect.deleteProperty(globalThis,'localStorage');});
 const seen:string[]=[];let release!:()=>void;
 t.mock.method(globalThis,'fetch',async(_url:string,init:RequestInit)=>{
  const model=JSON.parse(String(init.body)).config.model;seen.push(model);
  if(model==='older')await new Promise<void>(resolve=>{release=resolve});
  return new Response('{}');
 });
 saveLocalAiConfig({model:'older'});saveLocalAiConfig({model:'newer'});
 assert.deepEqual(seen,['older']);
 release();await waitForAiSettingsWrites();assert.deepEqual(seen,['older','newer']);
});
