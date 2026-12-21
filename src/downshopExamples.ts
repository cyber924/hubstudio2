// Screen-design samples only. These fictional offers must never be published as actual prices.
export type SampleComparison={mode:'example';reference:{seller:string;price:number;url:string;note:string};offers:Array<{seller:string;price:number;shipping:number|null}>};
const cj='https://www.cjthemarket.com/the/product/category-product-list?ctgrId=0018';
const data:Array<[string,number,string,string]>=[
 ['ds-005',4510,'농심몰','https://m.e-nongshim.com/product/detail.html?cate_no=61&display_group=1&product_no=2660'],
 ['ds-007',35496,'CJ더마켓',cj],['ds-009',4995,'CJ더마켓',cj],['ds-012',1980,'CJ더마켓',cj],
 ['ds-013',2988,'CJ더마켓',cj],['ds-015',11424,'CJ더마켓',cj],['ds-017',2888,'CJ더마켓',cj],
 ['ds-019',1173,'CJ더마켓',cj],['ds-021',2379,'CJ더마켓',cj],['ds-025',1980,'CJ더마켓',cj],
];
export const sampleComparisons:Record<string,SampleComparison>=Object.fromEntries(data.map(([id,price,seller,url],i)=>{
 const base=Math.max(1000,Math.ceil(price/100)*100);
 return [id,{mode:'example' as const,reference:{seller,price,url,note:'2026년 12월 22일 검색 자료 조회 · 원문 가격 시각 및 배송비 미확인'},offers:[
  {seller:'가상 판매처 A',price:base,shipping:3000},
  {seller:'가상 판매처 B',price:base+(i%3+2)*300,shipping:0},
  {seller:'가상 판매처 C',price:Math.max(500,base-300),shipping:null},
 ]}];
}));
