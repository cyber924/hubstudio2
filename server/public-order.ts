/** Sort public lists by the first valid publication date, not Firestore document ID. */
export function newestPublishedFirst<T extends { id: string; publishedAt?: string; updatedAt?: string; createdAt?: string }>(items: readonly T[]): T[] {
  const date = (item: T) => {
    for (const value of [item.publishedAt, item.updatedAt, item.createdAt]) {
      if (!value) continue;
      const time = Date.parse(value);
      if (Number.isFinite(time)) return time;
    }
    return Number.NEGATIVE_INFINITY;
  };
  return [...items].sort((a, b) => {
    const ta = date(a), tb = date(b);
    return ta === tb ? a.id.localeCompare(b.id) : tb > ta ? 1 : -1;
  });
}
