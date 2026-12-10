import test from 'node:test';
import assert from 'node:assert/strict';
import {dailyDecision} from '../src/lib/daily-state.ts';
const now=Date.parse('2026-12-10T00:00:00Z');
const record=(text:string,age:number)=>({text,createdAt:new Date(now-age).toISOString()});
test('daily publishing skips completed records and active work',()=>{
 assert.equal(dailyDecision(null,now),'claim');
 assert.equal(dailyDecision(record('발행 완료 · 글',86400000),now),'done');
 assert.equal(dailyDecision(record('생성 중',60000),now),'wait');
});
test('interrupted or failed work becomes eligible for retry after the backoff',()=>{
 assert.equal(dailyDecision(record('생성 중',601000),now),'claim');
 assert.equal(dailyDecision(record('확인 필요 · 일시 오류',60000),now),'wait');
 assert.equal(dailyDecision(record('확인 필요 · 일시 오류',301000),now),'claim');
 assert.equal(dailyDecision({text:'생성 중'},now),'claim');
});
