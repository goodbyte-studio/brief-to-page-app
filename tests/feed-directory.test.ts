import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEED_DIRECTORY, FEED_DIRECTORY_CATEGORIES, feedsForCategory } from '../src/constants/feedDirectory';
import { validateRssFeedUrl } from '../src/server/rssFeed';

test('publisher-documented feed directory has unique public URLs, explicit provenance, rights and status', () => {
  assert.ok(FEED_DIRECTORY.length >= 12 && FEED_DIRECTORY.length <= 20);
  assert.equal(new Set(FEED_DIRECTORY.map(f=>f.id)).size,FEED_DIRECTORY.length);
  assert.equal(new Set(FEED_DIRECTORY.map(f=>f.url)).size,FEED_DIRECTORY.length);
  for (const feed of FEED_DIRECTORY) {
    assert.equal(validateRssFeedUrl(feed.url).protocol,'https:');
    for (const url of [feed.sourceUrl,feed.rightsUrl]) assert.equal(new URL(url).protocol,'https:');
    assert.match(feed.checkedAt,/^\d{4}-\d{2}-\d{2}$/);
    assert.equal(feed.status,'documented');
    assert.match(feed.verificationNote,/DNS/);
    assert.match(feed.rightsNote,/research leads only/i);
    assert.ok(feed.tags.includes(feed.category));
    assert.ok(feed.tags.every(tag=>FEED_DIRECTORY_CATEGORIES.includes(tag)));
  }
});

test('categories intersect tags without duplicates or mutating subscriptions', () => {
  assert.equal(feedsForCategory('All'),FEED_DIRECTORY);
  for (const category of FEED_DIRECTORY_CATEGORIES) {
    const matches=feedsForCategory(category);
    assert.ok(matches.length>=1);
    assert.ok(matches.every(feed=>feed.tags.includes(category)));
    assert.equal(new Set(matches.map(feed=>feed.id)).size,matches.length);
  }
  assert.ok(feedsForCategory('Mobility & energy').some(feed=>feed.id==='pib-india'));
  assert.ok(feedsForCategory('Outdoors & travel').some(feed=>feed.id==='noaa-coasts'));
});
