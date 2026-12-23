import {type ShopProduct,validProduct,safeUrl} from './downshop-data';
import {SHOP_PRESET_FIELDS} from './shop-presets';
export type ShopArgs={shopQuery?:string;shopAction?:string;shopField?:string;shopValue?:string;shopSeller?:string;shopPrice?:number;shopOldPrice?:number;shopKind?:string;shopUrl?:string;shopShipping?:number};
const norm=(s:string)=>s.toLowerCase().replace(/\s+/g,'');
const contains=(message:string,value:string)=>!!value&&norm(message).includes(norm(value));
const money=(msg:string,n:number)=>[...msg.matchAll(/\d[\d,]*/g)].some(m=>Number(m[0].replace(/,/g,''))===n);
export const shopWriteIntent=(message:string)=>!/(블로그|기사|원고|콘텐츠|하지\s*마|하지\s*말|방법|어떻게|가능|수정하지|가정|예를\s*들어)/.test(message)&&/수정|변경|바꿔|등록|추가|비공개|숨겨|공개해|품절|삭제|정리|복원|고쳐|내려|올려/.test(message)&&/다운샵|상품|가격|배송비|판매처|품절|햇반|ds-|milo-test-/.test(message);
export function reconcileShopArgs(args:ShopArgs,message:string,items:ShopProduct[]=[]):ShopArgs{
 const result={...args};
 const id=message.match(/(?:상품\s*ID\s*)?\b(?:ds-|milo-test-)[a-zA-Z0-9_-]+/i)?.[0]?.replace(/^상품\s*ID\s*/i,'');
 if(id)result.shopQuery=id;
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
 if(prices&&/가격/.test(message)&&/수정|변경|바꿔|고쳐/.test(message)&&!/배송비/.test(message)){
 result.shopAction='price';result.shopOldPrice=Number(prices[1].replace(/,/g,''));result.shopPrice=Number(prices[2].replace(/,/g,''));
 }
 else if(/가격/.test(message)&&/수정|변경|바꿔|고쳐/.test(message)&&!/배송비|등록|추가/.test(message)){
 const amount=message.match(/([\d,]+)\s*원\s*(?:으로|로)?\s*(?:수정|변경|바꿔|고쳐)/);if(amount){result.shopAction='price';result.shopPrice=Number(amount[1].replace(/,/g,''));}
 }
 if(result.shopAction==='price'&&result.shopQuery){const p=items.find(x=>norm(x.id)===norm(result.shopQuery!)||norm(x.name)===norm(result.shopQuery!));const sellers=p?.offers.filter(o=>contains(message,o.seller));if(sellers?.length===1)result.shopSeller=sellers[0].seller;}
 return result;
}
export function prepareShopChange(items:ShopProduct[],args:ShopArgs,message:string){
 if(SHOP_PRESET_FIELDS.test(message))throw Error('예시 명령의 대괄호를 실제 상품 정보로 바꾼 뒤 전송하세요.');
 args=reconcileShopArgs(args,message,items);
 if(!shopWriteIntent(message))throw Error('명확한 상품 수정 지시가 필요합니다. DB를 변경하지 않았습니다.');
 const query=args.shopQuery?.trim()||'';
 if(!contains(message,query))throw Error('상품명 또는 상품 ID를 정확하게 알려주세요.');
 const exact=items.filter(p=>norm(p.id)===norm(query)||norm(p.name)===norm(query));
 const matches=exact.length?exact:items.filter(p=>norm(p.name).includes(norm(query)));
 const action=args.shopAction;
 if(action==='create'){
  if(matches.length)throw Error('동일 상품이 이미 있습니다. 기존 상품의 정확한 ID를 알려주세요.');
  const test=/^milo-test-[a-z0-9-]+$/.test(query)&&/테스트/.test(message)&&/비공개/.test(message);
  if(!args.shopValue||!contains(message,args.shopValue)||!(/^[a-zA-Z0-9_-]{1,80}$/.test(query)&&/비공개/.test(message)))throw Error('신규 상품의 고유 ID, 상품명 및 비공개 등록을 명확히 지정해 주세요.');
  const p:ShopProduct={id:query,name:args.shopValue,category:'기타',source:{name:test?'마일로 QA 테스트':'관리자 등록',url:''},hidden:true,offers:[],priceStatus:'unverified'};
  if(/가격/.test(message)&&args.shopPrice===undefined)throw Error('지정한 가격을 해석하지 못했습니다. 상품을 생성하지 않았습니다.');
  if(args.shopPrice!==undefined){if(!/예시|가상/.test(message)||!money(message,args.shopPrice)||!args.shopSeller||!contains(message,args.shopSeller))throw Error('테스트 예시 가격과 판매처를 명시해 주세요.');p.offers=[{seller:args.shopSeller,price:args.shopPrice,shipping:null,url:'',status:'available',kind:'example',checkedAt:''}]}
  const errors=validProduct(p);if(errors.length)throw Error(errors.join(' '));
  return {before:null,after:p,detail:'비공개 상품 신규 등록'};
 }
 if(matches.length!==1)throw Error(matches.length?'상품이 여러 개입니다. 정확한 상품 ID를 지정하세요: '+matches.slice(0,10).map(p=>p.name+' ('+p.id+')').join(', '):'등록된 상품을 찾지 못했습니다. 정확한 상품명 또는 ID를 알려주세요.');
 const before=matches[0],after=structuredClone(before);
 let detail='';
 if(action==='price'||action==='shipping'||action==='stock'){
  let offers=after.offers.map((o,i)=>({o,i}));
  if(args.shopSeller){if(!contains(message,args.shopSeller))throw Error('판매처를 명확히 지정해 주세요.');offers=offers.filter(({o})=>norm(o.seller)===norm(args.shopSeller!))}
  if(args.shopOldPrice!==undefined){if(!money(message,args.shopOldPrice))throw Error('기존 가격 확인 필요');offers=offers.filter(({o})=>o.price===args.shopOldPrice)}
  if(/예시|가상/.test(message))offers=offers.filter(({o})=>o.kind==='example');else offers=offers.filter(({o})=>o.kind==='actual');
  if(offers.length===0&&!after.offers.some(o=>o.kind===(/예시|가상/.test(message)?'example':'actual')))throw Error('등록된 가격이 없습니다. 가격 신규 등록 예시에서 상품 ID·판매처명·가격·링크를 입력해 주세요.');
  if(offers.length!==1)throw Error('판매처 및 실제/예시 가격을 정확하게 지정해 주세요. 일치하는 판매처: '+(after.offers.map(o=>o.seller+' '+o.price+'원 ('+(o.kind==='example'?'예시':'실제')+')').join(', ')||'없음'));
  const {o}=offers[0];
  if(action==='stock'){if(!/품절|판매중|판매\s*중|재입고/.test(message))throw Error('판매 상태를 지정하세요.');const status=/품절/.test(message)?'soldout':'available';detail=o.seller+' 판매 상태 '+o.status+' → '+status;o.status=status;o.checkedAt='';}
  else {const n=action==='price'?args.shopPrice:args.shopShipping;if(n===undefined||!Number.isSafeInteger(n)||n<0||!money(message,n))throw Error('변경할 금액을 숫자로 명시해 주세요.');const field=action==='price'?'price':'shipping';detail=o.seller+' '+(o.kind==='example'?'예시':'실제 등록')+' '+(field==='price'?'가격':'배송비')+' '+(o[field]??'미확인')+' → '+n+'원';o[field]=n;o.checkedAt='';}
 }else if(action==='addOffer'){
  const seller=args.shopSeller,price=args.shopPrice,url=args.shopUrl||'',example=/예시|가상/.test(message);
  if(!seller||!contains(message,seller)||price===undefined||!money(message,price)||(!example&&(!safeUrl(url)||!message.includes(url))))throw Error('판매처명, 가격, 실제 상품 HTTPS 링크를 함께 입력해 주세요. 예시 가격은 예시라고 명시하세요.');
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
 }else throw Error('가격·배송비·품절·판매처·상품 정보·공개 상태 수정 중 하나를 요청해 주세요. CSV 및 사진 변경은 마일로 상품 관리 메뉴를 이용하세요.');
 const errors=validProduct(after);if(errors.length)throw Error(errors.join(' '));
 return {before,after,detail};
}
