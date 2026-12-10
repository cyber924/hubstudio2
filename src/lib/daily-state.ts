export type DailyDecision = 'done' | 'wait' | 'claim';
export function dailyDecision(record: {text?: string; createdAt?: string} | null, now: number): DailyDecision {
 if (!record) return 'claim';
 const text = record.text || '';
 if (text.startsWith('발행 완료')) return 'done';
 const at = Date.parse(record.createdAt || '');
 if (!Number.isFinite(at)) return 'claim';
 const delay = text.startsWith('생성 중') ? 10 * 60_000 : text.startsWith('확인 필요') ? 5 * 60_000 : 0;
 return now - at < delay ? 'wait' : 'claim';
}
