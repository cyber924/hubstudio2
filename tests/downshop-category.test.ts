import test from 'node:test';
import assert from 'node:assert/strict';
import {categories} from '../src/lib/downshop-data';
import {categoryRepresentative,displayShopImage} from '../src/lib/downshop-category';
import {SHOP_PRICE_REGISTER,SHOP_PRICE_EDIT,SHOP_PRESET_FIELDS} from '../src/lib/shop-presets';
test('all category images are separately labelled, not actual product photos',()=>{const paths=categories.map(c=>{const i=categoryRepresentative(c);assert.equal(i.status,'illustration');assert.match(i.description,/실제 상품 사진 아님/);return i.url});assert.equal(new Set(paths).size,categories.length);assert.equal(categoryRepresentative('미분류').url,categoryRepresentative('기타').url)});
test('actual or individually registered photo overrides category fallback, even on image error',()=>{const item={category:'즉석밥',image:{url:'https://example.com/rice.webp',status:'actual' as const,description:'실제 사진'}};assert.equal(displayShopImage(item)?.url,item.image.url);assert.equal(displayShopImage(item,[item.image.url])?.url,categoryRepresentative('즉석밥').url);assert.equal(displayShopImage(item,[item.image.url,categoryRepresentative('즉석밥').url!]),null);assert.equal(displayShopImage({category:'즉석밥'})?.status,'illustration')});
test('price templates contain explicit editable placeholders',()=>{assert.ok(SHOP_PRESET_FIELDS.test(SHOP_PRICE_REGISTER));assert.ok(SHOP_PRESET_FIELDS.test(SHOP_PRICE_EDIT));assert.ok(!SHOP_PRESET_FIELDS.test('상품 ID ds-001 판매처 테스트몰, 실제 가격 2900원 등록해줘.'))});
