import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Search, ShoppingBag } from 'lucide-react';
import './downshop.css';

type Item = {id:string; name:string; category:string; source:{name:string;url:string}; offers:unknown[]; priceStatus:string; image?:{url:string|null; status:'illustration'|'pending'; description:string}};
type Catalog = {schemaVersion:string; items:Item[]};
const cats=['전체','즉석밥','면·라면','간편식','죽','떡'];
const naver=(name:string)=>`https://search.shopping.naver.com/search/all?query=${encodeURIComponent(name)}`;

function ProductImage({item,large=false}:{item:Item;large?:boolean}){
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[item.id]);
 const src=item.image?.status==='illustration'&&!failed?item.image.url:null;
 return <div className={'ds-visual ds-product-image'+(large?' ds-large':'')}>{src?<><img src={src} alt={`${item.name} AI 생성 연출 이미지, 실제 상품 사진 아님`} loading={large?'eager':'lazy'} onError={()=>setFailed(true)}/><span className="ds-image-badge">AI 연출 이미지 · 실제 상품 사진 아님</span></>:<><ShoppingBag size={large?52:30} strokeWidth={1.2}/><span className="ds-image-pending">상품 이미지 준비 중</span></>}</div>;
}

export default function DownShop(){
 const [catalog,setCatalog]=useState<Catalog|null>(null),[error,setError]=useState(false),[query,setQuery]=useState(''),[category,setCategory]=useState('전체'),[page,setPage]=useState(1);
 const [selected,setSelected]=useState(()=>new URLSearchParams(location.search).get('product'));
 useEffect(()=>{document.title='다운샵 | 일상에 필요한 쇼핑'; const onPop=()=>setSelected(new URLSearchParams(location.search).get('product')); window.addEventListener('popstate',onPop);fetch('/downshop-products.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(setCatalog).catch(()=>setError(true)); return()=>window.removeEventListener('popstate',onPop)},[]);
 const list=useMemo(()=>catalog?.items.filter(x=>(category==='전체'||x.category===category)&&x.name.toLowerCase().includes(query.trim().toLowerCase()))||[],[catalog,query,category]);
 const item=catalog?.items.find(x=>x.id===selected);
 const open=(id:string|null)=>{const url=id?`/shop?product=${encodeURIComponent(id)}`:'/shop';history.pushState({},'',url);setSelected(id);window.scrollTo({top:0,behavior:'smooth'});};
 useEffect(()=>{setPage(1)},[query,category]);
 return <div className="ds"><header className="ds-head"><a className="ds-logo" href="/">DOWNNARA<span> STORE</span></a><nav><a href="/">매거진</a><a className="active" href="/shop">다운샵</a><a href="/webzine">웹진</a><a href="/?view=agent">마일로</a></nav><a href="/" className="ds-back">스토어로 ↗</a></header>
 {selected ? <main className="ds-wrap ds-detail"><button className="ds-text-button" onClick={()=>open(null)}><ArrowLeft size={16}/> 전체 상품</button>{!catalog&&!error?<p>상품 정보를 불러오는 중입니다.</p>:item?<><div className="ds-detail-grid"><ProductImage item={item} large/><div><span className="ds-eyebrow">DOWN SHOP · {item.category}</span><h1>{item.name}</h1><p className="ds-muted">{item.source.name}에서 상품명을 확인한 쇼핑 안내입니다.</p><div className="ds-pricebox"><b>가격 확인 필요</b><p>가격과 배송비는 판매처에서 확인해 주세요. 아직 판매처 간 최저가를 비교하지 않았습니다.</p></div><a className="ds-primary" href={naver(item.name)} target="_blank" rel="noopener noreferrer">네이버 쇼핑에서 검색 <ArrowUpRight size={17}/></a><a className="ds-source" href={item.source.url} target="_blank" rel="noopener noreferrer">상품 정보 출처 확인 · {item.source.name} ↗</a><p className="ds-small">상품 검색 결과에서 용량과 구성, 가격, 배송비를 확인해 주세요.</p></div></div></>:<p>해당 상품을 찾지 못했습니다.</p>}</main> : <main className="ds-wrap"><section className="ds-hero"><div><span className="ds-eyebrow">EVERYDAY PICKS · DOWN SHOP</span><h1>좋은 일상을 위한<br/><em>똑똑한 쇼핑.</em></h1><p>매일 찾는 식품을 한곳에서 살펴보세요.<br/>상품 정보와 판매처 검색을 편하게 연결합니다.</p><a href="#products" className="ds-primary">상품 둘러보기 <span>→</span></a></div><div className="ds-hero-art" aria-hidden="true"><div className="ds-circle"><ShoppingBag size={72} strokeWidth={1}/></div><span>MAKE YOUR<br/>EVERYDAY BETTER</span></div></section>
 <section id="products" className="ds-products"><div className="ds-title"><div><span className="ds-eyebrow">CURATED FOR EVERYDAY</span><h2>오늘의 상품</h2><p>햇반부터 라면까지, 필요한 상품을 찾아보세요.</p></div><b>{catalog?`${list.length}개 상품`:''}</b></div><div className="ds-filters"><label className="ds-search"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="상품명 검색" aria-label="상품명 검색"/></label><div className="ds-cats">{cats.map(c=><button key={c} onClick={()=>setCategory(c)} className={category===c?'selected':''}>{c}</button>)}</div></div>
 {error?<p className="ds-empty">상품 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>:!catalog?<p className="ds-empty">상품 정보를 불러오는 중입니다.</p>:list.length===0?<p className="ds-empty">조건에 맞는 상품이 없습니다.</p>:<><div className="ds-grid">{list.slice((page-1)*20,page*20).map(x=><button className="ds-card" onClick={()=>open(x.id)} key={x.id}><ProductImage item={x}/><span className="ds-card-cat">{x.category}</span><h3>{x.name}</h3><div className="ds-card-foot"><strong>가격 확인 필요</strong><ArrowUpRight size={16}/></div><small className="ds-card-source">{x.source.name} 상품 정보</small></button>)}</div><div className="ds-pagination"><button disabled={page===1} onClick={()=>setPage(p=>p-1)}>이전</button><span>{page} / {Math.ceil(list.length/20)}</span><button disabled={page>=Math.ceil(list.length/20)} onClick={()=>setPage(p=>p+1)}>다음</button></div></>}
 <p className="ds-notice">현재 상품 정보와 검색 안내를 제공하며, 가격·배송비·재고 및 최저가는 확인되지 않았습니다. 판매처에서 최종 조건을 확인해 주세요.</p></section><section className="ds-ai"><div><span className="ds-eyebrow">OPEN PRODUCT DATA</span><h2>AI도 읽기 쉬운 상품 정보</h2><p>상품명과 분류, 정보 출처를 표준 JSON으로 제공합니다.</p></div><a href="/downshop-products.json">상품 데이터 보기 ↗</a></section></main>}
 <footer className="ds-footer"><a className="ds-logo" href="/">DOWNNARA<span> STORE</span></a><p>일상에 필요한 정보를 편리하게, 다운샵</p><a href="/">다운나라스토어 홈</a></footer></div>
}
