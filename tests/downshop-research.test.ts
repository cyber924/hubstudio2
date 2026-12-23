import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {mergeResearchProducts,pricingSummary,validProduct,researchOffers,eligibleOffers} from '../src/lib/downshop-data';
const seed=JSON.parse(fs.readFileSync('public/downshop-seed.json','utf8')).items;
const research=JSON.parse(fs.readFileSync('public/downshop-research-20261223.json','utf8'));
test('research batch matches current catalogue and does not claim live prices',()=>{
 const next=mergeResearchProducts(seed,research,true);
 assert.equal(next.length,93);
 assert.equal(next.flatMap(p=>p.offers).length,114);
 assert.ok(next.every(p=>!validProduct(p).length));
 assert.ok(next.every(p=>pricingSummary(p.offers).lowestOffer===null));
 assert.ok(next.every(p=>eligibleOffers(p.offers).length===0));
 assert.ok(next.every(p=>p.offers.every(o=>!o.checkedAt&&o.shippingNote?.includes('2026-12-23'))));
});
test('research import preserves manual sellers, hidden items, and changed product names',()=>{
 const p=seed.find((p:any)=>p.id===research.items[0].id);
 const o=research.items[0].offers[0];
 const manual={...o,price:1,shippingNote:'',checkedAt:''};
 const item={...p,offers:[manual]};
 const result=mergeResearchProducts([item],research);
 assert.equal(result[0].offers[0].price,1);
 assert.equal(mergeResearchProducts([{...p,hidden:true},{...p,name:'변경됨'}],research,true).length,0);
 assert.equal(mergeResearchProducts(mergeResearchProducts(seed,research),research,true).length,0);
});
test('reference comparison separates soldouts and duplicate sellers',()=>{
 const o=research.items[0].offers[0];
 const offers=[o,{...o,price:1,status:'soldout' as const},{...o,price:200},{...o,seller:'다른 판매처',price:300}];
 assert.equal(researchOffers(offers).length,2);
 assert.equal(pricingSummary(offers).referenceComparison.lowest?.price,200);
 assert.equal(pricingSummary(offers).lowestOffer,null);
});
