import {type ShopProduct,validProduct,safeUrl} from './downshop-data';
import {SHOP_PRESET_FIELDS} from './shop-presets';
export type ShopArgs={shopQuery?:string;shopAction?:string;shopField?:string;shopValue?:string;shopSeller?:string;shopPrice?:number;shopOldPrice?:number;shopKind?:string;shopUrl?:string;shopShipping?:number};
const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
const contains=(message:string,value:string)=>!!value&&norm(message).includes(norm(value));
const money=(msg:string,n:number)=>[...msg.matchAll(/\d[\d,]*/g)].some(m=>Number(m[0].replace(/,/g,''))===n);
export const shopWriteIntent=(message:string)=>!/(블로그|기사|원고|콘텐츠|하지\s*마|하지\s*말|방법|어떻게|가능|수정하지|가정|예를\s*들어)/.test(message)&&/수정|변경|바꿔|등록해|등록하세요|등록\s*$|추가해|추가\s*$|비공개|숨겨|공개해|품절|삭제|정리|복원|고쳐|내려|올려/.test(message)&&/다운샵|상품|가격|배송비|판매처|품절|햇반|ds-|milo-test-|\d[\d,]*\s*원/.test(message)&&!(/(?:알려|보여|찾아|조회|검색)(?:줘|주세요|해줘|해 주세요)?[.!?？\s]*$/.test(message)&&!/(수정|변경|바꿔|등록해|추가해|고쳐)/.test(message));
export function searchShopProducts(items:ShopProduct[],query:string){const q=norm(query.trim());if(!q)return items;return items.filter(p=>norm(p.id).includes(q)||norm(p.name).includes(q));}
export function resolveShopProducts(items:ShopProduct[],message:string,query=''){
 const ids=[...new Set((message.match(/\b(?:ds-|milo-test-)[a-zA-Z0-9_-]+/gi)||[]).map(norm))];
 if(ids.length)return items.filter(p=>ids.includes(norm(p.id)));
 // A full explicitly typed product name beats a shorter overlapping name.
 const named=items.filter(p=>contains(message,p.name));
 if(named.length){return named.filter(p=>!named.some(other=>norm(other.name)!==norm(p.name)&&norm(other.name).includes(norm(p.name))));}
 if(query&&contains(message,query))return searchShopProducts(items,query);
 // Recover a partial product name directly from the administrator's text.
 const tokens=message.match(/[\p{L}\p{N}]+/gu)||[];
 const excluded=/^(?:다운샵|상품|가격|실제|등록|수정|변경|판매처|검색|찾아줘|찾아|알려줘|보여줘|조회|기존|신규|원|예시|가상|테스트|으로|에서|해줘|해|해주세요)$/;
 const meaningful=tokens.filter(t=>t.length>=2&&!excluded.test(t)&&!/^\d+$/.test(t));
 const candidateTokens=meaningful.filter(t=>items.some(p=>contains(p.name,t)));
 if(!candidateTokens.length)return [];
 return items.filter(p=>candidateTokens.every(t=>contains(p.name,t)));
}
export function shopSearchIntent(message:string){return !shopWriteIntent(message)&&!/(블로그|기사|원고|콘텐츠|전체|현황|누락|미등록|보고서)/.test(message)&&/검색|찾아|조회|알려|보여|확인/.test(message)&&/상품|가격|판매처|다운샵|햇반|ds-|milo-test-/.test(message);}
export class ShopSelectionError extends Error{constructor(message:string,public candidates:ShopProduct[],public mode:'register'|'edit'|'search'='search'){super(message);}}
export function reconcileShopArgs(args:ShopArgs,message:string,items:ShopProduct[]=[]):ShopArgs{
 const result={...args};
 const id=message.match(/(?:상품\s*ID\s*)?\b(?:ds-|milo-test-)[a-zA-Z0-9_-]+/i)?.[0]?.replace(/^상품\s*ID\s*/i,'');
 if(id)result.shopQuery=id;
 else if(items.length){const found=resolveShopProducts(items,message,result.shopQuery);if(found.length===1&&contains(message,found[0].name))result.shopQuery=found[0].name;}
 if(id&&/^milo-test-/.test(id)&&/테스트/.test(message)&&/삭제|정리/.test(message)){result.shopAction='cleanup';return result;}
 const labelledSeller=message.match(/판매처\s*[:：]?\s*([^,，\n]+?)\s*[,，]\s*(?:실제|예시|가상)?\s*가격/)?.[1]?.trim();
 const sellerText=labelledSeller||message.match(/판매처\s*[:：]?\s*([\p{L}\p{N}_-]+?)(?:을|를)?(?=\s|[,，])/u)?.[1];
 const explicitPrice=message.match(/(?:예시|가상|실제)?\s*가격\s*[:：]?\s*([\d,]+)\s*원/);
 if(sellerText&&explicitPrice&&/판매처[\s\S]*?(?:추가|등록)/.test(message)&&!(/신규\s*상품|상품명.*비공개\s*등록/.test(message))){
  result.shopAction='addOffer';result.shopSeller=sellerText;result.shopPrice=Number(explicitPrice[1].replace(/,/g,''));
  const url=message.match(/https:\/\/[^\s,，]+/)?.[0];if(url)result.shopUrl=url;
 }
 if(/상품명.*비공개\s*등록/.test(message)&&id){
  const name=message.match(/상품명\s*[:：]?\s*([^,，]+?)(?=[,，]|\s+판매처|\s+비공개)/)?.[1]?.trim();
  if(name){result.shopAction='create';result.shopValue=name;}
  if(sellerText)result.shopSeller=sellerText;
  if(explicitPrice)result.shopPrice=Number(explicitPrice[1].replace(/,/g,''));
 }
 const prices=message.match(/([\d,]+)\s*원?\s*(?:에서|→|->)\s*([\d,]+)\s*원/);
 if(prices&&/가격|상품|햇반|원/.test(message)&&/수정|변경|바꿔|고쳐/.test(message)&&!/배송비/.test(message)){
 result.shopAction='price';result.shopOldPrice=Number(prices[1].replace(/,/g,''));result.shopPrice=Number(prices[2].replace(/,/g,''));
 }
 else if(/가격|상품|햇반|\d[\d,]*\s*원/.test(message)&&/수정|변경|바꿔|고쳐/.test(message)&&!/배송비|등록|추가/.test(message)){
 const amount=message.match(/([\d,]+)\s*원\s*(?:으로|로)?\s*(?:수정|변경|바꿔|고쳐)/);if(amount){result.shopAction='price';result.shopPrice=Number(amount[1].replace(/,/g,''));}
 }
 if(result.shopAction==='price'){const matches=resolveShopProducts(items,message,result.shopQuery);const p=matches.length===1?matches[0]:undefined;const sellers=p?.offers.filter(o=>contains(message,o.seller));if(sellers?.length===1)result.shopSeller=sellers[0].seller;}
 return result;
}
export function prepareShopChange(items:ShopProduct[],args:ShopArgs,message:string){
 if(SHOP_PRESET_FIELDS.test(message))throw Error('예시 명령의 대괄호를 실제 상품 정보로 바꾼 뒤 전송하세요.');
 args=reconcileShopArgs(args,message,items);
 if(!shopWriteIntent(message))throw Error('명확한 상품 수정 지시가 필요합니다. DB를 변경하지 않았습니다.');
 const query=args.shopQuery?.trim()||'';
 const action=args.shopAction;
 const matches=resolveShopProducts(items,message,query);
 if(action==='create'){
  if(matches.length)throw Error('동일 상품이 이미 있습니다. 기존 상품의 정확한 ID를 알려주세요.');
  const test=/^milo-test-[a-z0-9-]+$/.test(query)&&/테스트/.test(message)&&/비공개/.test(message);
  if(!contains(message,query)||!args.shopValue||!contains(message,args.shopValue)||!(/^[a-zA-Z0-9_-]{1,80}$/.test(query)&&/비공개/.test(message)))throw Error('신규 상품의 고유 ID, 상품명 및 비공개 등록을 명확히 지정해 주세요.');
  const p:ShopProduct={id:query,name:args.shopValue,category:'기타',source:{name:test?'마일로 QA 테스트':'관리자 등록',url:''},hidden:true,offers:[],priceStatus:'unverified'};
  if(/가격/.test(message)&&args.shopPrice===undefined)throw Error('지정한 가격을 해석하지 못했습니다. 상품을 생성하지 않았습니다.');
  if(args.shopPrice!==undefined){if(!/예시|가상/.test(message)||!money(message,args.shopPrice)||!args.shopSeller||!contains(message,args.shopSeller))throw Error('테스트 예시 가격과 판매처를 명시해 주세요.');p.offers=[{seller:args.shopSeller,price:args.shopPrice,shipping:null,url:'',status:'available',kind:'example',checkedAt:''}]}
  const errors=validProduct(p);if(errors.length)throw Error(errors.join(' '));
  return {before:null,after:p,detail:'비공개 상품 신규 등록'};
 }
 if(new Set((message.match(/\b(?:ds-|milo-test-)[a-zA-Z0-9_-]+/gi)||[]).map(norm)).size>1)throw new ShopSelectionError('한 번에 한 상품만 수정할 수 있습니다. 오른쪽에서 상품을 선택하세요.',matches,'search');
 if(matches.length!==1)throw new ShopSelectionError(matches.length?'상품이 여러 개입니다. 오른쪽 작업창에서 정확한 상품을 선택하세요: '+matches.slice(0,10).map(p=>p.name+' ('+p.id+')').join(', '):'등록된 상품을 찾지 못했습니다. 오른쪽에서 상품명으로 검색하세요.',matches,action==='addOffer'?'register':action==='price'?'edit':'search');
 const before=matches[0],after=structuredClone(before);
 let detail='';
 if(action==='price'||action==='shipping'||action==='stock'){
  let offers=after.offers.map((o,i)=>({o,i}));
  if(args.shopSeller){if(!contains(message,args.shopSeller))throw Error('판매처를 명확히 지정해 주세요.');offers=offers.filter(({o})=>norm(o.seller)===norm(args.shopSeller!))}
  if(args.shopOldPrice!==undefined){if(!money(message,args.shopOldPrice))throw Error('기존 가격 확인 필요');offers=offers.filter(({o})=>o.price===args.shopOldPrice)}
  if(/예시|가상/.test(message))offers=offers.filter(({o})=>o.kind==='example');else offers=offers.filter(({o})=>o.kind==='actual');
  if(offers.length===0&&!after.offers.some(o=>o.kind===(/예시|가상/.test(message)?'example':'actual')))throw new ShopSelectionError('등록된 가격이 없습니다. 오른쪽 가격 신규 등록에서 판매처명·가격·링크를 입력해 주세요.',[before],'register');
  if(offers.length!==1)throw new ShopSelectionError('판매처 및 실제/예시 가격을 정확하게 지정해 주세요. 일치하는 판매처: '+(after.offers.map(o=>o.seller+' '+o.price+'원 ('+(o.kind==='example'?'예시':'실제')+')').join(', ')||'없음'),[before],'edit');
  const {o}=offers[0];
  if(action==='stock'){if(!/품절|판매중|판매\s*중|재입고/.test(message))throw Error('판매 상태를 지정하세요.');const status=/품절/.test(message)?'soldout':'available';detail=o.seller+' 판매 상태 '+o.status+' → '+status;o.status=status;o.checkedAt='';}
  else {const n=action==='price'?args.shopPrice:args.shopShipping;if(n===undefined||!Number.isSafeInteger(n)||n<0||!money(message,n))throw Error('변경할 금액을 숫자로 명시해 주세요.');const field=action==='price'?'price':'shipping';detail=o.seller+' '+(o.kind==='example'?'예시':'실제 등록')+' '+(field==='price'?'가격':'배송비')+' '+(o[field]??'미확인')+' → '+n+'원';o[field]=n;o.checkedAt='';}
 }else if(action==='addOffer'){
  const seller=args.shopSeller,price=args.shopPrice,url=args.shopUrl||'',example=/예시|가상/.test(message);
  if(!seller||!contains(message,seller)||price===undefined||!money(message,price)||(!example&&(!safeUrl(url)||!message.includes(url))))throw new ShopSelectionError('판매처명, 가격, 실제 상품 HTTPS 링크를 함께 입력해 주세요. 예시 가격은 예시라고 명시하세요.',[before],'register');
  if(after.offers.some(o=>norm(o.seller)===norm(seller)))throw Error('이미 등록된 판매처입니다. 기존 가격 수정으로 요청하세요.');
  after.offers.push({seller,price,shipping:null,url,status:'available',kind:example?'example':'actual',checkedAt:''});detail=seller+' 판매처 '+price+'원 등록 (확인일 미검증)';
 }else if(action==='visibility'){
  if(!/비공개|숨겨|공개해|공개로/.test(message))throw Error('공개/비공개 상태를 명시하세요.');
  after.hidden=/비공개|숨겨/.test(message);detail='공개 상태 → '+(after.hidden?'비공개':'공개');
 }else if(action==='field'){
  const field=args.shopField as 'name'|'brand'|'category'|'description'|'unit'|'quantity'|'barcode';
  const value=args.shopValue?.trim()||'';
  const labels={name:'상품명',brand:'브랜드',category:'카테고리',description:'설명',unit:'용량',quantity:'수량',barcode:'바코드'};
  if(!(field in labels)||!contains(message,value)||!message.includes(labels[field]))throw Error('수정할 필드와 새 값을 명확히 입력해 주세요.');
  detail=labels[field]+': '+(after[field]||'미등록')+' → '+value;after[field]=value;
 }else if(/가격/.test(message))throw new ShopSelectionError('오른쪽에서 판매처와 가격을 지정하세요.',[before],/등록|추가/.test(message)?'register':'edit');
 else throw Error('가격·배송비·품절·판매처·상품 정보·공개 상태 수정 중 하나를 요청해 주세요. CSV 및 사진 변경은 마일로 상품 관리 메뉴를 이용하세요.');
 const errors=validProduct(after);if(errors.length)throw Error(errors.join(' '));
 return {before,after,detail};
}
