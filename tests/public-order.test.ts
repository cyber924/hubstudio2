import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newestPublishedFirst } from '../server/public-order.ts';

test('newest manual and daily articles appear before older IDs without mutating input', () => {
  const rows = [
    {id:'daily_older',publishedAt:'2026-12-20T08:00:00Z'},
    {id:'editor_seongsu',publishedAt:'2026-12-21T08:49:00Z'},
    {id:'editor_hongdae',publishedAt:'2026-12-21T08:51:00Z'},
    {id:'legacy',createdAt:'2026-10-01T00:00:00Z'},
  ];
  assert.deepEqual(newestPublishedFirst(rows).map(x=>x.id),['editor_hongdae','editor_seongsu','daily_older','legacy']);
  assert.equal(rows[0].id,'daily_older');
});
test('publication time wins over subsequent edits and missing or invalid dates fall back',()=>{
  const rows = [
    {id:'old-edited',publishedAt:'2026-12-01T00:00:00Z',updatedAt:'2026-12-22T00:00:00Z'},
    {id:'legacy',publishedAt:'invalid',updatedAt:'2026-12-20T00:00:00Z'},
    {id:'undated'},
    {id:'created',createdAt:'2026-12-15T00:00:00Z'}
  ];
  assert.deepEqual(newestPublishedFirst(rows).map(x=>x.id),['legacy','created','old-edited','undated']);
});
test('ties stay deterministic and no entries are lost',()=>{
  assert.deepEqual(newestPublishedFirst([{id:'b'},{id:'a'}]).map(x=>x.id),['a','b']);
  assert.deepEqual(newestPublishedFirst([]),[]);
});
