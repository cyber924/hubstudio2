import React from 'react';
import {MapPin, Phone, CalendarCheck} from 'lucide-react';
import {matchRestaurants,mapUrl,callUrl,restaurantFields} from './lib/restaurants';
export function RestaurantCards({content}:{content:Parameters<typeof matchRestaurants>[0]}){
 const profiles=matchRestaurants(content);
 if(!profiles.length)return null;
 return <section id="restaurant-info" aria-label="식당 정보" className="not-prose mt-10 overflow-hidden rounded-2xl border border-neutral-200 bg-white p-4 sm:p-6">
 <h2 className="text-xl font-bold text-neutral-900">이 글에 소개된 식당</h2><p className="mt-1 text-xs text-neutral-500">등록 매장 정보와 AI 추천 정보를 구분해 표시합니다. 영업시간과 가격, 전화번호 및 예약 가능 여부는 방문 전에 확인하세요.</p>
 <div className="mt-5 grid gap-4">{profiles.map(r=><article key={r.id} className="min-w-0 rounded-xl border border-neutral-200 p-4">
 <span className="text-xs font-semibold text-[#203a30]">{r.region} · {r.category}{r.origin==='ai'?' · AI 참고':''}</span><h3 className="mt-1 text-lg font-bold"><a href={mapUrl(r)} target="_blank" rel="noopener noreferrer">{r.name}</a></h3>
 <dl className="mt-3 grid gap-2 text-sm">{restaurantFields(r).map(([label,value])=><div key={label} className="grid grid-cols-[76px_1fr] gap-2"><dt className="text-neutral-500">{label}</dt><dd className="min-w-0 break-words text-neutral-800">{label==='주소'?<a className="text-[#087a42] underline" href={mapUrl(r)} target="_blank" rel="noopener noreferrer">{value}</a>:label==='전화번호'&&r.phone!=='확인 필요'?<a href={callUrl(r)} className="text-[#087a42] underline">{value}</a>:value}</dd></div>)}</dl>
 <div className="mt-4 flex flex-wrap gap-2">{r.phone!=='확인 필요'?<a className="flex flex-1 min-w-[108px] items-center justify-center gap-1 rounded-lg border border-neutral-200 p-2 text-xs font-semibold text-[#203a30]" href={callUrl(r)}><Phone size={15}/>전화 걸기</a>:<span className="flex flex-1 min-w-[108px] items-center justify-center gap-1 rounded-lg border border-neutral-200 p-2 text-xs text-neutral-500"><Phone size={15}/>전화번호 확인 필요</span>}<a className="flex flex-1 min-w-[108px] items-center justify-center gap-1 rounded-lg border border-neutral-200 p-2 text-xs font-semibold text-[#087a42]" href={mapUrl(r)} target="_blank" rel="noopener noreferrer"><MapPin size={15}/>네이버 지도</a><a className="flex flex-1 min-w-[108px] items-center justify-center gap-1 rounded-lg bg-[#203a30] p-2 text-xs font-semibold text-white" href={r.reservationUrl||mapUrl(r)} target="_blank" rel="noopener noreferrer"><CalendarCheck size={15}/>예약·대기 확인</a></div>
 <p className="mt-3 break-words text-xs text-neutral-500">{r.origin==='ai'?<span>{r.sourceName} · 전화하기 전 매장 정보를 확인하세요.</span>:<><a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">{r.sourceName}</a> · {r.checkedAt} 확인</>}</p>
 </article>)}</div></section>;
}
