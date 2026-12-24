import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ArticleData, Section } from '../src/types';
import { resolveArticleAds, planAdPlacements, renderReservedAdSlot } from '../src/utils/adLayout';

const section = (n: number, count=100, extra: Partial<Section> = {}): Section =>
  ({ id: 'section-'+n, type:'heading_text', heading:'A considered topic '+n, body:Array(count).fill('reader').join(' '), ...extra });
const article = (...sections: Section[]): Pick<ArticleData,'sections'> => ({ sections });

test('site setting is opt-in; explicit article override applies before legacy Boolean', () => {
  assert.equal(resolveArticleAds({}),false);
  assert.equal(resolveArticleAds({}, {siteAdSlotsDefault:true}),true);
  assert.equal(resolveArticleAds({reserveAdSlots:false},{siteAdSlotsDefault:true}),false);
  assert.equal(resolveArticleAds({reserveAdSlots:true},{siteAdSlotsDefault:false}),true);
  assert.equal(resolveArticleAds({reserveAdSlots:false,adSlotsOverride:'inherit'},{siteAdSlotsDefault:true}),true);
  assert.equal(resolveArticleAds({reserveAdSlots:true,adSlotsOverride:'inherit'},{siteAdSlotsDefault:false}),false);
  assert.equal(resolveArticleAds({adSlotsOverride:'inherit',reserveAdSlots:true}),true);
  assert.equal(resolveArticleAds({adSlotsOverride:'inherit',reserveAdSlots:false}),false);
  assert.equal(resolveArticleAds({adSlotsOverride:'off'},{siteAdSlotsDefault:true}),false);
  assert.equal(resolveArticleAds({adSlotsOverride:'on'},{siteAdSlotsDefault:false}),true);
});

test('short or non-prose articles get no ad slots', () => {
  assert.equal(planAdPlacements(article(...Array.from({length:4},(_,i)=>section(i,64)))).size,0);
  assert.equal(planAdPlacements(article(...Array.from({length:10},(_,i)=>section(i,100,{type:'product_pick'})))).size,0);
  assert.equal(planAdPlacements(article(section(0,500),section(1,500),section(2,500))).size,0);
});

test('eligible prose gets one placement away from intro and conclusion', () => {
  const a=article(...Array.from({length:6},(_,i)=>section(i,100)));
  const placements=planAdPlacements(a);
  assert.equal(placements.size,1);
  assert.deepEqual([...placements.entries()],[[2,'mid-article']]);
  const bounded=planAdPlacements(article(section(0,150,{heading:'Introduction'}),section(1,120),section(2,120),section(3,150,{heading:'Conclusion'})));
  assert.equal(bounded.size,0);
});

test('no placements next to commerce, comparison, navigational or CTA-heavy blocks', () => {
  for(const type of ['product_pick','comparison_table','faq','key_takeaways','how_to_steps','pros_cons'] as const){
    const a=article(section(0,120),section(1,120),section(2,120,{type}),section(3,120),section(4,120));
    assert.equal(planAdPlacements(a).size,0,type);
  }
  const a=article(section(0,100),section(1,100,{body:Array(100).fill('word').join(' ')+' Check price and stock'}),section(2,100),section(3,100));
  assert.equal(planAdPlacements(a).size,0);
  const linked=article(section(0,120),section(1,120,{body:Array(120).fill('word').join(' ')+' https://example.org/1 https://example.org/2'}),section(2,120),section(3,120));
  assert.equal(planAdPlacements(linked).size,0);
});

test('two slots require at least 950 prose words and >=300-word separation', () => {
  const short=article(...Array.from({length:9},(_,i)=>section(i,100)));
  assert.equal(planAdPlacements(short).size,1);
  const long=article(...Array.from({length:12},(_,i)=>section(i,100)));
  const placements=[...planAdPlacements(long)];
  assert.equal(placements.length,2);
  assert.equal(placements[0][1],'mid-article');
  assert.equal(placements[1][1],'later-article');
  assert.ok((placements[1][0]-placements[0][0])*100>=300);
  assert.ok(placements[0][0]>0 && placements[1][0]<10);
});

test('draft previews have neutral non-clickable 112px labels; export is hidden and unconfigured', () => {
  const preview=renderReservedAdSlot('mid-article',true);
  assert.match(preview,/min-height:112px/);
  assert.match(preview,/Reserved advertising space/);
  assert.match(preview,/pointer-events:none/);
  assert.doesNotMatch(preview,/<script|<a\b|onclick|https?:/i);
  const output=renderReservedAdSlot('later-article');
  assert.match(output,/id="brief-ad-later-article"/);
  assert.match(output,/data-ad-slot="later-article"/);
  assert.match(output,/data-ad-contract="brief-static-ad-v1"/);
  assert.match(output,/data-ad-state="unconfigured"/);
  assert.match(output,/hidden aria-hidden="true" style="display:none/);
  assert.doesNotMatch(output,/<script|<a\b|onclick|https?:|preview only/i);
  assert.equal(renderReservedAdSlot('unknown' as never),'');
});
