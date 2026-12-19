import {createFirestoreRest} from './firestore-rest';
import {saveProject,publishProject,loadProject} from './content-store';
import {dailyDecision} from './daily-state';
const driver=createFirestoreRest();
const settingsName='settings_v2'; // Enable by default once; subsequent explicit OFF is respected.
const adminEmail='cyber924@naver.com';
const isDailyAdmin=(u:any)=>u?.email?.toLowerCase()===adminEmail;
let completedDay='';
const key=(uid:string,name:string)=>`review_hub2_${uid}_milo_daily_${name}`;
const data=(uid:string,name:string,text:string)=>({ownerId:uid,sourceSite:'hub2',articleId:`hub2_${uid}_milo_daily`,recordType:'reviewMessage',messageId:name,role:'assistant',kind:'report',text,createdAt:new Date().toISOString(),resultJson:'{}'});
export async function dailyEnabled(){const u=driver.user();if(!isDailyAdmin(u))return false;const d=await driver.get('contentProjects',key(u.uid,settingsName));return d?.text!=='disabled';}
export async function setDailyEnabled(enabled:boolean){const u=driver.user();if(!isDailyAdmin(u))throw new Error('관리자만 매일 발행을 설정할 수 있습니다.');const id=key(u.uid,settingsName),old=await driver.get('contentProjects',id);await driver.write('contentProjects',id,data(u.uid,settingsName,enabled?'enabled':'disabled'),old?._updateTime,!old);}
export async function dailyStatus(){const u=driver.user(),date=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});return Promise.all([0,1,2].map(async n=>{const d=await driver.get('contentProjects',key(u.uid,`${date}_${n}`));return d?.text||'대기';}));}
const subjects=[['제주 바다 산책','강릉 해변 여행','경주 골목 산책','부산 바다 여행','전주 한옥 산책','춘천 호수 여행'],['제주 애월 부모님 흑돼지 맛집 추천','부산 시장 먹거리 맛집 추천','강릉 바다뷰 카페 추천','전주 베이커리 카페 추천','경주 가족 한식 맛집 추천','서울 친구와 가기 좋은 브런치 맛집 추천'],['생활 공간 정리','여유로운 주말 습관','여행 준비 체크리스트','계절별 집안 관리','사진으로 기록하는 일상','하루를 위한 시간 관리']];
let busy=false;
export async function processDaily(images:any[],remote:(path:string,opts:RequestInit)=>Promise<Response>){
 if(busy)return false;
 const u=driver.user();
 if(!isDailyAdmin(u))return false;
 const now=new Date(),date=now.toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),dayKey=u.uid+':'+date;
 const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Seoul',hour:'2-digit',hourCycle:'h23'}).format(now));
 if(hour<8||completedDay===dayKey||!images.length)return false;
 busy=true;
 let changed=false,done=0;
 try{
  const n=Math.floor(Date.parse(date+'T00:00:00Z')/86400000);
  const errors:string[]=[];
  for(let i=0;i<3;i++){
   if(driver.user().uid!==u.uid)break;
   try{
   if(!await dailyEnabled())break;
   const name=`${date}_${i}`,id=key(u.uid,name),projectId=`daily_${u.uid}_${date.replace(/-/g,'')}_${i}`;
   const previous=await driver.get('contentProjects',id);
   const decision=dailyDecision(previous,Date.now());
   if(decision==='done'){done++;continue;}
   if(decision==='wait')continue;
   // Claim with the Firestore update-time precondition so separate tabs cannot run the same slot.
   try{
    await driver.write('contentProjects',id,data(u.uid,name,'생성 중'),previous?._updateTime,!previous);
    changed=true;
    window.dispatchEvent(new Event('hub2-daily-update'));
   }catch(e:any){if(e.status===409||e.status===412)continue;throw e;}
   try{
    const published=await driver.get('publishedContents',projectId);
    if(published?.ownerId===u.uid && published.status==='published' && published.visibility==='public'){
     const current=await driver.get('contentProjects',id);
     await driver.write('contentProjects',id,data(u.uid,name,'발행 완료 · '+(published.title||'')),current?._updateTime);
     done++;
     window.dispatchEvent(new Event('hub2-daily-update'));
     continue;
    }
    // A previous run may have saved a draft before it was interrupted.
    const draft=await driver.get('contentProjects',projectId);
    let saved:any;
    if(draft){
     const existing=await loadProject(projectId);
     saved=await publishProject(existing);
    }else{
     const topic=subjects[i][n%subjects[i].length]+' — '+['초보자를 위한 실용 가이드','여유롭게 즐기는 방법','준비와 선택의 기준'][Math.floor(n/6)%3];
     const imageList=images.slice(i*2,i*2+2).length?images.slice(i*2,i*2+2):images.slice(0,2);
     const metadata=imageList.map(({id,title,tags,category,analysis,visibility,sourceProject})=>({id,title,tags,category,analysis,visibility,sourceProject}));
     const response=await remote('/api/blog/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topic,keyword:topic,imageIds:metadata.map(x=>x.id),images:metadata,daily:true})});
     const generated=await response.json();
     if(!response.ok||generated.error||!generated.content?.sections?.length)throw Error(generated.error?.message||'글 생성 실패');
     generated.id=projectId;
     saved=await saveProject(generated,undefined,true);
     saved=await publishProject(saved);
    }
    const current=await driver.get('contentProjects',id);
    await driver.write('contentProjects',id,data(u.uid,name,'발행 완료 · '+saved.title),current?._updateTime);
    done++;
    window.dispatchEvent(new Event('hub2-daily-update'));
   }catch(e){
    if(driver.user().uid!==u.uid)throw e;
    errors.push(`${['여행','맛집','생활'][i]}: ${e instanceof Error?e.message:'생성 실패'}`);
    const current=await driver.get('contentProjects',id);
    await driver.write('contentProjects',id,data(u.uid,name,'확인 필요 · '+(e instanceof Error?e.message:'생성 실패')),current?._updateTime);
    window.dispatchEvent(new Event('hub2-daily-update'));
   }
   }catch(e){
    errors.push(`${['여행','맛집','생활'][i]}: ${e instanceof Error?e.message:'처리 실패'}`);
    window.dispatchEvent(new Event('hub2-daily-update'));
   }
  }
  if(done===3)completedDay=dayKey;
  if(errors.length)throw new Error(errors.join(' · '));
  return changed;
 }finally{busy=false;}
}

