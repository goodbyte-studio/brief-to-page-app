import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  loadLocalAiConfig,
  hasSavedLocalAiConfig,
  saveLocalAiConfig,
  toServerAiPayload,
} from '../src/utils/localAiConfig';

test('AI keys are used for requests but excluded from both settings stores', (t) => {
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
  assert.deepEqual(JSON.parse(posted).config, JSON.parse(stored));
  assert.equal(loadLocalAiConfig().apiKey, 'local');

  stored = JSON.stringify(active);
  assert.equal(loadLocalAiConfig().apiKey, 'local', 'ignore legacy keys on reload');
});
