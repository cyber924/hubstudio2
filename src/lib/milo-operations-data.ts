import { eligibleOffers,isResearchOffer,researchOffers } from './downshop-data.js';
export const scopes = ['overview','content','shop','restaurants','images','daily','seo','ads','reports'] as const;
export type Scope = typeof scopes[number];
export const scopeLabels: Record<Scope,string> = {overview:'통합 현황',content:'콘텐츠',shop:'다운샵',restaurants:'맛집 DB',images:'이미지허브',daily:'자동 발행',seo:'SEO · 색인',ads:'광고 · 제휴',reports:'운영 보고서'};
export type Metric = {label:string; value:string|number};
export type RecordRow = {id:string; title:string; detail:string; href?:string; keywords?:string};
export type Section = {scope:Scope; source:string; status:'ok'|'partial'|'unavailable'; metrics:Metric[]; rows:RecordRow[]; note?:string};
export type OperationReport = {checkedAt:string; sections:Section[]};
export const kstDay = (value:string|number|Date) => {const date=new Date(value);return Number.isFinite(date.getTime())?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(date):''};
const distinct = <T extends {id:string}>(rows:T[])=>[...new Map(rows.filter(x=>x&&typeof x.id==='string'&&x.id).map(x=>[x.id,x])).values()];
const asText=(x:unknown)=>typeof x==='string'?x:'';
const dateOf=(a:any)=>a.publishedAt||a.updatedAt||a.createdAt||'';
const titleOf=(a:any)=>asText(a.content?.title||a.title)||'제목 없음';
const tagsOf=(a:any):string[]=>Array.isArray(a.content?.tags)?a.content.tags.filter((t:any)=>typeof t==='string'):[];
const group=(items:string[])=>Object.entries(items.reduce<Record<string,number>>((m,x)=>{m[x]=(m[x]||0)+1;return m},Object.create(null))).sort((a,b)=>b[1]-a[1]);
const articleRow=(a:any):RecordRow=>({id:a.id,title:titleOf(a),detail:kstDay(dateOf(a))+' · '+tagsOf(a).slice(0,5).join(', '),href:'/blog/'+encodeURIComponent(a.id),keywords:tagsOf(a).join(' ')});
export function publicArticles(rows:any[],now=Date.now()){
 return distinct(rows.filter(a=>a?.siteId==='hub2'&&(!a.status||a.status==='published')&&a.visibility!=='private'&&Number.isFinite(Date.parse(dateOf(a)))&&Date.parse(dateOf(a))<=now).map(a=>({...a,id:a.publishedArticleId||a.id}))).sort((a,b)=>Date.parse(dateOf(b))-Date.parse(dateOf(a)));
}
export function contentSection(items:any[],now=Date.now()):Section{
 const a=publicArticles(items,now),day=kstDay(now),yesterday=kstDay(now-864e5),week=kstDay(now-6*864e5);
 const topics=group(a.map(x=>/맛집|식당|맛집 추천|미식|먹거리|라멘|카페/.test(titleOf(x))?'맛집':/여행|산책|해변|관광|골목/.test(titleOf(x))?'여행':'기타·생활'));
 const normalized=a.map(x=>titleOf(x).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,''));
 const duplicateCount=normalized.length-new Set(normalized).size;
 return {scope:'content',source:'공개 웹진 API · publishedContents',status:'ok',metrics:[{label:'전체 공개 발행',value:a.length},{label:'오늘 발행',value:a.filter(x=>kstDay(dateOf(x))===day).length},{label:'어제 발행',value:a.filter(x=>kstDay(dateOf(x))===yesterday).length},{label:'최근 7일',value:a.filter(x=>kstDay(dateOf(x))>=week).length},{label:'이번 달',value:a.filter(x=>kstDay(dateOf(x)).slice(0,7)===day.slice(0,7)).length},{label:'동일 정규화 제목',value:duplicateCount},...topics.map(([label,value])=>({label:'주제 '+label,value}))],rows:a.map(articleRow),note:'KST 기준, 공개 웹진 전체(내 보관함과 구분). 주제는 제목 기반 분류이며 중복 제목은 검토 대상입니다.'};
}
function shopIssue(p:any,now:number){
 const offers=Array.isArray(p.offers)?p.offers:[],actual=offers.filter((o:any)=>o.kind==='actual'&&!isResearchOffer(o)),refs=researchOffers(offers),eligible=eligibleOffers(actual,now);
 const sellers=new Set(eligible.map(o=>String(o.seller||'').trim().toLowerCase()).filter(Boolean));
 return {actual,refs,eligible,sellers,missingPhoto:!p.image?.url||p.image.status!=='actual',stale:actual.some((o:any)=>!Number.isFinite(Date.parse(o.checkedAt))||now-Date.parse(o.checkedAt)>864e5||Date.parse(o.checkedAt)>now),soldout:actual.length>0&&actual.every((o:any)=>o.status==='soldout')};
}
export function shopSection(items:any[],now=Date.now(),admin=false):Section{
 const all=distinct(items),visible=all.filter(p=>!p.hidden),data=visible.map(p=>({p,...shopIssue(p,now)}));
 const duplicate=visible.length-new Set(visible.map(p=>asText(p.name).normalize('NFKC').replace(/\s/g,'').toLowerCase())).size;
 return {scope:'shop',source:admin?'관리자 상품 DB · 기본 목록 병합':'공개 다운샵 API · downShopPublic',status:'ok',metrics:[{label:'공개 상품',value:visible.length},...(admin?[{label:'전체 관리 상품',value:all.length},{label:'비공개 상품',value:all.length-visible.length}]:[]),{label:'실제 상품 사진 보유',value:data.filter(x=>!x.missingPhoto).length},{label:'실제 사진 필요',value:data.filter(x=>x.missingPhoto).length},{label:'검색 참고 가격 보유',value:data.filter(x=>x.refs.length>0).length},{label:'검색 참고 상품가 비교 가능',value:data.filter(x=>x.refs.length>=2).length},{label:'실제 확인 가격 보유',value:data.filter(x=>x.actual.length>0).length},{label:'실제 가격 미등록',value:data.filter(x=>!x.actual.length).length},{label:'24시간 내 비교 가능',value:data.filter(x=>x.sellers.size>=2).length},{label:'가격 재확인 필요',value:data.filter(x=>x.stale).length},{label:'등록 판매처 모두 품절',value:data.filter(x=>x.soldout).length},{label:'동일 상품명 후보',value:duplicate},...group(visible.map(p=>asText(p.category)||'기타')).map(([label,value])=>({label:'분류 '+label,value}))],rows:(admin?all:visible).map(p=>{const d=shopIssue(p,now),lowest=d.sellers.size>=2?d.eligible[0]:null;const detail=[p.category,p.hidden?'비공개':'공개',d.missingPhoto?'실제 사진 필요':'실제 사진 등록',d.actual.length?'실제 확인 가격 '+d.actual.length+'건':'실제 가격 미등록',d.refs.length?'검색 참고 '+d.refs.length+'건 (실시간 아님)':'',d.stale?'가격 재확인 필요':'',d.soldout?'품절':'',lowest?'확인 판매처 중 최저 '+(lowest.price+lowest.shipping!).toLocaleString('ko-KR')+'원 ('+lowest.seller+', '+lowest.checkedAt+')':'최저가 비교 불가'].filter(Boolean).join(' · ');return {id:p.id,title:asText(p.name)||p.id,detail,href:p.hidden?undefined:'/shop?product='+encodeURIComponent(p.id),keywords:asText(p.brand)+' '+p.category}}),note:'가상·참고 가격 제외. 실제 가격, 배송비, 판매 상태와 24시간 이내 확인된 서로 다른 2개 이상 판매처만 비교. 실시간 가격 아님.'};
}
export function restaurantSection(items:any[],match:(content:any)=>any[],now=Date.now()):Section{
 const all=new Map<string,any>(); let articles=0;
 for(const a of publicArticles(items,now)){const r=match(a.content||{});if(r.length)articles++;for(const x of r){const key=asText(x.name).normalize('NFKC').replace(/[\s\p{P}]/gu,'').toLowerCase()+'|'+asText(x.region);const prior=all.get(key);if(!prior||prior.origin==='ai'&&x.origin!=='ai')all.set(key,{...x,article:a});}}
 const rows=[...all.values()],missing=(v:unknown)=>!v||/확인 필요|미확인/.test(String(v));
 return {scope:'restaurants',source:'공개 기사 · 기존 식당 카드 매칭',status:'ok',metrics:[{label:'식당 정보 포함 기사',value:articles},{label:'식당명·지역 기준 후보',value:rows.length},{label:'등록 출처 정보',value:rows.filter(r=>r.origin!=='ai').length},{label:'AI 참고 정보',value:rows.filter(r=>r.origin==='ai').length},{label:'주소 미확인',value:rows.filter(r=>missing(r.address)).length},{label:'전화 미확인·AI 참고',value:rows.filter(r=>r.origin==='ai'||missing(r.phone)).length},{label:'영업시간 미확인',value:rows.filter(r=>missing(r.hours)).length}],rows:rows.map((r,i)=>({id:r.id||String(i),title:r.name,detail:[r.region,r.origin==='ai'?'AI 참고 · 검증 필요':r.sourceName,r.address,r.hours,r.menu,r.price].filter(Boolean).join(' · '),href:'/blog/'+encodeURIComponent(r.article.id)})),note:'공개 콘텐츠에 연결된 카드 기준. AI 참고 정보는 실제 확인된 식당 정보로 집계하지 않습니다.'};
}
export function unavailable(scope:Scope,source:string,note:string):Section{return {scope,source,status:'unavailable',metrics:[],rows:[],note};}
export function reportText(r:OperationReport,query='',limit=12){
 const q=query.trim().toLowerCase();
 return ['조회 시각: '+new Date(r.checkedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}),...r.sections.map(s=>['【'+scopeLabels[s.scope]+'】 '+(s.status==='ok'?'조회 완료':s.status==='partial'?'부분 조회':'미확인')+' · '+s.source,...s.metrics.map(m=>m.label+': '+m.value),s.note||'',...s.rows.filter(x=>!q||[x.title,x.detail,x.keywords].join(' ').toLowerCase().includes(q)).slice(0,limit).map(x=>'- '+x.title+' — '+x.detail+(x.href?' ('+x.href+')':'')),q?'검색어 '+q+' · 일치 '+s.rows.filter(x=>[x.title,x.detail,x.keywords].join(' ').toLowerCase().includes(q)).length+'개 (최대 '+limit+'개 표시)':s.rows.length>limit?'전체 '+s.rows.length+'개 항목 중 '+limit+'개 표시':''].filter(Boolean).join('\n'))].join('\n\n');
}
export function explicitReadRequest(message:string):Scope[]|null{
 // Only unequivocal read-only requests; existing creation, editing and publication commands stay in the original flow.
 if(/(?:만들|생성|작성해|수정|교체|저장|삭제|등록해|발행해|게시해|재시도해|켜줘|꺼줘|실행해|추가해|바꿔)/.test(message))return null;
 if(!/현황|실적|몇\s*(?:개|건)|목록|조회|알려|보여|분석|확인|찾아|보고서|비교|누락|문제점/.test(message))return null;
 const result:Scope[]=[];
 if(/다운샵|상품|판매처|최저가|배송비|가격/.test(message))result.push('shop');
 if(/식당|맛집/.test(message))result.push('restaurants');
 if(/이미지허브|사진|이미지/.test(message))result.push('images');
 if(/자동\s*발행|오늘.{0,12}발행|예약|실패/.test(message))result.push('daily');
 if(/색인|SEO|검색엔진|사이트맵|크롤링/i.test(message))result.push('seo');
 if(/광고|제휴|수익/.test(message))result.push('ads');
 if(/콘텐츠|기사|웹진|원고|블로그|발행/.test(message))result.push('content');
 if(/통합|전체\s*사이트|사이트\s*전체|운영\s*(?:현황|보고|분석)|일일\s*보고|주간\s*보고|월간\s*보고/.test(message))result.push('overview');
 return result.length?[...new Set(result)]:null;
}
