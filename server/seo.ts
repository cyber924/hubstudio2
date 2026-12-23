import { matchRestaurants, restaurantFields } from '../src/lib/restaurants.js';
import type { ArticleLink } from '../src/lib/public-discovery.js';

export const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]!);

export const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

export function stripMetadata(template: string) {
  return template.replace(/<meta\b[^>]*(?:name=["']description["']|property=["'](?:og:[^"']+|article:[^"']+)["'])[^>]*>/gi, '')
    .replace(/<link\b[^>]*rel=["']canonical["'][^>]*>/gi, '');
}

function readable(value: unknown) {return escapeHtml(value).replace(/^\s{0,3}#{1,6}\s+/gm, '').replace(/\*\*([^*]+)\*\*/g, '$1');}

export function articleBody(project: any, imageFor: (id: string) => string | undefined, related: ArticleLink[] = []) {
  const content = project.content || {};
  let restaurants: ReturnType<typeof matchRestaurants> = [];
  try { restaurants = matchRestaurants(content); } catch { /* Legacy malformed profiles must not block the article. */ }
  const restaurantHtml = restaurants.length ? `<section aria-label="식당 정보" class="my-8"><h2>이 글에 소개된 식당</h2><p>등록 매장 정보와 AI 참고 정보를 구분합니다. 방문 전에 확인하세요.</p>${restaurants.map(r => `<article><h3>${escapeHtml(r.name)}</h3><p>${escapeHtml(r.sourceName)}${r.checkedAt ? ' · ' + escapeHtml(r.checkedAt) : ''}</p><dl>${restaurantFields(r).map(([label,value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(label === '전화번호' && r.origin === 'ai' ? '확인 필요 (지도에서 확인)' : value)}</dd>`).join('')}</dl></article>`).join('')}</section>` : '';
  const relatedHtml = related.length ? `<nav aria-label="관련 공개 기사" class="my-8"><h2>함께 읽으면 좋은 글</h2><ul>${related.map(item => `<li><a href="/blog/${encodeURIComponent(item.id)}">${escapeHtml(item.title)}</a></li>`).join('')}</ul><a href="/webzine">전체 웹진 보기</a></nav>` : '';
  return `<article class="max-w-4xl mx-auto px-6 py-12 font-sans">
    <a href="/webzine">웹진 목록</a>
    <h1 class="text-3xl font-bold my-6">${escapeHtml(content.title || project.title)}</h1>
    <p>${escapeHtml(content.description)}</p>
    <p class="my-6 whitespace-pre-line">${readable(content.intro)}</p>
    ${(content.sections || []).map((section: any) => {
      const url = section.imageId ? imageFor(section.imageId) : undefined;
      return `<section class="my-8"><h2 class="text-2xl font-bold mb-4">${escapeHtml(section.heading)}</h2>
      ${url ? `<figure><img src="${escapeHtml(url)}" alt="${escapeHtml(section.alt || section.heading)}" loading="lazy"><figcaption>${escapeHtml(section.caption)}</figcaption></figure>` : ''}
      <p class="whitespace-pre-line leading-relaxed">${readable(section.body)}</p></section>`;
    }).join('')}
    <p class="my-8 whitespace-pre-line">${readable(content.closing)}</p>
    ${(content.faq || []).map((faq: any) => `<section><h2>${escapeHtml(faq.question)}</h2><p>${escapeHtml(faq.answer)}</p></section>`).join('')}
    ${restaurantHtml}${relatedHtml}
  </article>`;
}

