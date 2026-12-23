import test from 'node:test';
import assert from 'node:assert/strict';
import { relatedArticleLinks } from '../src/lib/public-discovery.ts';
test('only public related article links, never other sites, private, future or current',()=>{
 const current={id:'one',publishedArticleId:'article_one',title:'One',siteId:'hub2',content:{tags:['food']}};
 const rows=[current,{id:'two',title:'Two',siteId:'hub2',status:'published',visibility:'public',content:{tags:['food']}},{id:'other',title:'Other',siteId:'hub1'},{id:'private',title:'Private',visibility:'private'},{id:'draft',title:'Draft',status:'draft'},{id:'future',title:'Future',publishedAt:'2099-01-01'},{id:'bad/path',title:'bad'}];
 assert.deepEqual(relatedArticleLinks(rows,current),[{id:'two',title:'Two'}]);
});
