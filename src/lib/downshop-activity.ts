const KEY='downshop_activity_v1';
export type Activity={views:Record<string,number>;clicks:Record<string,number>};
export function readActivity():Activity{try{const v=JSON.parse(localStorage.getItem(KEY)||'{}');return {views:v.views||{},clicks:v.clicks||{}}}catch{return {views:{},clicks:{}}}}
export function recordActivity(id:string,type:'view'|'click',seller?:string):Activity{
 const data=readActivity(),map=type==='view'?data.views:data.clicks;map[id]=(Number(map[id])||0)+1;
 try{localStorage.setItem(KEY,JSON.stringify(data))}catch{}
 try{fetch('/api/downshop/activity/'+encodeURIComponent(id)+'/'+type,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,type,...(seller?{seller}:{})}),keepalive:true}).catch(()=>{})}catch{}
 return data;
}
