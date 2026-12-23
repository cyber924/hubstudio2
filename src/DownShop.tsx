import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Search, ShoppingBag } from 'lucide-react';
import './downshop.css';
import {sampleComparisons} from './downshopExamples';
import {auth} from './lib/firebase';
import {onAuthStateChanged} from 'firebase/auth';
import {safeUrl,eligibleOffers,researchOffers,isResearchOffer,type ShopProduct} from './lib/downshop-data';
import {displayShopImage} from './lib/downshop-category';

type Offer = {seller:string; price:number; shipping:number|null; url?:string};
type Item = ShopProduct;
type Catalog = {schemaVersion:string; items:Item[]};
const cats=['전체','즉석밥','면·라면','간편식','죽','떡','생활용품','기타'];
const naver=(name:string)=>`https://search.shopping.naver.com/search/all?query=${encodeURIComponent(name)}`;

function ProductImage({item,large=false}:{item:Item;large?:boolean}){
 const [failed,setFailed]=useState<string[]>([]);
 useEffect(()=>setFailed([]),[item.id,item.image?.url,item.category]);
 const display=displayShopImage(item,failed),src=display?.url;
 return <div className={'ds-visual ds-product-image'+(large?' ds-large':'')}>{src?<><img src={src} alt={display?.status==='illustration'?`${item.category} AI 연출 이미지, 실제 상품 사진 아님`:`${item.name} 상품 사진`} loading={large?'eager':'lazy'} decoding="async" onError={()=>setFailed(prev=>[...prev,src])}/>{display?.status==='illustration'&&<span className="ds-image-badge" title="실제 상품 사진이 아닌 AI 연출 이미지">AI 연출 이미지</span>}</>:<><ShoppingBag size={large?52:30} strokeWidth={1.2}/><span className="ds-image-pending">상품 이미지 준비 중</span></>}</div>;
}

const sortOffers=(offers:Offer[])=>[...offers].sort((a,b)=>(a.shipping===null?Infinity:a.price+a.shipping)-(b.shipping===null?Infinity:b.price+b.shipping));

function ActualOffers({item,compact=false}:{item:Item;compact?:boolean}){
 const offers=item.offers.filter(o=>o.kind==='actual').sort((a,b)=>a.price-b.price);
 const isCurrent=(o:typeof offers[number])=>{const t=Date.parse(o.checkedAt);return Number.isFinite(t)&&Date.now()-t>=0&&Date.now()-t<=24*60*60*1000};
 const comparable=eligibleOffers(offers);
 const lowest=comparable.length>=2?comparable[0]:null;
 const refs=researchOffers(offers),referenceLowest=refs.length>=2?refs[0]:null;
 return <div className={compact?'ds-card-compare':'ds-compare'} aria-label="관리자 등록 판매 가격"><div className={compact?'ds-card-example-title':'ds-example-label'}>판매처 등록·검색 참고 가격 · 실시간 아님</div>{offers.map((o,i)=>{const total=o.shipping===null?null:o.price+o.shipping;return <div className={compact?'ds-card-offer':'ds-offer'} key={i}><div><strong>{o.seller}</strong>{lowest===o&&<b className="ds-card-low">확인 판매처 중 최저</b>}{referenceLowest===o&&<b className="ds-card-low">참고 상품가 최저</b>}<small style={{display:'block'}}>상품 {o.price.toLocaleString('ko-KR')}원 · 배송 {o.shipping===null?'확인 필요':o.shipping===0?'무료':o.shipping.toLocaleString('ko-KR')+'원'}</small><small style={{display:'block'}}>{o.status==='soldout'?'품절 · ':''}{o.checkedAt?`확인 ${o.checkedAt}`:isResearchOffer(o)?'검색 자료 가격':'확인일시 없음'}{!isCurrent(o)&&!isResearchOffer(o)?' · 재확인 필요':''}{o.shippingNote?` · ${o.shippingNote}`:''}</small></div><div className={compact?'ds-card-offer-row':'ds-offer-total'}><b>{total===null?'총액 확인 필요':total.toLocaleString('ko-KR')+'원'}</b>{!compact&&safeUrl(o.url)&&<a className="ds-source" href={safeUrl(o.url)} target="_blank" rel="noopener noreferrer">판매처 ↗</a>}</div></div>})}<p className="ds-example-foot">{comparable.length>=2?`최근 확인된 ${comparable.length}개 판매처의 1개 주문 기준 예상 금액`:refs.length>=2?`검색 자료 ${refs.length}곳 상품가 비교 (배송비 제외, 실시간 아님)`:'최저가 비교를 위한 추가 판매처 확인 필요'} · 최종 가격은 판매처에서 확인하세요.</p></div>;
}

