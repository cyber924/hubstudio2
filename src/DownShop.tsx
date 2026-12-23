import React,{useEffect,useMemo,useState,useRef} from 'react';
import {ArrowLeft,ArrowUpRight,Search,ShoppingBag} from 'lucide-react';
import './downshop.css';
import {auth} from './lib/firebase';
import {onAuthStateChanged} from 'firebase/auth';
import {safeUrl,eligibleOffers,type ShopProduct,type ShopOffer} from './lib/downshop-data';
import {displayShopImage} from './lib/downshop-category';
import {activeOffers,displayOffers,badges,sortProducts,latestPriceDate,savings} from './lib/downshop-presentation';
import {recordActivity,readActivity} from './lib/downshop-activity';
import {sampleComparisons} from './downshopExamples';
type Catalog={schemaVersion:string;items:ShopProduct[]};
const cats=['전체','즉석밥','면·라면','간편식','죽','떡','생활용품','기타'];
const naver=(name:string)=>'https://search.shopping.naver.com/search/all?query='+encodeURIComponent(name);
const won=(v:number)=>v.toLocaleString('ko-KR')+'원';
const date=(v:number)=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(v);
function ProductImage({item,large=false,now,views=0}:{item:ShopProduct;large?:boolean;now:number;views?:number}){
 const [failed,setFailed]=useState<string[]>([]);
 useEffect(()=>setFailed([]),[item.id,item.image?.url,item.category]);
 const display=displayShopImage(item,failed),src=display?.url;
 return <div className={'ds-visual ds-product-image'+(large?' ds-large':'')}>{src?<><img src={src} alt={display?.status==='illustration'?`${item.category} 자사 대표 연출 이미지 (실제 제품 사진 아님)`:`${item.name} 상품 사진`} loading={large?'eager':'lazy'} decoding="async" onError={()=>setFailed(prev=>[...prev,src])}/>{display?.status==='illustration'&&<span className="ds-image-badge" title="자사 제작 대표 연출 이미지 · 실제 상품 사진 아님">자사 이미지</span>}</>:<ShoppingBag size={large?52:30} strokeWidth={1.2}/>}<div className="ds-badges">{badges(item,now,views).slice(0,large?8:3).map(b=><span key={b.label} className={'ds-badge ds-badge-'+b.tone}>{b.label}</span>)}</div></div>
}
function SellerLink({item,offer,onActivity,children}:{item:ShopProduct;offer?:ShopOffer;onActivity:()=>void;children:React.ReactNode}){
 const url=offer?safeUrl(offer.url):naver(item.name);
 return url?<a className="ds-seller-link" href={url} target="_blank" rel="noopener noreferrer" onClick={onActivity}>{children}<ArrowUpRight size={13}/></a>:null;
}
function ProductPrices({item,now,detail=false,onClick}:{item:ShopProduct;now:number;detail?:boolean;onClick:(seller?:string)=>void}){
 const offers=displayOffers(item),available=activeOffers(item),confirmed=eligibleOffers(offers,now),lowest=confirmed.length>=2?confirmed[0]:null;
 const reference=available.length>=2&&new Set(available.map(o=>o.seller.trim().toLowerCase())).size>=2?available[0]:null;
 const updated=latestPriceDate(item,now),discount=savings(item);
 if(!offers.length)return <div className="ds-clean-price"><span className="ds-price-label">자사 검색 기준</span><SellerLink item={item} onActivity={()=>onClick('상품검색')}>판매처 검색</SellerLink></div>;
 return <section className={'ds-clean-price'+(detail?' ds-clean-detail':'')} aria-label="자사 검색 기준 가격">
  <div className="ds-price-top"><span className="ds-price-label">자사 검색 기준</span>{detail&&updated!==null&&<small>{date(updated)} 업데이트</small>}</div>
  {(detail?offers:offers.slice(0,2)).map((o,i)=><div className="ds-clean-offer" key={o.seller+o.url+i}>
   <div className="ds-clean-seller"><strong>{o.seller}</strong>{o.status==='soldout'?<span className="ds-inline-tag">품절</span>:lowest===o?<span className="ds-inline-tag">확인 최저가</span>:reference===o?<span className="ds-inline-tag">상품가 최저</span>:null}</div>
   <div className="ds-clean-amount">{discount&&o===available[0]&&<small className="ds-discount"><s>{won(discount.previous)}</s> {discount.percent}%↓</small>}<b>{won(o.price)}</b></div>
   {o.shipping!==null&&<small className="ds-delivery">{o.shipping===0?'배송비 무료':'배송비 '+won(o.shipping)}{detail&&o.shipping>0?' · 합계 '+won(o.price+o.shipping):''}</small>}
   {detail&&o.status!=='soldout'&&<SellerLink item={item} offer={o} onActivity={()=>onClick(o.seller)}>판매처 바로가기</SellerLink>}
  </div>)}
  {!detail&&available.length>0&&<SellerLink item={item} offer={available[0]} onActivity={()=>onClick(available[0].seller)}>판매처 바로가기</SellerLink>}
  {!detail&&offers.length>2&&<small className="ds-more">외 {offers.length-2}곳 · 상세 비교</small>}
  {detail&&<details className="ds-price-info"><summary>가격 기준 및 변경 이력</summary><p>등록·검색 가격이며 실시간 판매가 또는 재고 보장이 아닙니다. 상품가 비교는 배송비 제외, 확인 최저가는 최근 확인된 판매처의 배송비 포함 기준입니다. 최종 조건은 판매처에서 확인하세요. 자사 이미지는 대표 연출 이미지로 실제 제품과 다를 수 있습니다.</p>{offers.map(o=><p key={o.url}>{o.seller} · {o.checkedAt&&Number.isFinite(Date.parse(o.checkedAt))?'확인 '+date(Date.parse(o.checkedAt)):o.shippingNote||'관리자 등록 자료'}</p>)}{item.priceMeta?.history.length?<ul>{[...item.priceMeta.history].reverse().map((h,i)=><li key={i}>{date(Date.parse(h.at))} · {h.seller} · {h.previousPrice!==undefined?won(h.previousPrice)+' → ':''}{won(h.price)}</li>)}</ul>:<p>신규 가격 변경부터 이력이 기록됩니다.</p>}</details>}
 </section>
}
export default function DownShop(){
 const [catalog,setCatalog]=useState<Catalog|null>(null),[error,setError]=useState(false),[query,setQuery]=useState(''),[category,setCategory]=useState('전체'),[page,setPage]=useState(1),[sort,setSort]=useState('recommend');
 const [selected,setSelected]=useState(()=>new URLSearchParams(location.search).get('product'));
 const [isAdmin,setIsAdmin]=useState(false),[now,setNow]=useState(Date.now()),[activity,setActivity]=useState(readActivity);
 const lastView=useRef<string|null>(null);
 useEffect(()=>onAuthStateChanged(auth,u=>setIsAdmin(u?.email?.toLowerCase()==='cyber924@naver.com')),[]);
 useEffect(()=>{const onPop=()=>setSelected(new URLSearchParams(location.search).get('product'));window.addEventListener('popstate',onPop);fetch('/api/downshop/products').then(r=>{if(!r.ok)throw Error();return r.json()}).then(setCatalog).catch(()=>setError(true));const timer=setInterval(()=>setNow(Date.now()),30000);return()=>{window.removeEventListener('popstate',onPop);clearInterval(timer)}},[]);
 const item=catalog?.items.find(x=>x.id===selected);
 useEffect(()=>{document.title=item?item.name+' 가격 비교 | 다운샵':'다운샵 | 일상에 필요한 쇼핑';if(item&&lastView.current!==item.id){lastView.current=item.id;setActivity(recordActivity(item.id,'view'))}else if(!selected)lastView.current=null},[item?.id,selected]);
 const list=useMemo(()=>sortProducts(catalog?.items.filter(x=>(category==='전체'||x.category===category)&&x.name.toLowerCase().includes(query.trim().toLowerCase()))||[],sort,activity.views,now),[catalog,query,category,sort,activity.views,now]);
 const click=(id:string,seller?:string)=>setActivity(recordActivity(id,'click',seller));
 useEffect(()=>setPage(1),[query,category,sort]);
 return <div className="ds"><header className="ds-head"><a className="ds-logo" href="/">DOWNNARA<span> STORE</span></a><nav><a href="/">매거진</a><a className="active" href="/shop">다운샵</a><a href="/webzine">웹진</a>{isAdmin&&<a href="/?view=agent">마일로</a>}</nav><a href="/" className="ds-back">스토어로 ↗</a></header>
 {selected?<main className="ds-wrap ds-detail"><a className="ds-text-button" href="/shop"><ArrowLeft size={16}/> 전체 상품</a>{!catalog&&!error?<p>상품 정보를 불러오는 중입니다.</p>:item?<><div className="ds-detail-grid"><ProductImage item={item} large now={now} views={activity.views[item.id]}/><div><span className="ds-eyebrow">{item.category}</span><h1>{item.name}</h1><ProductPrices item={item} now={now} detail onClick={seller=>click(item.id,seller)}/><a className="ds-primary" href={naver(item.name)} target="_blank" rel="noopener noreferrer" onClick={()=>click(item.id,'상품검색')}>더 많은 판매처 검색 <ArrowUpRight size={17}/></a><p className="ds-small">등록 가격 기준 · 실제 상품과 배송 조건은 판매처에서 확인하세요.</p>{sampleComparisons[item.id]&&!displayOffers(item).length&&<details className="ds-price-info"><summary>기존 비교 예시</summary><p>아래 금액은 가상 예시입니다. 실제 판매가가 아닙니다.</p>{sampleComparisons[item.id].offers.map(o=><p key={o.seller}>{o.seller} · {won(o.price)}</p>)}</details>}</div></div></>:<p>해당 상품을 찾지 못했습니다.</p>}</main>:<main className="ds-wrap"><section className="ds-hero"><div><span className="ds-eyebrow">EVERYDAY PICKS · DOWN SHOP</span><h1>좋은 일상을 위한<br/><em>똑똑한 쇼핑.</em></h1><p>매일 찾는 식품을 한곳에서 살펴보세요.<br/>상품 정보와 판매처 검색을 편하게 연결합니다.</p><a href="#products" className="ds-primary">상품 둘러보기 <span>→</span></a></div><div className="ds-hero-art" aria-hidden="true"><div className="ds-circle"><ShoppingBag size={72} strokeWidth={1}/></div></div></section>
 <section id="products" className="ds-products"><div className="ds-title"><div><h2>오늘의 추천 상품</h2><p>햇반부터 라면까지, 필요한 상품을 찾아보세요.</p></div><b>{catalog?list.length+'개 상품':''}</b></div><div className="ds-filters"><label className="ds-search"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="상품명 검색" aria-label="상품명 검색"/></label><label className="ds-sort"><span>정렬</span><select aria-label="상품 정렬" value={sort} onChange={e=>setSort(e.target.value)}><option value="recommend">추천순</option><option value="popular">내 조회 인기순</option><option value="low">낮은 가격순</option><option value="high">높은 가격순</option><option value="recent">최근 가격 업데이트순</option><option value="new">신규 등록순</option></select></label><div className="ds-cats">{cats.map(c=><button key={c} onClick={()=>setCategory(c)} className={category===c?'selected':''}>{c}</button>)}</div></div>
 {error?<p className="ds-empty">상품 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>:!catalog?<p className="ds-empty">상품 정보를 불러오는 중입니다.</p>:list.length===0?<p className="ds-empty">조건에 맞는 상품이 없습니다.</p>:<><div className="ds-grid">{list.slice((page-1)*20,page*20).map(x=><article className="ds-card" key={x.id}><a className="ds-product-link" href={'/shop?product='+encodeURIComponent(x.id)}><ProductImage item={x} now={now} views={activity.views[x.id]}/><span className="ds-card-cat">{x.category}</span><h3>{x.name}</h3></a><ProductPrices item={x} now={now} onClick={seller=>click(x.id,seller)}/></article>)}</div><div className="ds-pagination"><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>이전</button><span>{page} / {Math.ceil(list.length/20)}</span><button disabled={page>=Math.ceil(list.length/20)} onClick={()=>setPage(p=>p+1)}>다음</button></div></>}
 <p className="ds-notice">24H 업데이트는 내부 가격 등록·수정 또는 확인 기준입니다. 실시간 판매가가 아니며, 실제 가격과 배송 조건은 판매처에서 확인해 주세요.</p>{isAdmin&&<details className="ds-price-info"><summary>이 브라우저의 상품 조회·판매처 이동 통계</summary><p>전체 방문자 집계가 아닌 이 브라우저의 기록입니다.</p>{(catalog?.items||[]).filter(p=>activity.views[p.id]||activity.clicks[p.id]).sort((a,b)=>(activity.clicks[b.id]||0)-(activity.clicks[a.id]||0)).slice(0,20).map(p=><p key={p.id}>{p.name} · 조회 {activity.views[p.id]||0} · 이동 {activity.clicks[p.id]||0}</p>)}</details>}</section><section className="ds-ai"><div><h2>AI도 읽기 쉬운 상품 정보</h2><p>상품명, 가격 및 판매처를 표준 JSON으로 제공합니다.</p></div><a href="/api/downshop/products">상품 데이터 보기 ↗</a></section></main>}
 <footer className="ds-footer"><a className="ds-logo" href="/">DOWNNARA<span> STORE</span></a><p>일상에 필요한 정보를 편리하게, 다운샵</p><a href="/">다운나라스토어 홈</a></footer></div>
}
