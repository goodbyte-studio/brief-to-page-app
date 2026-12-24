import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  type StorageLike,
  computeArticleWordCount,
  deleteSavedDraft,
  duplicateSavedDraft,
  loadActiveDraft,
  loadSavedDrafts,
  searchSavedDrafts,
  setActiveDraftId,
  upsertSavedDraft,
  createDraftBackup,
  restoreDraftBackup,
  parseDraftBackup,
  SAVED_DRAFTS_STORAGE_KEY,
  ACTIVE_DRAFT_ID_STORAGE_KEY,
} from '../src/utils/draftsStorage';
import { STARTER_TEMPLATES } from '../src/constants/templates';
import { ArticleData } from '../src/types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

function makeSampleArticle(id: string, title: string): ArticleData {
  return {
    ...STARTER_TEMPLATES[0],
    id,
    title,
    slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    primaryKeyword: title.toLowerCase(),
    sections: [
      {
        id: `${id}_s1`,
        type: 'heading_text',
        heading: 'Introduction',
        body: 'Clear editorial prose written for careful readers.',
      },
    ],
  };
}

describe('Lossless Draft Backup & Recovery', () => {
  it('retains more than forty drafts instead of silently evicting older ones', () => {
    const store = createMemoryStorage();
    const original = loadSavedDrafts(store)[0].id;
    for (let i = 0; i < 42; i++) upsertSavedDraft(makeSampleArticle('article-' + i, 'Article ' + i), store);
    const drafts = loadSavedDrafts(store);
    assert.equal(drafts.length, 43);
    assert.ok(drafts.some(draft => draft.id === original));
    assert.ok(drafts.some(draft => draft.id === 'article-0'));
  });

  it('backs up the current editable article and merges without overwriting a conflicting local version', () => {
    const source = createMemoryStorage();
    const target = createMemoryStorage();
    upsertSavedDraft(makeSampleArticle('collision', 'Stored source'), source);
    const active = makeSampleArticle('collision', 'Latest unsaved source');
    const json = createDraftBackup(loadSavedDrafts(source), active);
    const backup = parseDraftBackup(json);
    assert.equal(backup[0].article.title, 'Latest unsaved source');
    const ownDraft = makeSampleArticle('collision', 'My existing local edit');
    upsertSavedDraft(ownDraft, target);
    const originalActive = target.getItem(ACTIVE_DRAFT_ID_STORAGE_KEY);
    const result = restoreDraftBackup(json, target);
    assert.ok(result.saved);
    assert.equal(result.imported, 1);
    assert.equal(result.conflicts, 1);
    assert.equal(result.skipped, 1);
    assert.equal(target.getItem(ACTIVE_DRAFT_ID_STORAGE_KEY), originalActive);
    assert.equal(loadActiveDraft(target).title, ownDraft.title);
    const restored = loadSavedDrafts(target).find(d => d.article.title.endsWith('(Restored)'));
    assert.ok(restored);
    assert.notEqual(restored.id, active.id);
    assert.notEqual(restored.article.slug, ownDraft.slug);
  });

  it('rejects malformed backups before changing storage', () => {
    const store = createMemoryStorage();
    loadSavedDrafts(store);
    const original = store.getItem(SAVED_DRAFTS_STORAGE_KEY);
    assert.throws(() => restoreDraftBackup('{"format":"something-else","drafts":[]}', store));
    assert.throws(() => restoreDraftBackup('{"format":"found-forward-drafts-v1","drafts":[{}]}', store));
    assert.equal(store.getItem(SAVED_DRAFTS_STORAGE_KEY), original);
  });

  it('rejects nested malformed article fields and active URL schemes', () => {
    const store = createMemoryStorage();
    loadSavedDrafts(store);
    const original = store.getItem(SAVED_DRAFTS_STORAGE_KEY);
    const doc = JSON.parse(createDraftBackup([], makeSampleArticle('bad','Bad article')));
    doc.drafts[0].article.sections[0].body = { invalid: true };
    assert.throws(() => restoreDraftBackup(JSON.stringify(doc), store));
    doc.drafts[0].article.sections[0].body = 'Valid prose';
    doc.drafts[0].article.sections[0].imageUrl = 'java\nscript:alert(1)';
    assert.throws(() => restoreDraftBackup(JSON.stringify(doc), store));
    assert.equal(store.getItem(SAVED_DRAFTS_STORAGE_KEY), original);
  });

  it('leaves existing data untouched when storage is unreadable', () => {
    const store = createMemoryStorage();
    store.setItem(SAVED_DRAFTS_STORAGE_KEY, 'damaged old JSON');
    const original = store.getItem(SAVED_DRAFTS_STORAGE_KEY);
    let saved = true;
    upsertSavedDraft(makeSampleArticle('new-doc','New draft'), store, ok => { saved = ok; });
    assert.equal(saved, false);
    assert.equal(store.getItem(SAVED_DRAFTS_STORAGE_KEY), original);
  });

  it('reports copy/delete/restore failures without altering saved articles or selection', () => {
    const backing = createMemoryStorage();
    upsertSavedDraft(makeSampleArticle('a','Draft A'), backing);
    const original = backing.getItem(SAVED_DRAFTS_STORAGE_KEY);
    const originalActive = backing.getItem(ACTIVE_DRAFT_ID_STORAGE_KEY);
    const store: StorageLike = {
      ...backing,
      setItem: () => { throw new Error('Quota exceeded'); }
    };
    const duplicate = duplicateSavedDraft('a', store);
    assert.equal(duplicate.saved, false);
    assert.equal(duplicate.duplicated, undefined);
    const deletion = deleteSavedDraft('a', store);
    assert.equal(deletion.saved, false);
    assert.equal(deletion.nextActive.id,'a');
    const incoming = createDraftBackup([], makeSampleArticle('b','Incoming'));
    const restore = restoreDraftBackup(incoming, store);
    assert.equal(restore.saved, false);
    assert.equal(restore.imported, 0);
    assert.equal(backing.getItem(SAVED_DRAFTS_STORAGE_KEY), original);
    assert.equal(backing.getItem(ACTIVE_DRAFT_ID_STORAGE_KEY), originalActive);
  });
});

