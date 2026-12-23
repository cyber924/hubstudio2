export type ShopImage={url:string|null;status:'illustration'|'pending'|'actual';description:string};
export type ShopOffer={seller:string;price:number;shipping:number|null;url:string;status:'available'|'soldout';checkedAt:string;kind:'actual'|'example';shippingNote?:string};
import type {PriceMeta} from './downshop-presentation';
export type ShopProduct={id:string;name:string;category:string;source:{name:string;url:string};image?:ShopImage;offers:ShopOffer[];priceStatus:string;brand?:string;description?:string;unit?:string;quantity?:string;barcode?:string;hidden?:boolean;updatedAt?:string;createdAt?:string;priceMeta?:PriceMeta};
export type ShopCatalog={schemaVersion:string;items:ShopProduct[]};
export const seedUrl='/downshop-seed.json';
export const publicCatalogUrl='/api/downshop/products';
export const categories=['즉석밥','면·라면','간편식','죽','떡','생활용품','기타'];
export function safeUrl(v:string){try{const u=new URL(v);return u.protocol==='https:'?u.href:''}catch{return ''}}
export function publicItem(p:ShopProduct):ShopProduct|{id:string;hidden:true}{
 if(p.hidden)return {id:p.id,hidden:true};
 return {...p,offers:p.offers.filter(x=>x.kind==='actual'),hidden:false};
}
export function mergeProducts(base:ShopProduct[],overrides:Array<ShopProduct|{id:string;hidden:true}>,includeHidden=false){
 const all=new Map(base.map(x=>[x.id,x]));for(const item of overrides)if(item?.id){if(item.hidden&&!includeHidden)all.delete(item.id);else all.set(item.id,item as ShopProduct)}return [...all.values()];
}
export function eligibleOffers(offers:ShopOffer[],now=Date.now()){return offers.filter(o=>{const checked=Date.parse(o.checkedAt);return o.kind==='actual'&&o.status==='available'&&o.shipping!==null&&!o.shippingNote&&!!safeUrl(o.url)&&Number.isFinite(checked)&&now-checked>=0&&now-checked<=24*60*60*1000}).sort((a,b)=>(a.price+a.shipping!)-(b.price+b.shipping!)).filter((o,i,arr)=>arr.findIndex(x=>x.seller.trim().toLowerCase()===o.seller.trim().toLowerCase())===i)}
export const researchUrl='/downshop-research-20261223.json';
export type ResearchCatalog={date:string;items:Pick<ShopProduct,'id'|'name'|'offers'>[]};
export const isResearchOffer=(o:ShopOffer)=>!!o.shippingNote?.startsWith('검색 참고 ·');
export function researchOffers(offers:ShopOffer[]){
 const unique=new Map<string,ShopOffer>();
 for(const o of offers){if(o.kind!=='actual'||!isResearchOffer(o)||o.status==='soldout'||!safeUrl(o.url)||!Number.isSafeInteger(o.price)||o.price<=0)continue;
 const key=o.seller.trim().toLowerCase();const old=unique.get(key);if(!old||o.price<old.price)unique.set(key,o)}
 return [...unique.values()].sort((a,b)=>a.price-b.price);
}
export function mergeResearchProducts(items:ShopProduct[],research:ResearchCatalog,onlyChanged=false){
 const byId=new Map(research.items.map(p=>[p.id,p]));
 return items.flatMap(p=>{const r=byId.get(p.id);
 if(!r||p.hidden||r.name!==p.name)return onlyChanged?[]:[p];
 const seen=new Set(p.offers.map(o=>o.seller.trim().toLowerCase()));
 const newOffers=r.offers.filter(o=>{const key=o.seller.trim().toLowerCase();if(seen.has(key)||!isResearchOffer(o)||o.checkedAt||!safeUrl(o.url)||o.price<=0)return false;seen.add(key);return true});
 const next={...p,offers:[...p.offers,...newOffers],priceStatus:p.offers.some(o=>o.kind==='actual'&&!isResearchOffer(o))?p.priceStatus:'research'};
 return onlyChanged&&!newOffers.length?[]:[next]});
}
export function pricingSummary(offers:ShopOffer[],now=Date.now()){const eligible=eligibleOffers(offers,now);const refs=researchOffers(offers);return {priceStatus:offers.some(o=>o.kind==='actual'&&!isResearchOffer(o))?'manual':refs.length?'research':'unverified',isLive:false,comparisonCount:eligible.length,lowestOffer:eligible.length>=2?{seller:eligible[0].seller,price:eligible[0].price,shipping:eligible[0].shipping,total:eligible[0].price+eligible[0].shipping!,checkedAt:eligible[0].checkedAt,url:eligible[0].url}:null,referenceComparison:{basis:'listed_item_price_excluding_shipping',isLive:false,count:refs.length,lowest:refs.length>=2?{seller:refs[0].seller,price:refs[0].price,url:refs[0].url,note:refs[0].shippingNote}:null}}}

