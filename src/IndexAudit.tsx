"use client";
import {useCallback,useRef,useState} from 'react';

export type AuditResult={url:string;checkedAt:string;http:number|null;redirected:boolean;noindex:boolean|null;canonical:string|null;sitemap:boolean|null;error?:string};
const noindex=(value:string)=>/(?:^|[\s,:])(?:noindex|none)(?:$|[\s,])/i.test(value);
export function useIndexAudit(publicOrigin:string){
 const [results,setResults]=useState<Record<string,AuditResult>>({});
 const [progress,setProgress]=useState('');
 const active=useRef(false);
 const run=useCallback(async(path:string):Promise<AuditResult>=>{
  const url=new URL(path,publicOrigin).href;
  let result:AuditResult={url,checkedAt:new Date().toISOString(),http:null,redirected:false,noindex:null,canonical:null,sitemap:null};
  try{
   const [article,map]=await Promise.allSettled([
    fetch(path,{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)}),
    fetch('/sitemap.xml',{credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(15000)})
   ]);
   if(article.status==='fulfilled'){
    const r=article.value;result.http=r.status;result.redirected=r.redirected;
    if(r.ok&&/text\/html/i.test(r.headers.get('content-type')||'')){
     const html=new DOMParser().parseFromString(await r.text(),'text/html');
     const meta=Array.from(html.querySelectorAll('meta[name]')).filter(m=>/^(robots|googlebot)$/i.test(m.getAttribute('name')||'')).map(m=>m.getAttribute('content')||'').join(',');
     result.noindex=noindex(meta+','+(r.headers.get('x-robots-tag')||''));
     result.canonical=html.querySelector('link[rel~="canonical"]')?.getAttribute('href')||null;
    }
   } else result.error='기사 접속을 확인하지 못했습니다.';
   if(map.status==='fulfilled'&&map.value.ok){
    const xml=new DOMParser().parseFromString(await map.value.text(),'application/xml');
    if(!xml.querySelector('parsererror')){
     const locs=Array.from(xml.getElementsByTagNameNS('*','loc')).map(n=>n.textContent?.trim()||'');
     result.sitemap=locs.includes(url);
    }
   }
  }catch{result.error='페이지 또는 사이트맵을 확인하지 못했습니다.';}
  setResults(prev=>({...prev,[path]:result}));return result;
 },[publicOrigin]);
 const runMany=useCallback(async(paths:string[])=>{
  if(active.current)return;active.current=true;
  try{for(let i=0;i<paths.length;i++){setProgress((i+1)+' / '+paths.length+' 점검 중');await run(paths[i]);}}
  finally{active.current=false;setProgress('');}
 },[run]);
 return {results,progress,run,runMany};
}
export function AuditResultView({result,onExplain}:{result:AuditResult;onExplain?:(text:string)=>void}){
 const expected=new URL(result.url);
 let canonical='미확인';
 try{if(result.http===200&&result.noindex!==null)canonical=result.canonical?(new URL(result.canonical,result.url).href===expected.href?'경로 일치':'다른 주소'):'없음';}catch{canonical='형식 오류';}
 const verdict=result.http===null?'확인 필요':result.http!==200?'오류 '+result.http:result.redirected?'주소 이동 확인 필요':result.noindex===true?'noindex':result.sitemap===false?'사이트맵 누락':canonical==='다른 주소'||canonical==='형식 오류'?'표준 주소 확인 필요':result.noindex===null||result.sitemap===null||canonical!=='경로 일치'?'확인 필요':'기본 항목 통과';
 const lines=['기사 주소: '+result.url,'점검 시각: '+new Date(result.checkedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}),'페이지: '+(result.http===null?'미확인':String(result.http))+(result.redirected?' (이동됨)':''),'사이트맵: '+(result.sitemap===null?'미확인':result.sitemap?'포함':'미포함'),'noindex: '+(result.noindex===null?'미확인':result.noindex?'있음':'없음'),'표준 주소: '+canonical+(result.canonical?' · '+result.canonical:''),'자체 심의: '+verdict,...(result.error?[result.error]:[])];
 return <div role="status" style={{fontSize:'13px',lineHeight:1.7,marginTop:8}}>{lines.map(line=><div key={line}>{line}</div>)}<small>현재 브라우저 기준이며 구글봇 접근 결과와 다를 수 있습니다.</small><div>{onExplain&&<button type="button" onClick={()=>onExplain('이 기사 점검 결과를 설명해줘. 추측과 확인된 사실을 구분하고 글을 변경하지 마. '+lines.join(' / '))}>마일로에게 질문</button>}</div></div>;
}
