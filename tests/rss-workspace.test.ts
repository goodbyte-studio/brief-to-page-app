import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canonicalRssArticle,feedsInCategory,leadsInCategory,mergeWorkspaceLeads,normalizeSavedFeed,loadRssWorkspace,RSS_WORKSPACE_KEY} from '../src/utils/rssWorkspace';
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

test('saved category tags and duplicate origin provenance survive refresh and category filtering',()=>{
 const mob=normalizeSavedFeed('Mobility','https://mobility.example.org/rss',['Mobility','India'])!,tech=normalizeSavedFeed('Tech','https://tech.example.org/rss',['Technology'])!;
 const x=lead(mob.url,'https://news.example.org/story?utm_source=mob','mx'),y=lead(tech.url,'https://news.example.org/story?utm_source=tech','tx');
 const merged=mergeWorkspaceLeads([x],[y],[mob,tech]);assert.equal(merged.length,1);assert.equal(merged[0].feedOrigins?.length,2);
 assert.equal(feedsInCategory([mob,tech],'India').length,1);assert.equal(leadsInCategory(merged,[mob,tech],'India').length,1);assert.equal(leadsInCategory(merged,[mob,tech],'Technology').length,1);
 const remaining=mergeWorkspaceLeads(merged,[],[mob]);assert.equal(remaining[0].feedUrl,mob.url);assert.equal(remaining[0].feedOrigins?.length,1);
 const restored=loadRssWorkspace({getItem:()=>JSON.stringify({feeds:[mob,tech],leads:merged})});assert.deepEqual(restored.feeds[0].categories,['Mobility','India']);assert.equal(restored.leads[0].feedOrigins?.length,2);
});
