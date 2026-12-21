import test from 'node:test';
import assert from 'node:assert/strict';
import {matchRestaurants,mapUrl,callUrl,restaurantFields,RESTAURANTS} from '../src/lib/restaurants.ts';
test('성수 정확 명칭만 연결',()=>assert.deepEqual(matchRestaurants({title:'성수동 맛집',sections:[{heading:'소문난 성수 감자탕'},{heading:'대성갈비'},{heading:'중앙감속기'}]}).map(r=>r.id),['seongsu-gamjatang','seongsu-daesong','seongsu-reducer']));
test('홍대 정확 명칭만 연결',()=>assert.equal(matchRestaurants({title:'홍대 맛집',sections:[{heading:'옥동식'},{heading:'미쓰족발 홍대본점'},{heading:'하카타분코 본점'}]}).length,3));
test('무관한 지역과 일반 키워드 제외',()=>{assert.equal(matchRestaurants({title:'부산 맛집',sections:[{heading:'대성갈비'}]}).length,0);assert.equal(matchRestaurants({title:'성수 맛집',sections:[{heading:'갈비'}]}).length,0)});
test('모든 카드 10개 항목, 안전한 링크',()=>{for(const r of RESTAURANTS){assert.equal(restaurantFields(r).length,10);assert.match(mapUrl(r),/^https:\/\/map\.naver\.com\/p\/search\//);assert.match(callUrl(r),/^tel:\d+$/);assert.match(r.sourceUrl,/^https:\/\//)}});
