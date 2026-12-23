import {safeUrl,eligibleOffers,isResearchOffer,type ShopProduct,type ShopOffer} from './downshop-data.js';
export type PriceRecord={seller:string;url:string;price:number;at:string;previousPrice?:number};
export type PriceMeta={updatedAt:string;history:PriceRecord[]};
const DAY=86400000;
const sellerKey=(o:Pick<ShopOffer,'seller'|'url'>)=>o.seller.trim().toLowerCase()+'|'+o.url;
export function priceMetadata(before:ShopProduct|undefined,next:ShopProduct,at:string):PriceMeta|undefined{
 const old=new Map((before?.offers||[]).filter(o=>o.kind==='actual').map(o=>[sellerKey(o),o]));
 const prev=before?.priceMeta;
 const changes:PriceRecord[]=[];
 let touched=false;
 for(const o of next.offers.filter(o=>o.kind==='actual')){
  const prior=old.get(sellerKey(o));
  if(!prior||prior.price!==o.price){touched=true;changes.push({seller:o.seller,url:o.url,price:o.price,at,...(prior?{previousPrice:prior.price}:{})});}
  // Confirmed price time already lives on the offer; do not refresh metadata on a backdated confirmation.
 }
 if(!touched)return prev;
 return {updatedAt:at,history:[...(prev?.history||[]),...changes].slice(-100)};
}
export function displayOffers(p:ShopProduct){return p.offers.filter(o=>o.kind==='actual'&&o.price>0&&Number.isSafeInteger(o.price)&&safeUrl(o.url)).sort((a,b)=>Number(a.status==='soldout')-Number(b.status==='soldout')||a.price-b.price)}
export function activeOffers(p:ShopProduct){return displayOffers(p).filter(o=>o.status==='available')}
export function latestPriceDate(p:ShopProduct,now=Date.now()){
 const dates=[p.priceMeta?.updatedAt,...activeOffers(p).map(o=>o.checkedAt)];
 // Legacy survey import: only the dated observation is known, not the precise import time.
 for(const o of activeOffers(p)){if(isResearchOffer(o)){const date=o.shippingNote?.match(/조사 (\d{4}-\d{2}-\d{2})/)?.[1];if(date)dates.push(date+'T00:00:00+09:00')}}
 return dates.map(x=>Date.parse(x||'')).filter(t=>Number.isFinite(t)&&t<=now).sort((a,b)=>b-a)[0]??null;
}
export function recentPrice(p:ShopProduct,now=Date.now()){const d=latestPriceDate(p,now);return activeOffers(p).length>0&&d!==null&&now-d<DAY}
export function currentPrice(p:ShopProduct){return activeOffers(p)[0]?.price??null}
export function savings(p:ShopProduct){
 const first=activeOffers(p)[0];if(!first)return null;
 const last=p.priceMeta?.history.filter(o=>sellerKey(o)===sellerKey(first)).at(-1);
 if(!last||last.price!==first.price||last.previousPrice===undefined||last.previousPrice<=first.price||last.previousPrice<=0)return null;
 return {previous:last.previousPrice,percent:Math.floor((last.previousPrice-first.price)/last.previousPrice*100)}
}
export function badges(p:ShopProduct,now=Date.now(),views=0){
 const out=[{label:'추천',tone:'recommend'}];
 if(recentPrice(p,now))out.unshift({label:'24H 업데이트',tone:'fresh'});
 const eligible=eligibleOffers(p.offers,now);
 const unique=new Set(activeOffers(p).map(o=>o.seller.trim().toLowerCase()));
 if(eligible.length>=2)out.push({label:'확인 최저가',tone:'deal'});
 else if(unique.size>=2)out.push({label:'가격 비교',tone:'compare'});
 if(savings(p))out.push({label:'가격 인하',tone:'deal'});
 if(eligible.some(o=>o.shipping===0))out.push({label:'무료배송',tone:'fresh'});
 if(views>=3)out.push({label:'내 인기상품',tone:'compare'});
 const created=Date.parse(p.createdAt||'');
 if(Number.isFinite(created)&&now>=created&&now-created<7*DAY)out.push({label:'NEW',tone:'compare'});
 return out;
}
export function sortProducts(items:ShopProduct[],sort:string,counts:Record<string,number>={},now=Date.now()){
 return [...items].sort((a,b)=>{
  if(sort==='low'||sort==='high'){const x=currentPrice(a),y=currentPrice(b);if(x===null||y===null)return Number(x===null)-Number(y===null);return sort==='low'?x-y:y-x}
  if(sort==='recent')return (latestPriceDate(b,now)||0)-(latestPriceDate(a,now)||0);
  if(sort==='new')return (Date.parse(b.createdAt||'')||0)-(Date.parse(a.createdAt||'')||0);
  if(sort==='popular')return (counts[b.id]||0)-(counts[a.id]||0);
  return Number(currentPrice(b)!==null)-Number(currentPrice(a)!==null);
 })
}
