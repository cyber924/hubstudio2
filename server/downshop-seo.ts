import {escapeHtml,scriptJson} from './seo.js';
import {activeOffers,currentPrice,displayOffers,latestPriceDate} from '../src/lib/downshop-presentation.js';
import {displayShopImage} from '../src/lib/downshop-category.js';
import {eligibleOffers,safeUrl,type ShopProduct} from '../src/lib/downshop-data.js';
export const shopPath=(id?:string)=>id?'/shop?product='+encodeURIComponent(id):'/shop';
export function publicShopItem(p:ShopProduct,now=Date.now()){
 return {priceUpdatedAt:latestPriceDate(p,now)===null?null:new Date(latestPriceDate(p,now)!).toISOString(),displayPrice:currentPrice(p),priceCurrency:'KRW',priceBasis:'registered_item_price_excluding_shipping',priceIsLive:false,priceHistory:p.priceMeta?.history||[]}
}
export function renderShopHtml(template:string,items:ShopProduct[],id:string|null,origin:string){
 const p=id?items.find(i=>i.id===id):undefined,status=id&&!p?404:200;
 const url=origin+shopPath(p?.id),title=p?p.name+' 가격 비교 | 다운샵':status===404?'상품을 찾을 수 없습니다 | 다운샵':'다운샵 | 생활 식품 추천·가격 비교';
 const desc=p?p.name+'의 등록 판매처 가격과 배송 정보를 비교하고 판매처에서 최신 조건을 확인하세요.':'즉석밥, 라면, 간편식 등 생활 식품 추천 및 판매처별 등록 가격 비교.';
 const img=p?displayShopImage(p):null;
 const image=img?.url?(img.url.startsWith('/')?origin+img.url:safeUrl(img.url)):origin+'/images/downshop-category/rice.webp';
 const schema=p?{'@context':'https://schema.org','@type':'Product',name:p.name,sku:p.id,category:p.category,url,description:desc,...(img?.status==='actual'&&image?{image}:{}),...((eligibleOffers(p.offers).length)?{offers:eligibleOffers(p.offers).map(o=>({'@type':'Offer',price:o.price,priceCurrency:'KRW',url:o.url,seller:{'@type':'Organization',name:o.seller}}))}:{})}:{'@context':'https://schema.org','@type':'ItemList',name:'다운샵 추천 상품',itemListElement:items.map((x,i)=>({'@type':'ListItem',position:i+1,name:x.name,url:origin+shopPath(x.id)}))};
 const meta=status===404?'<meta name="robots" content="noindex,follow">':`<meta name="description" content="${escapeHtml(desc)}"><link rel="canonical" href="${escapeHtml(url)}"><meta property="og:type" content="website"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(desc)}"><meta property="og:url" content="${escapeHtml(url)}"><meta property="og:image" content="${escapeHtml(image)}"><script type="application/ld+json">${scriptJson(schema)}</script>`;
 const body=p?`<main><nav><a href="/shop">다운샵 전체 상품</a></nav><h1>${escapeHtml(p.name)}</h1><p>${escapeHtml(p.category)} · 자사 검색 기준</p>${displayOffers(p).map(o=>`<article><h2>${escapeHtml(o.seller)}</h2><p>${escapeHtml(o.price.toLocaleString('ko-KR'))}원${o.status==='soldout'?' · 품절':''}</p>${o.shipping!==null?'<p>배송비 '+o.shipping.toLocaleString('ko-KR')+'원</p>':''}<a href="${escapeHtml(o.url)}" rel="noopener noreferrer">판매처 바로가기</a></article>`).join('')}<p>등록·검색 자료 가격이며 실시간 가격이 아닙니다. 최종 가격은 판매처에서 확인하세요.</p></main>`:status===404?'<main><h1>상품을 찾을 수 없습니다.</h1><a href="/shop">다운샵 전체 상품</a></main>':`<main><h1>다운샵 추천 상품</h1><p>${escapeHtml(desc)}</p><ul>${items.map(x=>`<li><a href="${shopPath(x.id)}">${escapeHtml(x.name)}</a>${currentPrice(x)!==null?' · '+currentPrice(x)!.toLocaleString('ko-KR')+'원':''}</li>`).join('')}</ul></main>`;
 return {status,html:template.replace(/<title>.*?<\/title>/i,()=>'<title>'+escapeHtml(title)+'</title>').replace('</head>',()=>meta+'</head>').replace(/<div id="root">\s*<\/div>/,()=>'<div id="root">'+body+'</div>')};
}
export function validActivity(id:unknown,type:unknown,seller:unknown){
 return typeof id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(id)&&!id.startsWith('milo-test-')&&(type==='view'||type==='click')&&(seller===undefined||typeof seller==='string'&&seller.length<=80&&!/[\r\n<>]/.test(seller));
}
