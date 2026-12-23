import type {ShopImage,ShopProduct} from './downshop-data';
const files:Record<string,string>={'즉석밥':'rice','면·라면':'noodles','간편식':'ready-meal','죽':'porridge','떡':'rice-cake','생활용품':'household','기타':'other'};
export function categoryRepresentative(category:string):ShopImage{
 const file=files[category]||files['기타'];
 return {url:'/images/downshop-category/'+file+'.webp',status:'illustration',description:'카테고리 대표 AI 연출 이미지 · 실제 상품 사진 아님'};
}
export function displayShopImage(item:Pick<ShopProduct,'category'|'image'>,failed:string[]=[]):ShopImage|null{
 const primary=item.image;
 if(primary?.url&&primary.status!=='pending'&&!failed.includes(primary.url))return primary;
 const fallback=categoryRepresentative(item.category);
 return fallback.url&&!failed.includes(fallback.url)?fallback:null;
}