function CardComparison({item}:{item:Item}){
 if(item.offers.some(o=>o.kind==='actual'))return <ActualOffers item={item} compact/>;
 const comparison=sampleComparisons[item.id];
 if(!comparison)return <div className="ds-card-foot"><strong>가격 확인 필요</strong><ArrowUpRight size={16}/></div>;
 const offers=sortOffers(comparison.offers);
 return <div className="ds-card-compare" aria-label="가상 판매처 가격 비교 예시"><div className="ds-card-example-title">가상 가격 비교 예시</div><div className="ds-card-example-note">실제 판매 가격 아님 · 배송비 포함</div>{offers.map((offer,index)=>{const total=offer.shipping===null?null:offer.price+offer.shipping;return <div className="ds-card-offer" key={offer.seller}><div className="ds-card-offer-row"><span>{offer.seller}{index===0&&total!==null&&<b className="ds-card-low">예시 최저</b>}</span><strong>{total===null?'총액 확인 필요':total.toLocaleString('ko-KR')+'원'}</strong></div><small>상품 {offer.price.toLocaleString('ko-KR')}원 · 배송 {offer.shipping===null?'확인 필요':offer.shipping===0?'무료':offer.shipping.toLocaleString('ko-KR')+'원'}</small></div>})}<span className="ds-card-detail">비교 상세 보기 →</span></div>;
}

function ComparisonPanel({item}:{item:Item}){
 if(item.offers.some(o=>o.kind==='actual'))return <ActualOffers item={item}/>;
 const comparison=sampleComparisons[item.id];
 if(!comparison)return <div className="ds-pricebox"><b>가격 확인 필요</b><p>가격과 배송비는 판매처에서 확인해 주세요. 아직 판매처 간 최저가를 비교하지 않았습니다.</p></div>;
 const offers=sortOffers(comparison.offers);
 const lowest=offers.find(x=>x.shipping!==null);
 return <section className="ds-compare" aria-label="참고 가격과 가상 가격 비교"><div className="ds-reference"><span>판매처 검색 자료 참고 · 실시간 가격 아님</span><div><strong>{comparison.reference.seller}</strong><b>{comparison.reference.price.toLocaleString('ko-KR')}원</b></div><p>{comparison.reference.note}. 검색 자료의 가격은 바뀌었을 수 있으며 최저가 비교에 포함하지 않습니다.</p><a href={comparison.reference.url} target="_blank" rel="noopener noreferrer">출처에서 가격 확인 ↗</a></div><div className="ds-example-label">아래 비교표는 가상 예시 · 실제 판매 가격 아님</div><div className="ds-compare-head"><div><span>PRICE COMPARISON</span><h2>판매처별 가격 비교</h2></div><b>{offers.length}곳 예시</b></div><p className="ds-compare-help">실제 판매처가 아닌 가상 데이터로, 화면 구성을 보여주기 위한 예시입니다.</p><div className="ds-offers">{offers.map((offer,i)=>{const total=offer.shipping===null?null:offer.price+offer.shipping;return <div className="ds-offer" key={offer.seller}><div><strong>{offer.seller}</strong>{lowest===offer&&<span className="ds-low">예시 최저가</span>}<small>상품 {offer.price.toLocaleString('ko-KR')}원 · 배송 {offer.shipping===null?'확인 필요':offer.shipping===0?'무료':offer.shipping.toLocaleString('ko-KR')+'원'}</small></div><div className="ds-offer-total"><b>{total===null?'총액 확인 필요':total.toLocaleString('ko-KR')+'원'}</b><small>가상 예시</small></div></div>})}</div><p className="ds-example-foot">가상 금액은 실제 가격·AI 최저가 계산에 사용되지 않습니다. 실제 가격은 판매처에서 확인해 주세요.</p></section>;
}

