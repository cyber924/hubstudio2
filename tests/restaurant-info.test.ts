import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRestaurantInfo,businessPhone,restaurantSmartTags} from '../src/lib/restaurant-info.ts';
import {matchRestaurants,restaurantFields,mapUrl,callUrl} from '../src/lib/restaurants.ts';

const sample={name:'테스트 식당',region:'부산 해운대구',category:'한식',address:'부산 해운대구 예시로 12',phone:'051-123-4567',hours:'확인 필요',menu:'국수',price:'확인 필요',transit:'확인 필요',parking:'확인 필요',reservation:'확인 필요',tip:'방문 전 확인'};
test('새 식당 모델 응답을 10항목 카드와 스마트 태그로 변환',()=>{
 const sections=[{heading:'테스트 식당 – 추천 후보'}];
 const info=normalizeRestaurantInfo([sample],sections);
 assert.deepEqual(info,[sample]);
 const cards=matchRestaurants({title:'부산 맛집',sections,restaurantInfo:info});
 assert.equal(cards.length,1);assert.equal(cards[0].origin,'ai');
 assert.equal(restaurantFields(cards[0]).length,10);
 assert.equal(callUrl(cards[0]),'tel:0511234567');
 assert.match(mapUrl(cards[0]),/^https:\/\/map\.naver\.com\/p\/search\//);
 assert.deepEqual(restaurantSmartTags(['부산 맛집'],info),['부산 맛집','테스트 식당','부산 해운대구 맛집']);
});
test('누락값·비영업용 번호·허구 링크·본문에 없는 식당 제외',()=>{
 const sections=[{heading:'테스트 식당'}];
 const result=normalizeRestaurantInfo([{name:'테스트 식당',phone:'010-1234-5678',reservationUrl:'javascript:alert(1)'},sample,{name:'다른 식당'}],sections);
 assert.equal(result.length,1);assert.equal(result[0].phone,'확인 필요');assert.equal(result[0].address,'확인 필요');assert.equal('reservationUrl' in result[0],false);
 assert.equal(businessPhone('0507-1234-5678'),'0507-1234-5678');assert.equal(businessPhone('02-123-4567'),'02-123-4567');
 assert.equal(businessPhone('javascript:12345678'),'');
});
test('기존 검증 식당이 우선하고 AI 정보와 중복 표시하지 않음',()=>{
 const sections=[{heading:'대성갈비'}];
 const cards=matchRestaurants({title:'성수 맛집',sections,restaurantInfo:[{...sample,name:'대성갈비'}]});
 assert.equal(cards.length,1);assert.equal(cards[0].id,'seongsu-daesong');assert.equal(cards[0].origin,undefined);
});
test('저장·읽기 왕복에서도 구조화 정보 유지, 일반 콘텐츠 태그 그대로',()=>{
 const sections=[{heading:'테스트 식당'}],info=normalizeRestaurantInfo([sample],sections);
 assert.deepEqual(normalizeRestaurantInfo(JSON.parse(JSON.stringify(info)),sections),info);
 assert.deepEqual(restaurantSmartTags(['여행'],[]),['여행']);
});
