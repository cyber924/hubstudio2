import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareShopChange,shopWriteIntent} from '../src/lib/shop-command';
import {publicItem,type ShopProduct} from '../src/lib/downshop-data';
const p:ShopProduct={id:'ds-1',name:'햇반 210g',category:'즉석밥',source:{name:'관리자 등록',url:''},offers:[{seller:'테스트몰',price:2900,shipping:null,url:'',status:'available',kind:'example',checkedAt:''}],priceStatus:'unverified'};
test('example price changes only explicit private example',()=>{const r=prepareShopChange([p],{shopQuery:'햇반',shopAction:'price',shopSeller:'테스트몰',shopPrice:2800,shopOldPrice:2900},'햇반 테스트몰 예시 가격 2900원에서 2800원으로 수정해');assert.equal(r.after.offers[0].price,2800);assert.equal(p.offers[0].price,2900);assert.equal((publicItem(r.after) as ShopProduct).offers.length,0)});
test('ambiguous names and prices reject',()=>{assert.throws(()=>prepareShopChange([p,{...p,id:'ds-2',name:'햇반 300g'}],{shopQuery:'햇반',shopAction:'price',shopPrice:2800},'햇반 가격 2800원으로 수정해'),/여러 개/);assert.throws(()=>prepareShopChange([p],{shopQuery:'햇반',shopAction:'price',shopPrice:2800},'햇반 가격 2800원으로 수정해'),/판매처/)});
test('read-only and original content requests are not writes',()=>{assert.equal(shopWriteIntent('햇반 상품 가격 알려줘'),false);assert.equal(shopWriteIntent('상품 소개 블로그 수정해줘'),false);assert.equal(shopWriteIntent('햇반 가격 수정하지 말아줘'),false)});
test('hidden test creation has public tombstone only',()=>{const r=prepareShopChange([],{shopQuery:'milo-test-123',shopAction:'create',shopValue:'QA테스트',shopSeller:'테스트몰',shopPrice:2900},'테스트 상품 ID milo-test-123 상품명 QA테스트 테스트몰 예시 가격 2900원 비공개 등록해줘');assert.deepEqual(publicItem(r.after),{id:'milo-test-123',hidden:true})});
test('explicit old and new price recognized even if AI action alias unexpected',()=>{const r=prepareShopChange([p],{shopQuery:'ds-1',shopAction:'updatePrice'},'상품 ID ds-1 테스트몰 예시 가격 2900원에서 2800원으로 수정해줘');assert.equal(r.after.offers[0].price,2800)});
test('explicit seller addition corrected even if model selects wrong action',()=>{const r=prepareShopChange([{...p,offers:[]}],{shopAction:'updateOffer'},'상품 ID ds-1 판매처 QA테스트몰을 추가해줘. 예시 가격 2900원으로 판매처 등록해줘.');assert.equal(r.after.offers[0].seller,'QA테스트몰');assert.equal(r.after.offers[0].price,2900);assert.equal(r.after.offers[0].kind,'example')});
test('explicit test registration cannot silently omit named price',()=>{const r=prepareShopChange([],{shopAction:'create'},'테스트 상품 ID milo-test-123 상품명 QA테스트햇반, 판매처 QA테스트몰, 예시 가격 2900원으로 비공개 등록해줘.');assert.equal(r.after.offers[0].price,2900)});
test('new price menu with real seller, amount and long product link supports empty offers',()=>{const r=prepareShopChange([{...p,offers:[]}],{},'상품 ID ds-1 판매처 테스트 판매몰, 실제 가격 2,900원, 상품 링크 https://example.com/shop/product/detail/12345678901234567890 등록해줘.');assert.equal(r.after.offers[0].seller,'테스트 판매몰');assert.equal(r.after.offers[0].price,2900);assert.equal(r.after.offers[0].kind,'actual');assert.equal(r.after.offers[0].checkedAt,'');});
test('empty price edits explain new registration, placeholders cannot write',()=>{assert.throws(()=>prepareShopChange([{...p,offers:[]}],{},'상품 ID ds-1 판매처 테스트몰, 실제 가격 2900원에서 2800원으로 수정해줘.'),/가격 신규 등록/);assert.throws(()=>prepareShopChange([p],{},'상품 ID [상품ID] 판매처 [판매처명], 실제 가격 [금액]원, 상품 링크 [HTTPS 상품 링크] 등록해줘.'),/대괄호/)});

test('natural name registration without product ID uses exact DB name',()=>{
 const product={...p,offers:[]};
 const r=prepareShopChange([product],{},'햇반 210g 판매처 실제몰, 실제 가격 2900원, 상품 링크 https://example.com/item 등록해줘.');
 assert.equal(r.after.id,p.id);assert.equal(r.after.offers[0].price,2900);
});
test('natural name edit works without AI arguments or product ID',()=>{
 const product:ShopProduct={...p,offers:[{...p.offers[0],kind:'actual'}]};
 const r=prepareShopChange([product],{},'햇반 210g 가격 2900원에서 2800원으로 수정해줘.');
 assert.equal(r.after.offers[0].price,2800);
});
test('partial product query never changes ambiguous variants',()=>{
 assert.throws(()=>prepareShopChange([p,{...p,id:'ds-2',name:'햇반 300g'}],{},'햇반 가격 2800원으로 수정해줘'),/여러 개/);
});
test('registered price inquiry is read only',()=>assert.equal(shopWriteIntent('햇반 등록 가격 알려줘'),false));
test('multiple explicitly named IDs cannot silently mutate one',()=>assert.throws(()=>prepareShopChange([p,{...p,id:'ds-2'}],{},'상품 ID ds-1 및 ds-2 가격 2800원으로 수정해줘'),/한 번에 한 상품/));
