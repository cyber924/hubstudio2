import test from 'node:test';
import assert from 'node:assert/strict';
import {contentSection,shopSection,restaurantSection,explicitReadRequest,reportText,unavailable} from '../src/lib/milo-operations-data.ts';
const now=Date.parse('2026-12-23T01:00:00Z');
const article=(id:string,title:string,day='2026-12-23T00:00:00Z',extra:any={})=>({id,title,siteId:'hub2',publishedAt:day,content:{title,tags:[]},...extra});
test('site-wide published contents count ignores owner but not private, future, other site or duplicate IDs',()=>{
 const s=contentSection([article('a','여행','invalid-date'),article('a','여행'),article('b','맛집','2026-12-22T00:00:00Z',{ownerId:'different'}),article('b','맛집','2026-12-22T00:00:00Z'),article('private','비공개',undefined,{visibility:'private'}),article('other','다른 사이트',undefined,{siteId:'hub1'}),article('future','미래','2026-12-24T00:00:00Z')],now);
 assert.equal(s.metrics.find(m=>m.label==='전체 공개 발행')?.value,2);
 assert.equal(s.metrics.find(m=>m.label==='오늘 발행')?.value,1);
 assert.deepEqual(s.rows.map(r=>r.id),['a','b']);
});
const offer=(seller:string,kind='actual',checkedAt='2026-12-23T00:00:00Z')=>({seller,kind,checkedAt,price:1000,shipping:0,status:'available',url:'https://example.com/item'});
test('Downshop excludes hidden public products and examples; distinct fresh sellers required',()=>{
 const s=shopSection([{id:'a',name:'상품 A',category:'면',offers:[offer('A','example')]},{id:'b',name:'상품 B',category:'면',offers:[offer('A'),offer('A')]},{id:'c',name:'상품 C',category:'면',offers:[offer('A'),offer('B')]},{id:'d',name:'상품 D',category:'면',offers:[offer('A','actual','2026-12-20T00:00:00Z')]},{id:'e',hidden:true,name:'hidden',offers:[]}],now);
 assert.equal(s.metrics.find(m=>m.label==='공개 상품')?.value,4);
 assert.equal(s.metrics.find(m=>m.label==='실제 가격 미등록')?.value,1);
 assert.equal(s.metrics.find(m=>m.label==='24시간 내 비교 가능')?.value,1);
 assert.equal(s.metrics.find(m=>m.label==='가격 재확인 필요')?.value,1);
 assert(!s.rows.find(r=>r.id==='b')?.detail.includes('중 최저'));
 assert(!s.rows.find(r=>r.id==='e'));
});
test('actual restaurant cards replace duplicates from AI notes',()=>{
 let s=restaurantSection([article('a','하나'),article('b','둘')],c=>[{name:'옥동식',region:'홍대',origin:c.title==='하나'?'ai':undefined,address:'확인 필요',sourceName:'공개 정보'}],now);
 assert.equal(s.metrics.find(m=>m.label==='식당명·지역 기준 후보')?.value,1);
 assert.equal(s.metrics.find(m=>m.label==='등록 출처 정보')?.value,1);
});
test('explicit operational query is not treated as creation; content commands stay untouched',()=>{
 assert.deepEqual(explicitReadRequest('지금까지 발행된 콘텐츠 현황 알려줘'),['content']);
 assert.deepEqual(explicitReadRequest('다운샵 상품과 전체 사이트 운영 현황 알려줘'),['shop','overview']);
 assert.equal(explicitReadRequest('제주 맛집 기사 생성하고 지금 발행해줘'),null);
 assert.equal(explicitReadRequest('가격 수정해줘'),null);
 assert.equal(explicitReadRequest('초안을 검수한 뒤 비공개로 저장해줘'),null);
});
test('unavailable data is never shown as zero or success',()=>{
 const text=reportText({checkedAt:new Date(now).toISOString(),sections:[unavailable('shop','상품 API','권한 부족')]});
 assert.match(text,/미확인/);assert.match(text,/권한 부족/);assert(!text.includes('조회 완료'));
});
