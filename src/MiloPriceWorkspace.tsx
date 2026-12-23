import React,{useEffect,useMemo,useState} from 'react';
import {loadAdminProducts,saveVerifiedProduct} from './lib/downshop-store';
import {prepareShopChange,searchShopProducts} from './lib/shop-command';
import {type ShopProduct,safeUrl} from './lib/downshop-data';
export type PriceWorkspaceRequest={mode:'register'|'edit'|'search';ids?:string[];selected?:string;notice?:string};
const input='w-full min-w-0 rounded-lg border border-neutral-200 px-3 py-2.5 text-sm focus:outline-none focus:border-[#243d30]';
const button='border border-neutral-200 rounded-lg px-3 py-2 text-xs font-medium hover:bg-neutral-50 disabled:opacity-50';
export default function MiloPriceWorkspace({request,revision,onSaved,onClose}:{request:PriceWorkspaceRequest;revision:number;onSaved:()=>void;onClose:()=>void}){
 const [items,setItems]=useState<ShopProduct[]>([]),[query,setQuery]=useState(''),[selected,setSelected]=useState(request.selected||''),[mode,setMode]=useState(request.mode),[filter,setFilter]=useState(request.ids?.length?true:false),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(request.notice||''),[seller,setSeller]=useState(''),[price,setPrice]=useState(''),[url,setUrl]=useState(''),[kind,setKind]=useState<'actual'|'example'>('actual'),[offerIndex,setOfferIndex]=useState(''),[preview,setPreview]=useState(false);
 useEffect(()=>{let live=true;setLoaded(false);loadAdminProducts().then(v=>{if(live){setItems(v);setLoaded(true)}}).catch(e=>{if(live)setError(e.message)});return()=>{live=false}},[revision]);
 const list=useMemo(()=>searchShopProducts(filter?items.filter(p=>request.ids?.includes(p.id)):items,query),[items,query,filter,request.ids]);
 const product=items.find(p=>p.id===selected);
 const offer=product?.offers[Number(offerIndex)];
 const chosenOffer=offerIndex!==''?offer:undefined;
 const clear=()=>{setSeller('');setPrice('');setUrl('');setKind('actual');setOfferIndex('');setPreview(false);setError('')};
 const pick=(p:ShopProduct)=>{setSelected(p.id);clear();setNotice('');if(mode==='edit'&&!p.offers.length)setMode('register')};
 const changeMode=(m:'register'|'edit'|'search')=>{setMode(m);clear();setNotice('')};
 const amount=Number(price);
 async function submit(){
  if(!product||busy)return;setError('');
  if(!price.trim()||!/^\d+$/.test(price)||!Number.isSafeInteger(amount)||amount<0){setError('가격을 0 이상의 정수로 입력해 주세요.');return}
  if(mode==='register'&&(!seller.trim()||(kind==='actual'&&!safeUrl(url.trim())))){setError('판매처명과 실제 상품 HTTPS 링크를 입력해 주세요.');return}
  if(mode==='edit'&&!chosenOffer){setError('수정할 판매처를 선택하세요.');return}
  if(!preview){setPreview(true);return}
  setBusy(true);
  try{
   const msg=mode==='register'?`상품 ID ${product.id} 판매처 ${seller.trim()}, ${kind==='actual'?'실제':'예시'} 가격 ${amount}원, 상품 링크 ${url.trim()} 등록해줘.`:`상품 ID ${product.id} 판매처 ${chosenOffer!.seller}, ${chosenOffer!.kind==='actual'?'실제':'예시'} 가격 ${chosenOffer!.price}원에서 ${amount}원으로 수정해줘.`;
   const args=mode==='register'?{shopQuery:product.id,shopAction:'addOffer',shopSeller:seller.trim(),shopPrice:amount,shopUrl:url.trim()}:{shopQuery:product.id,shopAction:'price',shopSeller:chosenOffer!.seller,shopOldPrice:chosenOffer!.price,shopPrice:amount};
   const change=prepareShopChange(items,args,msg);const saved=await saveVerifiedProduct(change.after);
   setItems(old=>old.map(p=>p.id===saved.id?saved:p));clear();setNotice('실제 DB 저장 및 재조회 완료 · '+change.detail);onSaved();
  }catch(e:any){setError(e.message||'저장 실패');setPreview(false)}finally{setBusy(false)}
 }
 return <section id="milo-price-workspace" aria-label="다운샵 상품 가격 작업창" className="space-y-4 text-sm min-w-0">
  <div className="flex items-center justify-between gap-2"><h4 className="font-bold text-[#243d30] text-lg">다운샵 상품 가격 관리</h4><button disabled={busy} className={button} onClick={onClose}>원고 작업창 돌아가기</button></div>
  <div className="grid grid-cols-3 gap-2">{(['search','register','edit'] as const).map(m=><button disabled={busy} key={m} aria-pressed={m===mode} className={button+(m===mode?' bg-[#243d30] text-white hover:bg-[#243d30]':'')} onClick={()=>changeMode(m)}>{m==='search'?'상품 검색':m==='register'?'가격 신규 등록':'기존 가격 수정'}</button>)}</div>
  {notice&&<p role="status" className="rounded-lg bg-emerald-50 text-emerald-900 p-3 break-words">{notice}</p>}
  {error&&<p role="alert" className="rounded-lg bg-rose-50 text-rose-800 p-3 break-words">{error}</p>}
  <label className="block text-xs font-semibold">상품 검색<input aria-label="가격 관리 상품 검색" disabled={busy} className={input+' mt-1'} placeholder="예: 햇반 작은공기, 신라면" value={query} onChange={e=>{setQuery(e.target.value);setFilter(false)}}/></label>
  {filter&&<button className={button} disabled={busy} onClick={()=>setFilter(false)}>전체 상품 보기</button>}
  {!loaded?<p>상품 DB 조회 중…</p>:<><p className="text-xs text-neutral-500">검색 결과 {list.length}개 · 정확한 상품을 선택하세요.</p><div className="max-h-52 overflow-y-auto space-y-1 border border-neutral-100 rounded-lg p-1">{list.map(p=><button disabled={busy} key={p.id} onClick={()=>pick(p)} aria-pressed={selected===p.id} className={'w-full text-left rounded-lg px-3 py-2 text-xs break-words '+(selected===p.id?'bg-[#e4eee5]':'hover:bg-neutral-50')}><strong>{p.name}</strong><span className="block text-neutral-500">{p.id} · {p.category} · 판매처 {p.offers.length}개{p.hidden?' · 비공개':''}</span></button>)}{!list.length&&<p className="p-3">일치하는 상품이 없습니다.</p>}</div></>}
  {product&&<div className="rounded-xl border border-neutral-200 p-4 space-y-3">
   <h5 className="font-bold break-words">{product.name}</h5><p className="text-xs text-neutral-500">{product.id} · {product.hidden?'비공개':'공개'} · 등록된 판매처 {product.offers.length}개</p>
   {product.offers.length?product.offers.map((o,i)=><div key={i} className="flex justify-between gap-3 text-xs border-b border-neutral-100 pb-2"><span className="break-all">{o.seller} · {o.kind==='example'?'가상 예시':'관리자 등록'}</span><strong className="shrink-0">{o.price.toLocaleString('ko-KR')}원</strong></div>):<p className="text-amber-800 text-xs">가격 미등록 · 신규 등록이 필요합니다.</p>}
   {mode==='search'?<div className="flex gap-2"><button className={button} onClick={()=>changeMode('register')}>가격 등록하기</button><button className={button} disabled={!product.offers.length} onClick={()=>changeMode('edit')}>가격 수정하기</button></div>:mode==='edit'&&!product.offers.length?<button className={button} onClick={()=>changeMode('register')}>신규 등록으로 이동</button>:<form className="space-y-3" onSubmit={e=>{e.preventDefault();void submit()}}>
    {mode==='register'?<><label className="block text-xs">판매처명<input className={input+' mt-1'} value={seller} disabled={busy} onChange={e=>{setSeller(e.target.value);setPreview(false)}} placeholder="실제 판매처명"/></label><label className="block text-xs">가격 구분<select className={input+' mt-1'} value={kind} disabled={busy} onChange={e=>{setKind(e.target.value as 'actual'|'example');setPreview(false)}}><option value="actual">관리자 등록 실제 가격</option><option value="example">가상 예시 (공개 비교 제외)</option></select></label><label className="block text-xs">상품 링크<input className={input+' mt-1'} value={url} disabled={busy} onChange={e=>{setUrl(e.target.value);setPreview(false)}} placeholder="https://..."/></label></>:<label className="block text-xs">수정할 판매처<select className={input+' mt-1'} value={offerIndex} disabled={busy} onChange={e=>{setOfferIndex(e.target.value);setPrice(e.target.value===''?'':String(product.offers[Number(e.target.value)].price));setPreview(false)}}><option value="">판매처 선택</option>{product.offers.map((o,i)=><option key={i} value={i}>{o.seller} · {o.price.toLocaleString()}원 ({o.kind==='example'?'예시':o.shippingNote?.startsWith('검색 참고 ·')?'검색 참고':'실제'})</option>)}</select></label>}
    <label className="block text-xs">{mode==='edit'?'새 가격 (원)':'판매 가격 (원)'}<input className={input+' mt-1'} type="number" min="0" step="1" value={price} disabled={busy} onChange={e=>{setPrice(e.target.value);setPreview(false)}} placeholder="금액 입력"/></label>
    {preview&&<p className="p-3 rounded-lg bg-amber-50 text-amber-900 text-xs break-words">저장 대상: {product.name} · {mode==='register'?seller:chosenOffer?.seller} · {chosenOffer&&mode==='edit'?chosenOffer.price.toLocaleString()+'원 → ':''}{amount.toLocaleString()}원. 저장 후 확인 시각은 미검증으로 처리합니다.</p>}
    <button type="submit" disabled={busy} className="w-full rounded-lg p-3 font-semibold text-white bg-[#243d30] disabled:opacity-50">{busy?'DB 저장 및 확인 중…':preview?'확정 · DB 저장':'변경 내용 확인'}</button>
   </form>}
  </div>}
 </section>
}
