import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BLOG_FRAMEWORKS, STARTER_TEMPLATES } from '../src/constants/templates';
import { SEARCH_INTENTS } from '../src/types';

test('each blueprint opens a matching template with an editable search intent', () => {
  for (const framework of BLOG_FRAMEWORKS) {
    const template = STARTER_TEMPLATES.find((article) => article.id === framework.id);
    assert.ok(template, framework.id);
    assert.equal(template.frameworkType, framework.frameworkType, framework.id);
    assert.equal(template.searchIntent, framework.intent, framework.id);
    assert.ok(SEARCH_INTENTS.includes(framework.intent), framework.id);
  }
});
