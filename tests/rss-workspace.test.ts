import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonicalRssArticle,mergeWorkspaceLeads,normalizeSavedFeed,loadRssWorkspace,RSS_WORKSPACE_KEY} from '../src/utils/rssWorkspace';
import type {RssLead} from '../src/server/rssFeed';
const a=normalizeSavedFeed('Source A','https://publisher-a.com/feed.xml')!,b=normalizeSavedFeed('Source B','https://publisher-b.com/feed.xml')!;
function lead(feedUrl:string,url:string,id:string):RssLead{return {id,topic:'Investigate product news',title:'Product news',url,feedUrl,feedTitle:'Publisher',publishedAt:'2026-12-24T06:00:00Z',rights:'unknown',verification:'unverified',status:'research-lead'};}
test('saved RSS lists reject private/token URLs, dedup canonical cross-feed articles and preserve unverified provenance',()=>{
 assert.equal(normalizeSavedFeed('Bad','http://publisher-a.com/feed'),null);assert.equal(normalizeSavedFeed('Private','https://publisher-a.com/feed?token=secret'),null);
 assert.equal(canonicalRssArticle('https://publisher-a.com/story?id=42&utm_source=x#top'),'https://publisher-a.com/story?id=42');
 const x=lead(a.url,'https://news.com/story?utm_source=a','id1'),y=lead(b.url,'https://news.com/story?utm_medium=b','id2'),z=lead(b.url,'https://news.com/story?id=2','id3');
 const result=mergeWorkspaceLeads([x],[y,z],[a,b]);assert.equal(result.length,2);assert.ok(result.every(l=>l.rights==='unknown'&&l.verification==='unverified'));
 assert.deepEqual(mergeWorkspaceLeads(result,[],[]),[]);
 const restored=loadRssWorkspace({getItem:key=>key===RSS_WORKSPACE_KEY?JSON.stringify({feeds:[a,b],leads:[x,y,z]}):null});assert.equal(restored.feeds.length,2);assert.equal(restored.leads.length,2);
});
