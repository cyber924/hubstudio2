// Select links only from the already-public article collection, never from a private archive.
type Article = { id: string; projectId?: string; publishedArticleId?: string; title?: string; status?: string; visibility?: string; siteId?: string; publishedAt?: string; updatedAt?: string; createdAt?: string; content?: { title?: string; tags?: string[] } };
export type ArticleLink = { id: string; title: string };
const articleId = (a: Article) => a.publishedArticleId || a.id;
const time = (a: Article) => Date.parse(a.publishedAt || a.updatedAt || a.createdAt || '') || 0;
export function relatedArticleLinks(rows: Article[], current: Article, limit = 6): ArticleLink[] {
  const tags = new Set(current.content?.tags || []);
  const score = (a: Article) => (a.content?.tags || []).filter(t => tags.has(t)).length;
  const candidates = rows.filter(a => articleId(a) !== articleId(current) && a.id !== current.projectId && a.projectId !== current.id && a.visibility !== 'private' && (!a.status || a.status === 'published') && (!a.siteId || !current.siteId || a.siteId === current.siteId) && time(a) <= Date.now() && String(a.content?.title || a.title || '').trim() && /^[a-zA-Z0-9_-]{1,256}$/.test(articleId(a)));
  return [...new Map(candidates.map(a => [articleId(a), a])).values()].sort((a,b) => score(b)-score(a) || time(b)-time(a) || articleId(a).localeCompare(articleId(b))).slice(0,limit).map(a => ({id:articleId(a),title:a.content?.title || a.title || ''}));
}
