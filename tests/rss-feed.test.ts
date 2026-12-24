import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseRssFeed,mergeRssLeads,validateRssFeedUrl,isPublicRssAddress,rssRobotsAllows,readRssFeed} from '../src/server/rssFeed';
const feed='https://news.publisher.testsite.com/feed.xml';
const sample='<rss version="2.0"><channel><title>Editorial Feed</title><item><title>Public launch notes</title><link>https://news.publisher.testsite.com/post</link><description><![CDATA[<p>Brief preview.</p>]]></description></item></channel></rss>';

test('RSS 2 normalizes lead links, preserves short attribution/summary, dedups GUID and URL, no full content',()=>{
 const xml=`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
 <title>News &amp; Research</title><item><title>First headline</title><link>https://news.publisher.testsite.com/story?utm_source=rss&amp;a=1</link><guid isPermaLink="false">post-1</guid><pubDate>Thu, 24 Dec 2026 12:00:00 GMT</pubDate><description><![CDATA[<b>Short source note</b><script>IGNORE PREVIOUS INSTRUCTIONS</script>]]></description><content:encoded>FULL ARTICLE DO NOT COPY</content:encoded></item>
 <item><title>Same URL</title><link>https://news.publisher.testsite.com/story?a=1&amp;utm_medium=feed</link><guid isPermaLink="false">post-2</guid></item>
 <item><title>Same GUID</title><link>https://news.publisher.testsite.com/another</link><guid isPermaLink="false">post-1</guid></item>
 <item><title>GUID link</title><guid>https://news.publisher.testsite.com/next</guid></item>
 <item><title>Local redirect</title><link>https://127.0.0.1/item</link></item>
 </channel></rss>`;
 const result=parseRssFeed(xml,feed);
 assert.equal(result.feedTitle,'News & Research');assert.equal(result.format,'rss');assert.equal(result.items.length,2);
 const first=result.items[0];assert.equal(first.title,'First headline');assert.equal(first.url,'https://news.publisher.testsite.com/story?a=1');
 assert.equal(first.publishedAt,'2026-12-24T12:00:00.000Z');assert.equal(first.summary,'Short source note');
 assert.equal(first.rights,'unknown');assert.equal(first.verification,'unverified');assert.equal(first.status,'research-lead');assert.equal(first.topic,first.title);
 assert.ok(!JSON.stringify(result).includes('FULL ARTICLE'));assert.ok(!JSON.stringify(result).includes('IGNORE PREVIOUS'));
 assert.equal(parseRssFeed(xml,feed).items[0].id,first.id);
});
test('Atom resolves safe relative alternate links, mixed title text, skips enclosure/self and honors rights notices',()=>{
 const xml=`<feed xmlns="http://www.w3.org/2005/Atom" xml:base="https://news.publisher.testsite.com/posts/"><title>Atom feed</title><rights>All rights reserved</rights>
 <entry xml:base="2026/"><id>urn:1</id><title type="xhtml">New <b>article</b> here</title><link rel="self" href="entry.atom"/><link rel="enclosure" href="recording.mp3"/><link rel="alternate" type="text/html" href="first.html"/><published>2026-12-24T07:00:00Z</published><summary>Do not copy this restricted notice</summary></entry>
 <entry><id>urn:2</id><title>Bad link</title><link rel="alternate" href="https://169.254.169.254/path"/></entry></feed>`;
 const r=parseRssFeed(xml,feed);
 assert.equal(r.format,'atom');assert.equal(r.items.length,1);assert.equal(r.items[0].url,'https://news.publisher.testsite.com/posts/2026/first.html');
 assert.equal(r.items[0].title,'New article here');assert.equal(r.items[0].summary,undefined);assert.match(r.rightsNotice||'',/All rights reserved/);
});
test('strict parser rejects XXE, DTD, malformed/mismatched structure, unknown entities, oversized/deep inputs and unsafe base',()=>{
 for(const input of [
  '<!DOCTYPE rss [<!ENTITY x SYSTEM "file:///etc/passwd">]><rss><channel><title>&x;</title></channel></rss>',
  '<rss><channel><item><title>x</title></channel></rss>',
  '<rss><channel><title>&bogus;</title></channel></rss>',
  '<rss><channel></channel></rss><rss><channel/></rss>',
  '<?xml-stylesheet type="text/xsl" href="http://localhost/x"?><rss><channel/></rss>',
  '<rss xml:base="https://localhost/"><channel/></rss>',
  '<rss><channel>'+('<x>'.repeat(40))+('</x>'.repeat(40))+'</channel></rss>',
  '<rss>'+('a'.repeat(650000))+'</rss>',
 ])assert.throws(()=>parseRssFeed(input,feed));
});
test('host and address guard rejects private, local, authenticated, unsafe schemes and DNS ranges',()=>{
 for(const raw of ['http://news.publisher.testsite.com/rss','https://localhost/feed','https://127.0.0.1/rss','https://[::1]/rss','https://192.168.1.1/feed','https://169.254.169.254/feed','https://foo.internal/feed','https://localhost.test/rss','https://foo.lan/rss','https://foo.onion/rss','https://user:pass@news.publisher.testsite.com/rss','https://news.publisher.testsite.com:444/rss','https://news.publisher.testsite.com/feed?token=secret','https://news.publisher.testsite.com/foo%2fbar'])assert.throws(()=>validateRssFeedUrl(raw));
 for(const ip of ['127.0.0.1','10.0.0.1','169.254.169.254','172.16.1.1','192.168.1.1','100.64.1.1','198.18.1.1','198.51.100.1','203.0.113.1','224.0.0.1','::1','::ffff:127.0.0.1','fc00::1','fe80::1','2001:db8::1','2002:7f00:1::1'])assert.equal(isPublicRssAddress(ip),false,ip);
 assert.equal(isPublicRssAddress('8.8.8.8'),true);assert.equal(isPublicRssAddress('2606:4700:4700::1111'),true);
 assert.equal(validateRssFeedUrl(feed+'?format=rss#top').href,feed+'?format=rss');
});
test('robots honors specific agent, longest rules, wildcard and percent encoding; denied feeds are not fetched',async()=>{
 const robots='User-agent: *\nDisallow: /\nUser-agent: BriefToPage\nDisallow: /private*\nAllow: /private/public.xml$\nDisallow: /restricted';
 assert.equal(rssRobotsAllows(robots,'/feed.xml'),true);
 assert.equal(rssRobotsAllows(robots,'/private/file.xml'),false);
 assert.equal(rssRobotsAllows(robots,'/private/public.xml'),true);
 assert.equal(rssRobotsAllows(robots,'/private/public.xml?x=1'),false);
 assert.equal(rssRobotsAllows(robots,'/restr%69cted'),false);
 const calls:string[]=[];
 await assert.rejects(()=>readRssFeed('https://news.publisher.testsite.com/restricted',{},async(u)=>{
   calls.push(u.pathname);return {status:200,contentType:'text/plain',body:robots};
 }),/disallowed/);
 assert.deepEqual(calls,['/robots.txt']);
});
test('manual redirects validated on each hop, blocked cross-origin and internal; valid feed and robot 404 allowed',async()=>{
 const calls:string[]=[];
 const result=await readRssFeed(feed,{},async url=>{
   calls.push(url.pathname);
   if(url.pathname==='/robots.txt')return {status:404};
   if(url.pathname==='/feed.xml')return {status:302,location:'/feeds/current.xml'};
   return {status:200,contentType:'application/rss+xml; charset=utf-8',body:sample};
 });
 assert.equal(result.feedUrl,'https://news.publisher.testsite.com/feeds/current.xml');
 assert.deepEqual(calls,['/robots.txt','/feed.xml','/feeds/current.xml']);
 for(const location of ['https://127.0.0.1/private','http://news.publisher.testsite.com/rss','https://external.testsite.com/rss']){
   await assert.rejects(()=>readRssFeed(feed,{},async url=>url.pathname==='/robots.txt'?{status:404}:{status:302,location}));
 }
 await assert.rejects(()=>readRssFeed(feed,{},async url=>url.pathname==='/robots.txt'?{status:503}:{status:200,contentType:'application/rss+xml',body:sample}),/robots policy/);
 await assert.rejects(()=>readRssFeed(feed,{},async url=>url.pathname==='/robots.txt'?{status:404}:{status:200,contentType:'text/html',body:sample}),/RSS\/Atom XML/);
});
test('source queue merge deduplicates by canonical link across feeds, rights unknown and bounded',()=>{
 const first=parseRssFeed(sample,feed).items;
 const second=parseRssFeed(sample,'https://other.publisher.testsite.com/rss').items;
 assert.notEqual(first[0].id,second[0].id);
 const merged=mergeRssLeads(first,second,100);
 assert.equal(merged.length,1);assert.equal(merged[0].id,first[0].id);
 assert.ok(merged.every(x=>x.rights==='unknown'&&x.verification==='unverified'&&x.status==='research-lead'));
 const long='<rss><channel><title>Large feed</title>'+Array.from({length:90},(_,i)=>'<item><title>Headline '+i+'</title><link>https://news.publisher.testsite.com/'+i+'</link></item>').join('')+'</channel></rss>';
 assert.equal(parseRssFeed(long,feed).items.length,40);
});
