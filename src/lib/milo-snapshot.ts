import {createFirestoreRest} from './firestore-rest';
import {type OperationReport} from './milo-operations-data';
const driver=createFirestoreRest();
const account=()=>{const u=driver.user();if(u.email?.toLowerCase()!=='cyber924@naver.com')throw Error('관리자만 운영 현황을 이용할 수 있습니다.');return u};
const key=(uid:string)=>'review_hub2_'+uid+'_milo_snapshot_summary';
export async function readSnapshot():Promise<OperationReport|null>{
 const u=account();const d=await driver.get('contentProjects',key(u.uid));if(!d)return null;
 if(d.ownerId!==u.uid)throw Error('저장 보고서 권한 오류');
 const r=JSON.parse(d.resultJson);return Array.isArray(r.sections)&&r.checkedAt?r:null;
}
export async function saveSnapshot(report:OperationReport){
 const u=account(),id=key(u.uid),old=await driver.get('contentProjects',id);
 const previous=old?JSON.parse(old.resultJson):null;
 const sections=new Map((previous?.sections||[]).map((s:any)=>[s.scope,s]));
 for(const s of report.sections)sections.set(s.scope,{...s,checkedAt:report.checkedAt,rows:s.rows.slice(0,100)});
 const next={checkedAt:report.checkedAt,sections:[...sections.values()]};
 if(account().uid!==u.uid)throw Error('계정 변경');
 await driver.write('contentProjects',id,{ownerId:u.uid,sourceSite:'hub2',articleId:'hub2_'+u.uid+'_milo_snapshot',recordType:'reviewMessage',messageId:'summary',role:'assistant',kind:'report',text:'운영 현황 저장본',createdAt:report.checkedAt,resultJson:JSON.stringify(next)},old?._updateTime,!old);
 window.dispatchEvent(new Event('milo-snapshot'));
 return next as OperationReport;
}
