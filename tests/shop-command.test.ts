import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareShopChange,shopWriteIntent} from '../src/lib/shop-command';
import {publicItem,type ShopProduct} from '../src/lib/downshop-data';
const p:ShopProduct={id:'ds-1',name:'햇반 210g',category:'즉석밥',source:{name:'관리자 등록',url:''},offers:[{seller:'테스트몰',price:2900,shipping:null,url:'',status:'available',kind:'example',checkedAt:''}],priceStatus:'unverified'};
test('example price changes only explicit private example',()=>{const r=prepareShopChange([p],{shopQuery:'햇반',shopAction:'price',shopSeller:'테스트몰',shopPrice:2800,shopOldPrice:2900},'햇반 테스트몰 예시 가격 2900원에서 2800원으로 수정해');assert.equal(r.after.offers[0].price,2800);assert.equal(p.offers[0].price,2900);assert.equal((publicItem(r.after) as ShopProduct).offers.length,0)});
test('ambiguous names and prices reject',()=>{assert.throws(()=>prepareShopChange([p,{...p,id:'ds-2',name:'햇반 300g'}],{shopQuery:'햇반',shopAction:'price',shopPrice:2800},'햇반 가격 2800원으로 수정해'),/여러 개/);assert.throws(()=>prepareShopChange([p],{shopQuery:'햇반',shopAction:'price',shopPrice:2800},'햇반 가격 2800원으로 수정해'),/판매처/)});
test('read-only and original content requests are not writes',()=>{assert.equal(shopWriteIntent('햇반 상품 가격 알려줘'),false);assert.equal(shopWriteIntent('상품 소개 블로그 수정해줘'),false);assert.equal(shopWriteIntent('햇반 가격 수정하지 말아줘'),false)});
test('hidden test creation has public tombstone only',()=>{const r=prepareShopChange([],{shopQuery:'milo-test-123',shopAction:'create',shopValue:'QA테스트',shopSeller:'테스트몰',shopPrice:2900},'테스트 상품 ID milo-test-123 상품명 QA테스트 테스트몰 예시 가격 2900원 비공개 등록해줘');assert.deepEqual(publicItem(r.after),{id:'milo-test-123',hidden:true})});
