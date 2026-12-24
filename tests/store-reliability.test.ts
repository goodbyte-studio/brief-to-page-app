import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isMerchantProductPage,extractStoreProductFromUrl} from '../src/server/storeResearch';
test('automatic store research accepts exact merchant product URLs, not categories or lookalikes',()=>{
 assert.ok(isMerchantProductPage('https://www.amazon.com/dp/B09XS7JWHH'));
 assert.ok(isMerchantProductPage('https://www.flipkart.com/example/p/itm123abc'));
 assert.equal(isMerchantProductPage('https://www.amazon.com/s?k=shoe'),false);
 assert.equal(isMerchantProductPage('https://amazon.com.evil.example/dp/B09XS7JWHH'),false);
 assert.equal(isMerchantProductPage('https://www.amazon.com/'),false);
});
test('blocked merchant extraction never follows redirects or claims price and rating',async t=>{
 t.mock.method(globalThis,'fetch',async(_url:string,init:RequestInit)=>{assert.equal(init.redirect,'error');return new Response('<html><title>Robot Check</title><meta property="price" content="123.45">'+'x'.repeat(1000)+'</html>')});
 const r=await extractStoreProductFromUrl('https://www.amazon.com/example/dp/B09XS7JWHH');
 assert.equal(r.fetchedDirect,false);assert.equal(r.price,'');assert.equal(r.rating,undefined);assert.match(r.snippet,/could not be read/);
});
