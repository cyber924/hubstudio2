import test from 'node:test';
import assert from 'node:assert/strict';
import {priceMetadata,recentPrice,latestPriceDate,badges,savings,sortProducts} from '../src/lib/downshop-presentation';
import {publicShopItem,renderShopHtml,validActivity} from '../server/downshop-seo';
import type {ShopProduct} from '../src/lib/downshop-data';
const at='2026-12-23T02:00:00Z',now=Date.parse(at);
const item:ShopProduct={id:'ds-test',name:'햇반',category:'즉석밥',source:{name:'테스트',url:''},priceStatus:'manual',offers:[{seller:'A몰',price:7500,shipping:3000,url:'https://example.com/item',checkedAt:'',kind:'actual',status:'available'}]};
test('price update tracks actual amount only, not image edits',()=>{
 const before={...item,offers:[{...item.offers[0],price:9000}]};
 const meta=priceMetadata(before,item,at)!;
 assert.equal(meta.history[0].previousPrice,9000);
 const updated={...item,priceMeta:meta};
 assert.equal(savings(updated)?.percent,16);
 assert.equal(priceMetadata(updated,{...updated,name:'상품명 변경'},'2026-12-24T00:00:00Z'),meta);
 assert.ok(recentPrice(updated,now+86399999));assert.ok(!recentPrice(updated,now+86400000));assert.ok(!recentPrice(updated,now-1));
});
test('dated search registration is not represented as live and old images do not reset its freshness',()=>{
 const p={...item,updatedAt:at,offers:[{...item.offers[0],shippingNote:'검색 참고 · 조사 2026-12-23 · 출처 수집 5일 전'}]};
 assert.ok(recentPrice(p,now)); assert.equal(latestPriceDate(p,now),Date.parse('2026-12-23T00:00:00+09:00'));
 assert.ok(!recentPrice(p,now+86400000));
 assert.equal(publicShopItem(p,now).priceIsLive,false);
 assert.ok(!badges(p,now).some(b=>b.label==='확인 최저가'));
});
test('unknown prices last in both directions, soldout and examples ignored',()=>{
 const empty={...item,id:'empty',offers:[]};
 const sold={...item,id:'sold',offers:[{...item.offers[0],status:'soldout' as const}]};
 assert.equal(sortProducts([empty,item,sold],'low')[0].id,item.id);
 assert.equal(sortProducts([empty,item,sold],'high')[0].id,item.id);
 assert.ok(badges(empty,now).some(b=>b.label==='추천'));assert.ok(!badges(empty,now).some(b=>b.label==='24H 업데이트'));
});
test('SEO public listing has product links; reference price not structured live Offer',()=>{
 const t='<html><head><title>old</title></head><body><div id="root"></div></body></html>';
 const h=renderShopHtml(t,[item],null,'https://downnara.store');
 assert.match(h.html,/ItemList/);assert.match(h.html,/\/shop\?product=ds-test/);
 const detail=renderShopHtml(t,[item],item.id,'https://downnara.store');
 assert.match(detail.html,/canonical/);assert.match(detail.html,/7,500원/);
 assert.doesNotMatch(detail.html,/"@type":"Offer"/);assert.equal(renderShopHtml(t,[item],'unknown','https://downnara.store').status,404);
});
test('click metrics accepts only valid product events',()=>{assert.ok(validActivity('ds-009','click','CJ더마켓'));assert.ok(!validActivity('ds-009','hack',undefined));assert.ok(!validActivity('ds-009','click','bad\nvalue'));assert.ok(!validActivity('milo-test-test','view',undefined))});