export default function DownShop(){
 const [catalog,setCatalog]=useState<Catalog|null>(null),[error,setError]=useState(false),[query,setQuery]=useState(''),[category,setCategory]=useState('전체'),[page,setPage]=useState(1),[examplesOnly,setExamplesOnly]=useState(false);
 const [selected,setSelected]=useState(()=>new URLSearchParams(location.search).get('product'));
 const [isAdmin,setIsAdmin]=useState(false);
 useEffect(()=>onAuthStateChanged(auth,u=>setIsAdmin(u?.email?.toLowerCase()==='cyber924@naver.com')),[]);
 useEffect(()=>{document.title='다운샵 | 일상에 필요한 쇼핑'; const onPop=()=>setSelected(new URLSearchParams(location.search).get('product')); window.addEventListener('popstate',onPop);fetch('/api/downshop/products').then(r=>{if(!r.ok)throw Error();return r.json()}).then(setCatalog).catch(()=>setError(true)); return()=>window.removeEventListener('popstate',onPop)},[]);
 const list=useMemo(()=>catalog?.items.filter(x=>(category==='전체'||x.category===category)&&x.name.toLowerCase().includes(query.trim().toLowerCase())&&(!examplesOnly||!!sampleComparisons[x.id])).sort((a,b)=>Number(!!sampleComparisons[b.id])-Number(!!sampleComparisons[a.id]))||[],[catalog,query,category,examplesOnly]);
 const item=catalog?.items.find(x=>x.id===selected);
 const open=(id:string|null)=>{const url=id?`/shop?product=${encodeURIComponent(id)}`:'/shop';history.pushState({},'',url);setSelected(id);window.scrollTo({top:0,behavior:'smooth'});};
 useEffect(()=>{setPage(1)},[query,category,examplesOnly]);
 return <div className="ds"><header className="ds-head"><a className="ds-logo" href="/">DOWNNARA<span> STORE</span></a><nav><a href="/">매거진</a><a className="active" href="/shop">다운샵</a><a href="/webzine">웹진</a>{isAdmin&&<a href="/?view=agent">마일로</a>}</nav><a href="/" className="ds-back">스토어로 ↗</a></header>
 {selected ? <main className="ds-wrap ds-detail"><button className="ds-text-button" onClick={()=>open(null)}><ArrowLeft size={16}/> 전체 상품</button>{!catalog&&!error?<p>상품 정보를 불러오는 중입니다.</p>:item?<><div className="ds-detail-grid"><ProductImage item={item} large/><div><span className="ds-eyebrow">DOWN SHOP · {item.category}</span><h1>{item.name}</h1><p className="ds-muted">{item.source.name}에서 상품명을 확인한 쇼핑 안내입니다.</p><ComparisonPanel item={item}/><a className="ds-primary" href={naver(item.name)} target="_blank" rel="noopener noreferrer">네이버 쇼핑에서 검색 <ArrowUpRight size={17}/></a>{safeUrl(item.source.url)&&<a className="ds-source" href={safeUrl(item.source.url)} target="_blank" rel="noopener noreferrer">상품 정보 출처 확인 · {item.source.name} ↗</a>}<p className="ds-small">상품 검색 결과에서 용량과 구성, 가격, 배송비를 확인해 주세요.</p></div></div></>:<p>해당 상품을 찾지 못했습니다.</p>}</main> : <main className="ds-wrap"><section className="ds-hero"><div><span className="ds-eyebrow">EVERYDAY PICKS · DOWN SHOP</span><h1>좋은 일상을 위한<br/><em>똑똑한 쇼핑.</em></h1><p>매일 찾는 식품을 한곳에서 살펴보세요.<br/>상품 정보와 판매처 검색을 편하게 연결합니다.</p><a href="#products" className="ds-primary">상품 둘러보기 <span>→</span></a></div><div className="ds-hero-art" aria-hidden="true"><div className="ds-circle"><ShoppingBag size={72} strokeWidth={1}/></div><span>MAKE YOUR<br/>EVERYDAY BETTER</span></div></section>
 <section id="products" className="ds-products"><div className="ds-title"><div><span className="ds-eyebrow">CURATED FOR EVERYDAY</span><h2>오늘의 상품</h2><p>햇반부터 라면까지, 필요한 상품을 찾아보세요.</p></div><b>{catalog?`${list.length}개 상품`:''}</b></div><div className="ds-filters"><label className="ds-search"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="상품명 검색" aria-label="상품명 검색"/></label><div className="ds-cats">{cats.map(c=><button key={c} onClick={()=>setCategory(c)} className={category===c?'selected':''}>{c}</button>)}<button onClick={()=>setExamplesOnly(x=>!x)} className={examplesOnly?'selected':''} aria-pressed={examplesOnly}>비교 예시 상품</button></div></div>
 {error?<p className="ds-empty">상품 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>:!catalog?<p className="ds-empty">상품 정보를 불러오는 중입니다.</p>:list.length===0?<p className="ds-empty">조건에 맞는 상품이 없습니다.</p>:<><div className="ds-grid">{list.slice((page-1)*20,page*20).map(x=><button className="ds-card" onClick={()=>open(x.id)} key={x.id}><ProductImage item={x}/><span className="ds-card-cat">{x.category}</span><h3>{x.name}</h3><CardComparison item={x}/><small className="ds-card-source">{x.source.name} 상품 정보</small></button>)}</div><div className="ds-pagination"><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>이전</button><span>{page} / {Math.ceil(list.length/20)}</span><button disabled={page>=Math.ceil(list.length/20)} onClick={()=>setPage(p=>p+1)}>다음</button></div></>}
 <p className="ds-notice">참고 가격은 검색 자료이며 실시간 가격이 아닙니다. 가상 예시는 실제 비교에 포함되지 않습니다. 실제 가격·배송비·재고는 판매처에서 확인해 주세요.</p></section><section className="ds-ai"><div><span className="ds-eyebrow">OPEN PRODUCT DATA</span><h2>AI도 읽기 쉬운 상품 정보</h2><p>상품명과 분류, 정보 출처를 표준 JSON으로 제공합니다.</p></div><a href="/api/downshop/products">상품 데이터 보기 ↗</a></section></main>}
 <footer className="ds-footer"><a className="ds-logo" href="/">DOWNNARA<span> STORE</span></a><p>일상에 필요한 정보를 편리하게, 다운샵</p><a href="/">다운나라스토어 홈</a></footer></div>
}
