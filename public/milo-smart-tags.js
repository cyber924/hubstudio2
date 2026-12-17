/* MiloChief shared smart tags v1.1. Presentation only; no API, AI, DB, or tracking. */
(()=>{
'use strict';
// Presentation-only smart links: no fetch, no model calls, no new facts.
// Match concrete entities conservatively, and only generate allowlisted URLs.
const mapURL=value=>'https://map.naver.com/p/search/'+encodeURIComponent(value);
const financeURL=code=>'https://finance.naver.com/sise/sise_index.naver?code='+code;
const region='(?:[가-힣]{2,12}(?:특별자치도|특별자치시|특별시|광역시|시|군|구|읍|면)|서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)';
const road=new RegExp('(?<![가-힣\\d])(?:'+region+'[ \\t]+){0,4}[가-힣A-Za-z0-9·]{1,30}(?:대로|번길|로|길)[ \\t]*\\d{1,5}(?:-\\d{1,5})?(?![\\d.,-]\\d)(?:(?![가-힣\\d])|(?=(?:에서|으로|까지|부터|에|의|은|는|을|를|이|가|과|와)(?![가-힣])))','gu');
const lot=new RegExp('(?<![가-힣\\d])(?:'+region+'[ \\t]+){1,4}[가-힣\\d]{1,20}(?:동|리|가)[ \\t]+(?:산[ \\t]*)?\\d{1,5}(?:-\\d{1,5})?(?:(?![가-힣\\d])|(?=(?:에서|으로|까지|부터|에|의|은|는|을|를|이|가|과|와)(?![가-힣])))','gu');
const index=/(?<![A-Za-z0-9가-힣])(?:KOSPI|KOSDAQ|코스피|코스닥)(?:\s*[:：]?\s*\d{1,3}(?:,\d{3})+(?:\.\d+)?(?:\s*포인트)?|\s*[:：]?\s*\d{2,5}(?:\.\d+)?(?:\s*포인트)?)?/giu;
const phone=/(?<![\d-])(?:02|0(?:1[016789]|[3-6][1-5]|70|80|50[2-8]))[- ]\d{3,4}[- ]\d{4}(?![\d-])/g;
const placeLabels=/^(?:식당명|상호명|업체명|관광지명|관광지|숙소명|호텔명|장소명)\s*[:：]\s*([^\n]{2,70})$/u;
function smartLinkMatches(text){
  const matches=[];
  function collect(pattern,kind,makeURL){
    for(const match of text.matchAll(pattern)){
      const value=match[0];
      if(kind==='map'&&pattern===road){
        // A bare "여파로 6" or "실제로 20" is not a street address.
        // Unqualified roads must have a numbered street suffix, an explicit
        // address label, or an unambiguous well-known road name.
        const prefix=text.slice(Math.max(0,match.index-26),match.index);
        const after=text.slice(match.index+value.length);
        if(/^\s*(?:%|원(?:[\s,.]|$)|만원|억원|개월|년간|개사|명(?:[\s,.]|$))/u.test(after))continue;
        if(!new RegExp('^'+region+'[ \t]+','u').test(value)&&
           !/[0-9]+(?:번길|길)[ \t]*[0-9]/u.test(value)&&
           !/(?:도로명주소|도로명|주소|위치)\s*[:：]\s*$/u.test(prefix)&&
           !/^(?:테헤란로|강남대로|세종대로|종로|을지로|충무로|도산대로|학동로|봉은사로|애월해안로|개봉로)[ \t]*\d/u.test(value))continue;
      }
      matches.push({start:match.index,end:match.index+value.length,text:value,kind,href:makeURL(value)});
    }
  }
  collect(road,'map',mapURL);
  collect(lot,'map',mapURL);
  collect(index,'finance',v=>financeURL(/코스닥|kosdaq/i.test(v)?'KOSDAQ':'KOSPI'));
  collect(phone,'phone',v=>'tel:'+v.replace(/\D/g,''));
  return matches.sort((a,b)=>a.start-b.start||b.end-a.end).filter((m,i,all)=>!all.slice(0,i).some(n=>n.end>m.start));
}
// Presentation-only product searches. Never ask the model to identify products,
// rewrite its answer, fetch a price, or force a merchant into its recommendation.
const products='블레이저|블라우스|셔츠|니트|가디건|카디건|슬랙스|청바지|데님|재킷|자켓|코트|트렌치코트|패딩|스웨터|원피스|스커트|팬츠|티셔츠|맨투맨|후드티|정장|구두|로퍼|플랫슈즈|스니커즈|운동화|샌들|부츠|토트백|숄더백|크로스백|백팩|핸드백|가방|지갑|벨트|머플러|스카프|선글라스|시계|목걸이|귀걸이|안경|노트북|태블릿|스마트폰|모니터|키보드|마우스|이어폰|헤드폰|스피커|카메라|프린터|보조배터리|충전기|공기청정기|청소기|세탁기|건조기|냉장고|에어컨|전자레인지|에어프라이어|커피머신|전기포트|밥솥|전기면도기|드라이기|선풍기|가습기|제습기|프라이팬|냄비|텀블러|매트리스|책상|의자|쿠션|베개|이불|수납장|화장품|선크림|세럼|크림|샴푸|립스틱|향수|밀키트';
const noun=new RegExp('(?:'+products+')$','iu');
const modelFamily='갤럭시북|Galaxy\\s*Book|갤럭시\\s*(?:S\\d{1,3}|Z\\s*(?:플립|폴드)|탭)|맥북(?:\\s*(?:에어|프로))?|MacBook|아이폰|iPhone|아이패드|iPad|에어팟|AirPods|비보북|젠북|VivoBook|ZenBook|ThinkPad|씽크패드|IdeaPad|아이디어패드|LG\\s*그램|엘지\\s*그램|레노버\\s*리전|닌텐도\\s*스위치|플레이스테이션|PlayStation|Dyson\\s*V\\d+|다이슨\\s*V\\d+|WH-1000XM\\d+|WF-1000XM\\d+';
const brand='삼성전자|삼성|ASUS|에이수스|애플|Apple|LG전자|LG|엘지|레노버|Lenovo|HP|Dell|델|소니|Sony|다이슨|Dyson|샤오미|나이키|아디다스|뉴발란스|유니클로';
const modelName=new RegExp('^(?:(?:'+brand+')[ \\t]+)?(?:'+modelFamily+')(?:[ \\t]*(?:시리즈|모델|프로|플러스|에어|울트라|맥스|미니|Pro|Plus|Air|Ultra|Max|Mini|[A-Za-z]?[0-9]{1,4}(?:인치|GB|TB)?|[0-9]{1,2}세대)){0,6}$','iu');
const explicitLabel=/^(?:상품명|제품명|모델명|추천 제품|추천 상품)\s*[:：]\s*(.+)$/u;
const reject=/(?:https?:|www\.|@|[<>\[\]{}?！!。]|\d[\d,]*\s*(?:원|만원|달러|%)(?:\s|$)|(?:전화번호|비밀번호|API\s*키)|(?:추천해\s*줘|알려\s*줘|추천합니다|좋습니다|있습니다|하세요|입니다|하는 방법|구매 시|고려할|확인 필요|미정|예시))/iu;
const trimNumber=s=>s.replace(/^\s*(?:[①-⑳]|\d{1,2}[.)]|[•·])\s*/u,'');
function productQuery(value,{explicit=false}={}){
  let q=trimNumber(String(value??'').trim());
  // Retain [brand] prefixes; trailing prose and disjoint styling/variant notes
  // are not the search query. Roman aliases within parentheses are optional.
  q=q.replace(/^\[([\p{L}\d .&+-]{1,25})\]\s*/u,'$1 ')
    .replace(/\s*\([^()]{1,100}\)/gu,' ')
    .replace(/\s*[:：]\s*.*$/u,'')
    .replace(/^[“”‘’"']+|[“”‘’"']+$/gu,'')
    .replace(/\s+/g,' ').trim();
  if(!q||q.length>68||q.split(/\s+/).length>10||reject.test(q)||/[\r\n]/.test(q)||/^[\d\s.,-]+$/.test(q))return null;
  if(/^(?:특징|장점|단점|추천 이유|가격|예산|상세 정보|제품명|상품명|브랜드|제품|상품|선물|스타일|출근룩|상하의|상의|하의|액세서리|신발|기타)$/u.test(q))return null;
  if(explicit)return q.replace(/\s*\/\s*/g,' ');
  // Product model families and conservative noun-ending phrases. Avoid all
  // ordinary emphasis, broad categories in titles, services, places and prices.
  if(modelName.test(q))return q;
  if(q.includes('/')){
    const parts=q.split('/').map(x=>x.trim());
    if(parts.length>3||parts.some(p=>!noun.test(p)))return null;
    return parts.join(' ');
  }
  if(noun.test(q)&&q.length<=40&&!/(?:또는|때문|위한|추천\s+|비교\s+|고르기|사용법|종류|추천\s*목록|에\s|에서\s|을\s|를\s)/u.test(q))return q;
  return null;
}
function productSearchURLs(query){
  const q=encodeURIComponent(String(query));
  return {naver:'https://search.shopping.naver.com/search/all?query='+q,coupang:'https://www.coupang.com/np/search?q='+q};
}
// Exact high-confidence names/phrases in unformatted text only. Generic
// product family recognition otherwise happens on explicit labels/emphasis.
const plain=new RegExp('(?<![\\p{L}\\d])(?:(?:(?:'+brand+')[ \\t]+)?(?:'+modelFamily+')(?:[ \\t]+(?:시리즈|프로|플러스|에어|울트라|Pro|Plus|Air|Ultra|Max|\\d{1,3}(?:인치)?)){0,3}|(?:테일러드|화이트\\s*실크|라운드넥|와이드|포인티드\\s*토|스퀘어\\s*토|가죽|리넨|린넨|오버핏|캐시미어|무선|로봇|게이밍|저소음|경량|실크)[ \\t]+(?:'+products+'))(?![A-Za-z0-9])','giu');
function plainProductMatches(value){
  return [...String(value).matchAll(plain)].map(m=>({start:m.index,end:m.index+m[0].length,query:productQuery(m[0])})).filter(m=>m.query);
}

const ROOT='[data-milo-smart-article]';
const TAG='[data-milo-smart-tag]';
const SKIP='a,pre,code,script,style,textarea,input,button,select,form,nav,svg,iframe,figcaption,[hidden],[contenteditable="true"],[data-milo-smart-ignore],'+TAG;
const revision=new WeakMap();
const isSkip=el=>!el||!!el.closest(SKIP);
const scope=(el,root)=>{const block=el.closest('p,li,td,th,h1,h2,h3,h4,h5,h6,blockquote');return block&&root.contains(block)?block:el;};
const titleFor={map:'네이버 지도',place:'네이버 지도',finance:'네이버 증권',phone:'전화 걸기'};
function group(kind,query,href){
  const span=document.createElement('span');
  span.dataset.miloSmartTag=kind;
  span.className='milo-smart-tag';
  span.setAttribute('role','group');span.setAttribute('aria-label',query+' 관련 검색');
  const name=document.createElement('span');name.className='milo-smart-tag-name';name.textContent=query;span.append(name);
  const choices=kind==='product'?Object.entries(productSearchURLs(query)).map(([site,url])=>[site==='naver'?'네이버 검색':'쿠팡 검색',url]):[[titleFor[kind],href]];
  for(const [label,url] of choices){
    const a=document.createElement('a');a.href=url;a.textContent=label;a.setAttribute('aria-label',query+' · '+label);
    if(kind!=='phone'){a.target='_blank';a.rel='noopener noreferrer';}
    span.append(a);
  }
  return span;
}
function augment(root){
  if(!root.isConnected||root.closest('[hidden]'))return;
  if(root.parentElement?.closest(ROOT))return;
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode()){const n=walker.currentNode;if(!isSkip(n.parentElement)&&n.data.trim())nodes.push(n);}
  // Track original node identity and content. No React-owned text or element
  // is replaced, split, or moved; only independent tag groups are appended.
  const old=revision.get(root);
  if(old&&old.length===nodes.length&&nodes.every((n,i)=>old[i][0]===n&&old[i][1]===n.data))return;
  root.querySelectorAll(TAG).forEach(t=>t.remove());
  revision.set(root,nodes.map(n=>[n,n.data]));
  const seen=new WeakMap();let count=0;
  function add(block,kind,q,href){
    if(!block||isSkip(block)||count>=32||!q||!root.contains(block))return;
    if(block.matches('a,table,thead,tbody,tr,ul,ol,dl,select,option'))return;
    const key=kind+':'+q.toLowerCase().replace(/\s+/g,'');
    const set=seen.get(block)||new Set();if(set.has(key)||(kind==='product'&&[...set].some(k=>k.startsWith('product:')&&k.slice(8).includes(key.slice(8)))))return;
    set.add(key);seen.set(block,set);count++;block.append(group(kind,q,href));
  }
  // Gather before appending so all matching uses only original content.
  const plans=[];
  for(const block of root.querySelectorAll('p,li,td,th,h1,h2,h3,h4,h5,h6,strong,em')){
    if(isSkip(block)||block.querySelector('a,pre,code,ul,ol,table,p,h1,h2,h3,h4,h5,h6'))continue;
    const raw=block.textContent.trim(),label=raw.match(explicitLabel),place=raw.match(placeLabels);
    if(place&&!/[<>\[\]{}\/]|(?:https?:|예시|미정|확인 필요)/i.test(place[1]))plans.push([scope(block,root),'place',place[1].trim(),mapURL(place[1].trim())]);
    if(label||/^H[1-6]$|^TH$|^STRONG$|^EM$/.test(block.tagName)){
      const q=productQuery(label?label[1]:raw,{explicit:!!label});if(q)plans.push([scope(block,root),'product',q]);
    }
  }
  for(const node of nodes){
    const block=scope(node.parentElement,root);
    for(const m of smartLinkMatches(node.data))plans.push([block,m.kind,m.text,m.href]);
    for(const m of plainProductMatches(node.data))plans.push([block,'product',m.query]);
    for(const line of node.data.split(/\n/)){
      const raw=line.trim().replace(/^[-•]\s*/,''),label=raw.match(explicitLabel),place=raw.match(placeLabels);
      if(label){const q=productQuery(label[1],{explicit:true});if(q)plans.push([block,'product',q]);}
      if(place&&!/[<>\[\]{}\/]|(?:https?:|예시|미정|확인 필요)/i.test(place[1]))plans.push([block,'place',place[1].trim(),mapURL(place[1].trim())]);
    }
  }
  for(const p of plans)add(...p);
}
let queued=false;
function scan(){
  queued=false;
  document.querySelectorAll(ROOT).forEach(root=>{try{augment(root)}catch(e){console.warn('Milo smart tags:',e.message)}});
}
function schedule(){if(!queued){queued=true;requestAnimationFrame(scan)}}
function start(){
  if(document.documentElement.dataset.miloSmartTags==='v1')return;
  document.documentElement.dataset.miloSmartTags='v1';
  const css=document.createElement('link');css.rel='stylesheet';css.href='/milo-smart-tags.css?v=1';document.head.append(css);
  schedule();
  new MutationObserver(records=>{
    for(const record of records){
      const target=record.target.nodeType===1?record.target:record.target.parentElement;
      if(target?.closest(TAG))continue;
      if(record.type==='characterData'&&target?.closest(ROOT)){schedule();break}
      if(record.type==='childList'){
        const nodes=[...record.addedNodes,...record.removedNodes];
        if(nodes.length&&nodes.every(n=>n.nodeType===1&&n.matches(TAG)))continue;
        if(target?.closest(ROOT)||nodes.some(n=>n.nodeType===1&&(n.matches(ROOT)||n.querySelector(ROOT)))){schedule();break}
      }
    }
  }).observe(document.body,{childList:true,subtree:true,characterData:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
