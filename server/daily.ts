import { randomUUID } from 'node:crypto';
import { adminDb } from './firebase-admin.js';
import { db } from './db.js';
import { generateBlog } from './gemini.js';

const subjects=[['제주 바다 산책','강릉 해변 여행','경주 골목 산책','부산 바다 여행','전주 한옥 산책','춘천 호수 여행'],['지역 카페 고르는 법','시장 먹거리 여행','집에서 즐기는 홈카페','동네 베이커리 산책','계절별 집밥 아이디어','친구와 나누는 브런치'],['생활 공간 정리','여유로운 주말 습관','여행 준비 체크리스트','계절별 집안 관리','사진으로 기록하는 일상','하루를 위한 시간 관리']];

export async function publishDaily(ownerId: string, now = new Date(), dependencies = { store: adminDb(), images: db.getImages(), generate: generateBlog }) {
  const date = now.toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  const day = Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000);
  const store = dependencies.store;
  const images = dependencies.images.filter(image => image.visibility === 'public');
  const results = await Promise.allSettled([0, 1, 2].map(async index => {
    const name = `${date}_${index}`;
    const projectId = `daily_${ownerId}_${date.replace(/-/g, '')}_${index}`;
    const statusRef = store.collection('contentProjects').doc(`review_hub2_${ownerId}_milo_daily_${name}`);
    const draftRef = store.collection('contentProjects').doc(projectId);
    const publishedRef = store.collection('publishedContents').doc(projectId);
    const token = randomUUID();
    const record = (text: string, extra: Record<string, unknown> = {}) => ({ ownerId, sourceSite: 'hub2', articleId: `hub2_${ownerId}_milo_daily`, recordType: 'reviewMessage', messageId: name, role: 'assistant', kind: 'report', text, createdAt: new Date().toISOString(), resultJson: '{}', ...extra });
    const claimed = await store.runTransaction(async tx => {
      const [status, published] = await Promise.all([tx.get(statusRef), tx.get(publishedRef)]);
      if (published.exists) {
        tx.set(statusRef, record('발행 완료 · ' + (published.data()?.title || '')));
        return false;
      }
      const previous = status.data();
      const started = Date.parse(previous?.createdAt || '');
      if (previous?.text?.startsWith('생성 중') && Number.isFinite(started) && Date.now() - started < 10 * 60_000) return false;
      tx.set(statusRef, record('생성 중', { leaseToken: token }));
      return true;
    });
    if (!claimed) return '이미 발행되었거나 처리 중';
    try {
      const draft = await draftRef.get();
      let document: Record<string, any>;
      if (draft.exists) {
        document = draft.data()!;
        if (document.ownerId !== ownerId || document.sourceSite !== 'hub2') throw new Error('기존 초안의 소유자가 일치하지 않습니다.');
        if (document.review?.verdict === 'hold') throw new Error('검수 보류 상태인 초안입니다.');
      } else {
        const topic = subjects[index][day % subjects[index].length] + ' — ' + ['초보자를 위한 실용 가이드','여유롭게 즐기는 방법','준비와 선택의 기준'][Math.floor(day / 6) % 3];
        const selected = images.slice(index * 2, index * 2 + 2);
        const chosen = selected.length ? selected : images.slice(0, 2);
        const content = await dependencies.generate(topic, { tone: '감성적인 매거진 톤', audience: '2030 여행자', keyword: topic }, chosen);
        if (!content.sections?.length) throw new Error('글 생성 결과가 비어 있습니다.');
        document = { schemaVersion: 1, siteId: 'hub2', ownerId, sourceSite: 'hub2', themePersona: 'hub2', type: 'blog', title: content.title || topic, keyword: topic, tone: '감성적인 매거진 톤', audience: '2030 여행자', selectedImageIds: chosen.map(image => image.id), imageIds: chosen.map(image => image.id), contentJson: JSON.stringify(content), createdAt: new Date().toISOString(), revision: 1 };
      }
      const stamp = new Date().toISOString();
      await store.runTransaction(async tx => {
        const [status, published] = await Promise.all([tx.get(statusRef), tx.get(publishedRef)]);
        if (status.data()?.leaseToken !== token) throw new Error('다른 발행 작업이 진행 중입니다.');
        if (!published.exists) {
          const { recordType, ...content } = document;
          tx.create(publishedRef, { ...content, status: 'published', visibility: 'public', publishedArticleId: projectId, publishedAt: stamp, updatedAt: stamp, revision: (document.revision || 1) + 1 });
          if (draft.exists) tx.delete(draftRef);
        }
        tx.set(statusRef, record('발행 완료 · ' + (published.data()?.title || document.title || '')));
      });
      return '발행 완료';
    } catch (error) {
      await store.runTransaction(async tx => {
        const status = await tx.get(statusRef);
        if (status.data()?.leaseToken === token) tx.set(statusRef, record('확인 필요 · ' + (error instanceof Error ? error.message : '생성 실패')));
      });
      throw error;
    }
  }));
  return results.map((result, index) => ({ category: ['여행','맛집','생활'][index], status: result.status, message: result.status === 'fulfilled' ? result.value : String(result.reason) }));
}
