import {getApp} from 'firebase/app';
import {collection,doc,getDocs,getDocFromServer,runTransaction} from 'firebase/firestore';
import {getDownloadURL,getStorage,ref,uploadBytes} from 'firebase/storage';
import {auth,db} from './firebase';
import {mergeProducts,publicItem,validProduct,seedUrl,researchUrl,mergeResearchProducts,type ShopProduct,type ShopCatalog} from './downshop-data';
import {priceMetadata} from './downshop-presentation';
const ADMIN='cyber924@naver.com';
const privateCollection='downShopPrivate',publicCollection='downShopPublic';
const bucket='gs://studio-9240700230-1dd9a.firebasestorage.app';
function requireAdmin(){const user=auth.currentUser;if(!user||user.email?.toLowerCase()!==ADMIN)throw new Error('기존 다운나라스토어 관리자 계정으로 로그인해 주세요.');return user}
export async function loadAdminProducts(){requireAdmin();const [res,snap]=await Promise.all([fetch(seedUrl),getDocs(collection(db,privateCollection))]);if(!res.ok)throw new Error('기본 상품 목록을 읽을 수 없습니다.');const seed=await res.json() as ShopCatalog;return mergeProducts(seed.items,snap.docs.map(d=>d.data() as ShopProduct),true)}
export async function saveProducts(items:ShopProduct[]){
 requireAdmin();for(const p of items){const errors=validProduct(p);if(errors.length)throw new Error(`${p.name}: ${errors.join(' ')}`)}
 let saved=0;
 for(let i=0;i<items.length;i+=100){const chunk=items.slice(i,i+100);requireAdmin();try{
  await runTransaction(db,async tx=>{
   const snapshots=await Promise.all(chunk.map(p=>tx.get(doc(db,privateCollection,p.id))));
   for(let k=0;k<chunk.length;k++){const item=chunk[k],current=snapshots[k].data();if((current?.updatedAt||'')!==(item.updatedAt||''))throw new Error(`${item.name}: 다른 곳에서 수정되었습니다. 목록을 새로고침하고 다시 확인해 주세요.`)}
   const updatedAt=new Date().toISOString();for(const [k,item] of chunk.entries()){const old=snapshots[k].data() as ShopProduct|undefined;const meta=priceMetadata(old,item,updatedAt);const data={...item,updatedAt,...(!old&&!/^ds-\d{3}$/.test(item.id)?{createdAt:updatedAt}:{}),...(meta?{priceMeta:meta}:{})};tx.set(doc(db,privateCollection,item.id),data);tx.set(doc(db,publicCollection,item.id),publicItem(data))}
  });saved+=chunk.length;
 }catch(e:any){throw new Error(`${saved}개 저장 완료 후 실패: ${e?.message||'저장 실패'}. 목록을 새로고침하고 다시 확인해 주세요.`)}}return saved;
}
export async function uploadProductImage(id:string,file:File){requireAdmin();if(!/^[A-Za-z0-9_-]{1,80}$/.test(id))throw new Error('상품 ID를 확인해 주세요.');if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size===0||file.size>5*1024*1024)throw new Error('JPG·PNG·WebP 이미지, 파일당 5MB 이하만 가능합니다.');const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const target=ref(getStorage(getApp(),bucket),`downshop/products/${id}/${crypto.randomUUID()}.${ext}`);await uploadBytes(target,file,{contentType:file.type});return getDownloadURL(target)}

export async function verifyProduct(id:string){requireAdmin();const [a,b]=await Promise.all([getDocFromServer(doc(db,privateCollection,id)),getDocFromServer(doc(db,publicCollection,id))]);return {private:a.data() as ShopProduct|undefined,public:b.data()};}
export async function removeTestProduct(id:string){requireAdmin();if(!/^milo-test-[a-z0-9-]+$/.test(id))throw Error('테스트 전용 상품만 정리할 수 있습니다.');await runTransaction(db,async tx=>{const a=doc(db,privateCollection,id),b=doc(db,publicCollection,id);const [x,y]=await Promise.all([tx.get(a),tx.get(b)]);if(!x.exists()||!x.data().hidden||x.data().source?.name!=='마일로 QA 테스트'||(y.exists()&&!y.data().hidden))throw Error('비공개 테스트 상품 아님');tx.delete(a);tx.delete(b)});const check=await verifyProduct(id);if(check.private||check.public)throw Error('삭제 결과 미확인');}

// Both the workspace and Milo use the same transactional write and authoritative re-read.
export async function saveVerifiedProduct(next:ShopProduct){
 await saveProducts([next]);const check=await verifyProduct(next.id);
 const offers=(p:ShopProduct)=>JSON.stringify(p.offers.map(o=>Object.entries(o).sort()));
 if(!check.private||!check.public||offers(check.private)!==offers(next)||check.private.name!==next.name||!!check.private.hidden!==!!next.hidden)throw Error('DB 저장 후 재조회 결과가 일치하지 않습니다. 상품 목록을 확인해 주세요.');
 if(next.hidden?check.public.hidden!==true:(check.public.offers||[]).some((o:any)=>o.kind!=='actual'))throw Error('공개 상품 DB 검증 실패');
 return check.private;
}

export async function importResearchPrices(){
 requireAdmin();
 const [items,res]=await Promise.all([loadAdminProducts(),fetch(researchUrl,{cache:'no-store'})]);
 if(!res.ok)throw Error('가격 조사 자료를 읽지 못했습니다.');
 const research=await res.json();const next=mergeResearchProducts(items,research,true);
 let saved=0;const failures:string[]=[];
 for(let i=0;i<next.length;i+=10){const chunk=next.slice(i,i+10);await saveProducts(chunk);
  const checks=await Promise.all(chunk.map(async p=>{try{const data=await verifyProduct(p.id);const expected=p.offers.filter(o=>o.kind==='actual');const matches=(a:any[],b:any[])=>a.length===b.length&&a.every(o=>b.some(x=>Object.keys(o).every(k=>o[k]===x[k])));
  if(!data.private||!data.public||!matches(p.offers,data.private.offers)||!matches(expected,data.public.offers||[]))throw Error('재조회 불일치');return true;}catch(e:any){failures.push(p.id+': '+e.message);return false;}}));saved+=checks.filter(Boolean).length;
 }
 return {saved,attempted:next.length,failures};
}
