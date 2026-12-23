import fs from 'node:fs';
import path from 'node:path';
import {categoryRepresentative} from '../src/lib/downshop-category.js';
import {pricingSummary} from '../src/lib/downshop-data.js';
import {publicShopItem} from './downshop-seo.js';
const project='studio-9240700230-1dd9a';
const endpoint=`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/downShopPublic`;
function value(v:any):any{if(v.nullValue!==undefined)return null;if(v.stringValue!==undefined)return v.stringValue;if(v.booleanValue!==undefined)return v.booleanValue;if(v.integerValue!==undefined)return Number(v.integerValue);if(v.doubleValue!==undefined)return v.doubleValue;if(v.arrayValue)return (v.arrayValue.values||[]).map(value);if(v.mapValue)return fields(v.mapValue.fields||{});return null}
function fields(v:any):any{return Object.fromEntries(Object.entries(v||{}).map(([k,v])=>[k,value(v)]))}
export async function getPublicShopCatalog(){
 const seed=JSON.parse(fs.readFileSync(path.resolve('public/downshop-seed.json'),'utf8'));const all=new Map<string,any>(seed.items.map((item:any)=>[item.id,item]));let token='';
 do {const url=new URL(endpoint);url.searchParams.set('pageSize','300');if(token)url.searchParams.set('pageToken',token);const res=await fetch(url,{signal:AbortSignal.timeout(15000)});if(!res.ok)throw new Error(`상품 데이터를 읽지 못했습니다. (${res.status})`);const body:any=await res.json();for(const doc of body.documents||[]){const id=decodeURIComponent(doc.name.split('/').pop());const item=fields(doc.fields);if(item.hidden)all.delete(id);else if(item.id===id)all.set(id,item)}token=body.nextPageToken||''}while(token);
 return {schemaVersion:'2.1',description:'상품 정보 및 등록 가격. 실시간 판매가가 아닙니다.',items:[...all.values()].map(p=>{const offers=Array.isArray(p.offers)?p.offers.filter((o:any)=>o.kind==='actual'):[];return {...p,representativeImage:categoryRepresentative(p.category),offers,...pricingSummary(offers),...publicShopItem({...p,offers})}})};
}
