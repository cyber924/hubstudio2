import {useMemo,useState} from 'react';
import {useIndexAudit,AuditResultView,type AuditResult} from './IndexAudit';

type Article={id:string;title?:string;publishedArticleId?:string;content?:{title?:string}};
const pathOf=(article:Article)=>'/blog/'+encodeURIComponent(article.publishedArticleId||article.id);
function statusOf(result?:AuditResult){
 if(!result)return '미점검';
 if(result.http===null)return '확인 필요';
 if(result.http!==200)return String(result.http);
 if(result.redirected)return '주소 이동';
 if(result.noindex===true)return 'noindex';
 if(result.sitemap===false)return '사이트맵 누락';
 if(result.noindex===null||result.sitemap===null)return '확인 필요';
 if(!result.canonical)return '표준 주소 확인';
 try{if(new URL(result.canonical,result.url).href!==result.url)return '표준 주소 불일치';}catch{return '표준 주소 확인';}
 return '통과';
}
const badge=(status:string)=>status==='통과'?'bg-emerald-100 text-emerald-800':status==='미점검'?'bg-neutral-100 text-neutral-600':status==='확인 필요'?'bg-amber-100 text-amber-800':'bg-rose-100 text-rose-800';
export default function ContentAuditManager({articles,loading,error,onReload,onReport}:{articles:Article[];loading:boolean;error:string|null;onReload:()=>void;onReport:(text:string)=>Promise<string>}){
 const audit=useIndexAudit('https://downnara.store');
 const [miloReport,setMiloReport]=useState(''),[reportBusy,setReportBusy]=useState(false);
 const [filter,setFilter]=useState('전체'),[query,setQuery]=useState(''),[page,setPage]=useState(1);
 const rows=useMemo(()=>articles.map(article=>({article,path:pathOf(article),result:audit.results[pathOf(article)],status:statusOf(audit.results[pathOf(article)])})),[articles,audit.results]);
 const passed=rows.filter(row=>row.status==='통과').length;
 const unchecked=rows.filter(row=>row.status==='미점검').length;
 const issues=rows.length-passed-unchecked;
 const visible=rows.filter(row=>((filter==='전체')||(filter==='문제'&&row.status!=='통과'&&row.status!=='미점검')||row.status===filter)&&(!query.trim()||(row.article.content?.title||row.article.title||'').toLowerCase().includes(query.trim().toLowerCase())));
 const total=Math.max(1,Math.ceil(visible.length/10)),current=Math.min(page,total);
 async function requestReport(text:string){setReportBusy(true);setMiloReport('');try{setMiloReport(await onReport(text));}catch(error){setMiloReport('마일로 보고 실패: '+(error instanceof Error?error.message:'다시 시도해 주세요.'));}finally{setReportBusy(false);}}
 function report(){
  const checked=rows.filter(row=>row.result);
  const problem=checked.filter(row=>row.status!=='통과').slice(0,12);
  const detail=problem.map(row=>row.status+' '+row.result!.url).join(' / ');
  void requestReport('다운나라스토어 공개 기사 자체 점검 결과를 보고해줘. 확인된 수치와 미확인 사항을 구분하고 기사나 설정은 변경하지 마. 구글 색인 여부와 robots.txt, 본문 품질은 확인하지 않았으니 단정하지 마. 전체 '+rows.length+'건, 점검 '+checked.length+'건, 통과 '+passed+'건, 확인 필요·문제 '+issues+'건, 미점검 '+unchecked+'건. '+(detail||'확인된 문제 주소 없음.'));
 }
 return <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
  <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold text-[#B23B1E]">관리자 전용</p><h1 className="text-2xl font-bold mt-1">콘텐츠 관리</h1><p className="text-sm text-neutral-500 mt-2">공개 기사와 사이트맵을 자체 기준으로 점검합니다.</p></div><button type="button" onClick={()=>{setMiloReport('');onReload();}} disabled={loading||!!audit.progress||reportBusy} className="border rounded-lg px-3 py-2 text-sm">목록 새로고침</button></div>
  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-5">{[['전체',rows.length],['통과',passed],['문제·확인 필요',issues],['미점검',unchecked]].map(([name,count])=><div key={name} className="bg-white border rounded-xl p-3"><div className="text-xs text-neutral-500">{name}</div><strong className="text-xl">{count}</strong></div>)}</div>
  <div className="flex flex-wrap gap-2 mt-5"><button type="button" disabled={loading||!rows.length||!!audit.progress||reportBusy} onClick={()=>{setMiloReport('');void audit.runMany(rows.map(row=>row.path));}} className="rounded-lg bg-neutral-900 text-white px-4 py-2 text-sm disabled:opacity-50">전체 일괄 점검</button><button type="button" disabled={!rows.some(row=>row.result)||!!audit.progress||reportBusy} onClick={report} className="border rounded-lg px-4 py-2 text-sm disabled:opacity-50">{reportBusy?'마일로 보고 중…':'마일로에게 결과 보고'}</button><span role="status" className="text-sm self-center">{audit.progress}</span></div>
  {miloReport&&<section aria-label="마일로 점검 보고" className="mt-4 bg-emerald-50 border border-emerald-200 rounded-xl p-4"><h2 className="font-bold text-sm">마일로 점검 보고</h2><p className="text-sm whitespace-pre-wrap mt-2">{miloReport}</p></section>}
  <p className="text-xs text-neutral-500 mt-2">점검 결과는 현재 화면에만 남습니다. 응답이 불확실하면 재확인하세요.</p>
  <div className="flex flex-wrap gap-2 mt-5"><input value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} aria-label="기사 제목 검색" placeholder="기사 제목 검색" className="border rounded-lg px-3 py-2 text-sm flex-1 min-w-[180px]"/><select aria-label="점검 결과 필터" value={filter} onChange={e=>{setFilter(e.target.value);setPage(1);}} className="border rounded-lg px-3 py-2 text-sm"><option>전체</option><option>문제</option><option>통과</option><option>미점검</option></select></div>
  {error&&<p role="alert" className="mt-4 text-red-700">{error}</p>}{loading&&<p className="mt-4">공개 기사를 불러오는 중입니다.</p>}
  {!loading&&!error&&!rows.length&&<p className="mt-4">공개 기사가 없습니다.</p>}
  <div className="mt-4 space-y-2">{visible.slice((current-1)*10,current*10).map(row=><article key={row.path} className="bg-white border rounded-xl p-4"><div className="flex flex-wrap items-center gap-2"><span className={'rounded-full px-3 py-1 text-xs font-bold '+badge(row.status)}>{row.status}</span><h2 className="font-semibold text-sm flex-1 min-w-[160px]">{row.article.content?.title||row.article.title||'제목 없음'}</h2><button type="button" disabled={!!audit.progress||reportBusy} onClick={()=>{setMiloReport('');void audit.run(row.path);}} className="border rounded-lg px-3 py-2 text-xs disabled:opacity-50">AI 점검</button></div>{row.result&&<details className="mt-2"><summary className="cursor-pointer text-xs text-neutral-600">점검 상세</summary><AuditResultView result={row.result} onExplain={(text)=>void requestReport(text)}/></details>}</article>)}</div>
  {total>1&&<nav aria-label="콘텐츠 관리 페이지" className="flex justify-center gap-4 mt-5"><button type="button" disabled={current<=1} onClick={()=>setPage(current-1)} className="border rounded px-3 py-1 disabled:opacity-40">이전</button><span>{current} / {total}</span><button type="button" disabled={current>=total} onClick={()=>setPage(current+1)} className="border rounded px-3 py-1 disabled:opacity-40">다음</button></nav>}
 </main>;
}
