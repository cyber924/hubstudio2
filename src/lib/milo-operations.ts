import {type OperationReport,type Section,type Scope,scopes,contentSection,shopSection,restaurantSection,publicArticles,unavailable,kstDay} from './milo-operations-data';
import {matchRestaurants} from './restaurants';
import {auth} from './firebase';
import {loadAdminProducts} from './downshop-store';
import {dailyEnabled,dailyStatus} from './daily';

const ADMIN='cyber924@naver.com';
const isAdmin=()=>auth.currentUser?.email?.toLowerCase()===ADMIN;
async function readJson(path:string){const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(20000)});if(!r.ok)throw new Error('HTTP '+r.status);return r.json();}
function requireItems(data:any){if(!Array.isArray(data?.items))throw new Error('응답 형식 오류');return data.items;}
const sourceError=(e:unknown)=>e instanceof Error?e.message:'조회 실패';
type Options={requested?:Scope[];images?:any[];loadOwned?:()=>Promise<any>;allowAdmin?:boolean};
export async function collectOperations(options:Options={}):Promise<OperationReport>{
 const now=Date.now(),uid=auth.currentUser?.uid,admin=!!options.allowAdmin&&isAdmin();
 const want=options.requested?.filter(x=>scopes.includes(x))||['overview'];
 const all=want.includes('overview')||want.includes('reports');
 const chosen=all?scopes.filter(x=>x!=='overview'&&x!=='reports'):want;
 let articlePromise:Promise<any[]>|undefined,shopPromise:Promise<any[]>|undefined;
 const articles=()=>articlePromise ||= readJson('/api/blog/public').then(requireItems);
 const products=()=>shopPromise ||= (admin?loadAdminProducts():readJson('/api/downshop/products').then(requireItems));
 const tasks:Record<string,()=>Promise<Section>>={
 content:async()=>{const s=contentSection(await articles(),now);if(admin&&options.loadOwned){try{const owned=requireItems(await options.loadOwned());s.metrics.push({label:'내 작업실 초안·미발행',value:owned.filter((p:any)=>p.status!=='published').length});}catch(e){s.status='partial';s.note+=' 내 보관함 조회 실패 ('+sourceError(e)+')';}}return s;},
 shop:async()=>shopSection(await products(),now,admin),
 restaurants:async()=>restaurantSection(await articles(),matchRestaurants,now),
 images:async()=>{const a=publicArticles(await articles(),now);const images=options.images||[];const uses=new Map<string,number>();let missing=0;for(const p of a){const s=p.content?.sections||[];if(s.length&&!s.some((v:any)=>v.imageId))missing++;for(const x of s)if(x.imageId)uses.set(x.imageId,(uses.get(x.imageId)||0)+1);}const publicImages=images.filter(i=>i.visibility==='public');return {scope:'images',source:'공개 기사 이미지 참조 · 현재 이미지허브 목록',status:'partial',metrics:[{label:'현재 화면의 공개 이미지',value:publicImages.length},{label:'공개 기사 참조 이미지 ID',value:uses.size},{label:'반복 사용 이미지 ID',value:[...uses.values()].filter(n=>n>1).length},{label:'이미지 참조 없는 기사',value:missing}],rows:publicImages.map(i=>({id:i.id,title:i.title||i.id,detail:(i.category||'분류 미확인')+' · '+(uses.get(i.id)||0)+'회 기사 참조'})),note:'이미지허브 전체 원본 수량 및 실제 파일 품질은 이 목록만으로 확정할 수 없습니다.'};},
 daily:async()=>{const a=publicArticles(await articles(),now),day=kstDay(now),today=a.filter(p=>p.id.startsWith('daily_')&&kstDay(p.publishedAt||p.updatedAt||p.createdAt)===day);let rows:string[]|null=null,enabled:boolean|null=null,note='기존 관리자 로그인 후 오전 8시 경과 시 발행 방식 유지.';if(admin){try{[enabled,rows]=await Promise.all([dailyEnabled(),dailyStatus()]);}catch(e){note+=' 관리자 예약 기록 미확인 ('+sourceError(e)+')';}}else note+=' 관리자 예약 기록은 로그인 후 조회할 수 있습니다.';return {scope:'daily',source:'공개 발행 DB · 관리자 일일 기록',status:rows?'ok':'partial',metrics:[{label:'오늘 자동 발행 공개 확인',value:today.length},{label:'설정',value:enabled===null?'미확인':enabled?'활성화':'꺼짐'},...(rows?rows.map((value,i)=>({label:['여행','맛집','생활'][i],value})):[])],rows:today.map(p=>({id:p.id,title:p.title||p.content?.title,detail:kstDay(p.publishedAt||p.updatedAt||p.createdAt),href:'/blog/'+encodeURIComponent(p.id)})),note};},
 seo:async()=>{const a=publicArticles(await articles(),now);let urls=0,robots='미확인',checks:Record<string,string>={};const load=async(path:string)=>{const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('HTTP '+r.status);return r.text()};const [sm,rb,html]=await Promise.allSettled([load('/sitemap.xml'),load('/robots.txt'),a[0]?load('/blog/'+encodeURIComponent(a[0].id)):Promise.reject(Error('기사 없음'))]);if(sm.status==='fulfilled')urls=(sm.value.match(/<loc>/g)||[]).length;if(rb.status==='fulfilled')robots=/Sitemap:/i.test(rb.value)?'사이트맵 선언 확인':'사이트맵 선언 미확인';if(html.status==='fulfilled'){const doc=new DOMParser().parseFromString(html.value,'text/html');for(const [name,selector] of [['제목','title'],['OG 제목','meta[property="og:title"]'],['canonical','link[rel="canonical"]'],['구조화 데이터','script[type="application/ld+json"]'],['서버 본문','#root h1']])checks[name]=doc.querySelector(selector)?'확인':'누락';}return {scope:'seo',source:'실제 운영 sitemap.xml · robots.txt · 최신 기사 HTML',status:'partial',metrics:[{label:'사이트맵 URL',value:sm.status==='fulfilled'?urls:'조회 실패'},{label:'robots.txt',value:robots},...Object.entries(checks).map(([label,value])=>({label,value})),{label:'Google 실제 색인',value:'파운드 인증 조회 필요'},{label:'모바일 속도',value:'별도 측정 필요'}],rows:a.slice(0,10).map(p=>({id:p.id,title:p.content?.title||p.title,detail:'공개 URL · 실제 색인 미확인',href:'/blog/'+encodeURIComponent(p.id)})),note:'기술 SEO 확인과 Google 실제 색인은 별개입니다. 기존 파운드 Search Console의 비공개 인증 결과를 자동으로 읽을 권한은 아직 확인되지 않았습니다.'};},
 ads:async()=>({scope:'ads',source:'기존 마일로 광고 지면 및 다운샵 판매처 연결',status:'partial',metrics:[{label:'등록된 기사 상세 지면',value:'downnara-detail'},{label:'광고 노출·클릭·매출',value:'광고센터 권한 필요'}],rows:[{id:'ad-slot',title:'기사 상세 광고 지면',detail:'기존 광고센터에서 관리'},{id:'shop-links',title:'다운샵',detail:'판매처 링크·가격 정보는 상품 관리에서 확인',href:'/shop'}],note:'광고 지면 설정은 확인했으나 실제 광고 실적·제휴 수익은 검증된 통계 연동 전에는 표시하지 않습니다.'})
 };
 const sections=await Promise.all([...new Set(chosen)].filter(x=>tasks[x]).map(async s=>{try{return await tasks[s]()}catch(e){return unavailable(s,'운영 조회',sourceError(e))}}));
 if(admin&&auth.currentUser?.uid!==uid)throw Error('로그인 계정이 변경되어 조회를 중단했습니다.');
 return {checkedAt:new Date(now).toISOString(),sections};
}
