export type RestaurantInfo = {
  name:string; region:string; category:string; address:string; phone:string;
  hours:string; menu:string; price:string; transit:string; parking:string;
  reservation:string; tip:string;
};
const UNKNOWN='확인 필요';
export const normalizeRestaurantName=(v:unknown)=>String(v||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
const clean=(value:unknown,max=240)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
const field=(v:unknown)=>clean(v)||UNKNOWN;
// Never make a clickable link from a guessed mobile/personal number or malformed value.
export function businessPhone(v:unknown):string {
 const raw=clean(v,40);
 if(!raw||!/^[\d\- ()]+$/.test(raw))return '';
 const digits=raw.replace(/\D/g,'');
 if(!/^(?:02\d{7,8}|0(?:3[1-3]|4[1-4]|5[1-5]|6[1-4]|70)\d{7,8}|0507\d{7,8}|1[568]\d{6})$/.test(digits))return '';
 return raw;
}
export function normalizeRestaurantInfo(raw:unknown,sections:readonly {heading?:string}[]=[]):RestaurantInfo[] {
 if(!Array.isArray(raw))return [];
 const headings=sections.map(s=>normalizeRestaurantName(s.heading));
 const seen=new Set<string>();
 const result:RestaurantInfo[]=[];
 for(const item of raw.slice(0,8)){
  if(!item||typeof item!=='object')continue;
  const name=clean(item.name,100), region=clean(item.region,100), key=normalizeRestaurantName(name);
  if(key.length<2||/^(확인필요|미확인|없음|식당|맛집|카페|추천식당)$/.test(key)||!headings.some(h=>h.includes(key)))continue;
  if(seen.has(key))continue;
  seen.add(key);
  result.push({name,region:region||UNKNOWN,category:field(item.category),address:field(item.address),phone:businessPhone(item.phone)||UNKNOWN,hours:field(item.hours),menu:field(item.menu),price:field(item.price),transit:field(item.transit),parking:field(item.parking),reservation:field(item.reservation),tip:field(item.tip)});
  if(result.length===5)break;
 }
 return result;
}
export function restaurantSmartTags(tags:unknown,info:RestaurantInfo[]):string[]{
 const existing=Array.isArray(tags)?tags.filter((v):v is string=>typeof v==='string'):[];
 if(!info.length)return existing;
 const result:string[]=[], seen=new Set<string>();
 for(const tag of [...existing,...info.flatMap(r=>[r.name,r.region!==UNKNOWN?r.region+' 맛집':''])]){
  const value=clean(tag,100).replace(/^#+\s*/,'');const key=normalizeRestaurantName(value);
  if(key&&!seen.has(key)){seen.add(key);result.push(value);}
 }
 return result.slice(0,20);
}