describe('Saved Drafts Persistence & Library Suite', () => {
  it('seeds a neutral empty draft on fresh storage and recovers active draft on reload', () => {
    const store = createMemoryStorage();
    const initial = loadSavedDrafts(store);
    assert.equal(initial.length, 1);

    const active = loadActiveDraft(store);
    assert.equal(active.id, initial[0].id);
    assert.equal(active.title,'Untitled draft');assert.equal(active.sections.length,0);assert.equal(active.featuredImageUrl,undefined);

    const custom = makeSampleArticle('art_custom_1', 'Best Noise Canceling Headphones India');
    upsertSavedDraft(custom, store);

    const reloaded = loadActiveDraft(store);
    assert.equal(reloaded.id, 'art_custom_1');
    assert.equal(reloaded.title, 'Best Noise Canceling Headphones India');
  });

  it('duplicates a draft cleanly with unique ID and slug', () => {
    const store = createMemoryStorage();
    const custom = makeSampleArticle('art_dup_src', 'Deep Work Schedule');
    upsertSavedDraft(custom, store);

    const { drafts, duplicated } = duplicateSavedDraft('art_dup_src', store);
    assert.ok(duplicated);
    assert.notEqual(duplicated.id, 'art_dup_src');
    assert.ok(duplicated.title.includes('(Copy)'));
    assert.ok(duplicated.slug.endsWith('-copy'));
    assert.equal(drafts.length, 3);
  });

  it('deletes drafts and safely falls back to a starter draft if last one is removed', () => {
    const store = createMemoryStorage();
    const seeded = loadSavedDrafts(store);
    const second = makeSampleArticle('art_two', 'Second Post');
    upsertSavedDraft(second, store);
    setActiveDraftId('art_two', store);

    const afterFirstDelete = deleteSavedDraft('art_two', store);
    assert.equal(afterFirstDelete.drafts.length, 1);
    assert.equal(afterFirstDelete.nextActive.id, seeded[0].id);

    const afterLastDelete = deleteSavedDraft(seeded[0].id, store);
    assert.equal(afterLastDelete.drafts.length, 1);
    assert.ok(afterLastDelete.nextActive.title.length > 0);
  });

  it('filters drafts via search query and counts words across blocks', () => {
    const store = createMemoryStorage();
    const a1 = makeSampleArticle('a1', 'Sony WH-1000XM5 Review');
    const a2 = makeSampleArticle('a2', 'Cast Iron Skillet Guide');
    upsertSavedDraft(a1, store);
    upsertSavedDraft(a2, store);
    const drafts = loadSavedDrafts(store);

    const matches = searchSavedDrafts(drafts, 'sony');
    assert.equal(matches.length, 1);
    assert.equal(matches[0].id, 'a1');
    assert.ok(computeArticleWordCount(a1) >= 8);
  });
});