export function validProduct(p:ShopProduct){
 const problems:string[]=[];if(!/^[A-Za-z0-9_-]{1,80}$/.test(p.id))problems.push('상품 ID가 올바르지 않습니다.');
 if(!p.name?.trim()||p.name.length>180)problems.push('상품명은 1~180자로 입력해 주세요.');if(!p.category?.trim())problems.push('카테고리를 입력해 주세요.');
 if(p.image?.url&&!p.image.url.startsWith('/images/')&&!safeUrl(p.image.url))problems.push('이미지 주소는 HTTPS 주소여야 합니다.');
 for(const [i,o] of p.offers.entries()){
 if(!o.seller?.trim())problems.push(`${i+1}번째 판매처 이름을 입력해 주세요.`);
 if(!Number.isSafeInteger(o.price)||o.price<0)problems.push(`${i+1}번째 가격은 0 이상의 정수여야 합니다.`);
 if(o.shipping!==null&&(!Number.isSafeInteger(o.shipping)||o.shipping<0))problems.push(`${i+1}번째 배송비는 0 이상의 정수 또는 미확인이어야 합니다.`);
 if(o.url&&!safeUrl(o.url))problems.push(`${i+1}번째 상품 링크는 HTTPS 주소여야 합니다.`);
 if(!['actual','example'].includes(o.kind)||!['available','soldout'].includes(o.status))problems.push(`${i+1}번째 판매 상태를 확인해 주세요.`);
 }return problems;
}
export const csvHeaders=['상품ID','상품명','브랜드','카테고리','설명','용량','수량','바코드','이미지주소','사진종류','공개상태','판매처명','상품가격','배송비','판매상태','가격종류','확인일시','상품링크','배송조건'];
const escapeCell=(value:unknown)=>{let s=String(value??'');if(/^[\s]*[=+@\-\t\r]/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
export function toCSV(items:ShopProduct[]){const lines=[csvHeaders.map(escapeCell).join(',')];for(const p of items){for(const o of p.offers.length?p.offers:[null]){lines.push([p.id,p.name,p.brand,p.category,p.description,p.unit,p.quantity,p.barcode,p.image?.url,p.image?.status,p.hidden?'비공개':'공개',o?.seller,o?.price,o?.shipping,o?.status==='soldout'?'품절':o?'판매중':'',o?.kind==='example'?'가상예시':o?'실제확인가격':'',o?.checkedAt,o?.url,o?.shippingNote].map(escapeCell).join(','))}}return '\uFEFF'+lines.join('\r\n')+'\r\n'}
export function parseCSV(text:string){const rows:string[][]=[];let row:string[]=[],v='',q=false;const input=text.replace(/^\uFEFF/,'');for(let i=0;i<input.length;i++){const c=input[i];if(q){if(c==='"'&&input[i+1]==='"'){v+='"';i++}else if(c==='"')q=false;else v+=c}else if(c==='"'&&v==='')q=true;else if(c===','){row.push(v);v=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&input[i+1]==='\n')i++;row.push(v);if(row.some(x=>x.trim()))rows.push(row);row=[];v=''}else v+=c}if(q)throw new Error('CSV 따옴표가 닫히지 않았습니다.');if(v||row.length){row.push(v);rows.push(row)}return rows}
export function fromCSV(text:string,existing:ShopProduct[]){
 const rows=parseCSV(text);if(rows.length<2)throw new Error('CSV에 상품 데이터가 없습니다.');const hdr=rows[0].map(x=>x.trim());if(!hdr.includes('상품ID')||!hdr.includes('상품명'))throw new Error('상품ID와 상품명 열이 필요합니다.');
 const lookup=new Map(existing.map(p=>[p.id,p]));const changes=new Map<string,ShopProduct>();const errors:string[]=[];
 for(let i=1;i<rows.length;i++){const row=rows[i],get=(key:string)=>{const k=hdr.indexOf(key);return k<0?'':(row[k]||'').trim()};const id=get('상품ID'),name=get('상품명');if(!/^[A-Za-z0-9_-]{1,80}$/.test(id)||!name){errors.push(`${i+1}행: 상품ID와 상품명을 확인해 주세요.`);continue}
 const original=changes.get(id)||lookup.get(id);const p:ShopProduct=original?structuredClone(original):{id,name,category:'기타',source:{name:'관리자 등록',url:''},offers:[],priceStatus:'unverified'};
 const fields:[keyof ShopProduct,string][]=[['name','상품명'],['brand','브랜드'],['category','카테고리'],['description','설명'],['unit','용량'],['quantity','수량'],['barcode','바코드']];for(const [key,col] of fields){const v=get(col);if(v)(p as any)[key]=v}
 if(get('공개상태')){if(!['공개','비공개'].includes(get('공개상태')))errors.push(`${i+1}행: 공개상태는 공개 또는 비공개여야 합니다.`);p.hidden=get('공개상태')==='비공개'}
 const imageUrl=get('이미지주소'), imageKind=get('사진종류');if(imageUrl){if(!safeUrl(imageUrl)&&!imageUrl.startsWith('/images/'))errors.push(`${i+1}행: 이미지 주소를 확인해 주세요.`);else p.image={url:imageUrl,status:imageKind==='illustration'?'illustration':'actual',description:imageKind==='illustration'?'AI 생성 연출 이미지':'관리자 등록 이미지'}}
 const seller=get('판매처명'),priceStr=get('상품가격'),shipStr=get('배송비'),url=get('상품링크');if(seller){if(!/^\d+$/.test(priceStr)||shipStr&&!/^\d+$/.test(shipStr)){errors.push(`${i+1}행: 가격 및 배송비는 0 이상의 숫자여야 합니다.`);continue}if(!['','판매중','품절'].includes(get('판매상태'))||!['','가상예시','실제확인가격'].includes(get('가격종류'))){errors.push(`${i+1}행: 판매상태 또는 가격종류를 확인해 주세요.`);continue}const offer:ShopOffer={seller,price:Number(priceStr),shipping:shipStr===''?null:Number(shipStr),url,status:get('판매상태')==='품절'?'soldout':'available',kind:get('가격종류')==='가상예시'?'example':'actual',checkedAt:get('확인일시'),shippingNote:get('배송조건')};const index=p.offers.findIndex(o=>o.seller===seller&&o.url===url);if(index>=0)p.offers[index]=offer;else p.offers.push(offer)}
 const problems=validProduct(p);if(problems.length){errors.push(`${i+1}행: ${problems.join(' ')}`);continue}changes.set(id,p);
 }return {items:[...changes.values()],errors,total:rows.length-1};
}
