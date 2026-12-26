import type { ArticleCategory, ArticleDetail, ArticleSummary } from '../../src/types/mms.ts';
import type { Queryable } from '../db/index.ts';
import { naira } from '../http.ts';
import { creditCost, type Settings } from './settings.ts';
import type { ArticleRow } from './wallet.ts';

export const SUMMARY_COLUMNS = `a.id, a.slug, a.title, a.subtitle, a.category, a.author_id, a.author_name,
  a.read_time_minutes, a.preview_content, a.cover_image_url, a.status, a.review_note, a.published_at,
  a.is_featured, a.featured_rank, a.updated_at`;

export interface ViewerState {
  unlocks: Map<string, string>;
  bookmarks: Set<string>;
  commentCounts: Map<string, number>;
}

export async function loadViewerState(q: Queryable, userId: string | null, articleIds: string[]): Promise<ViewerState> {
  const state: ViewerState = { unlocks: new Map(), bookmarks: new Set(), commentCounts: new Map() };
  if (articleIds.length === 0) return state;
  const counts = await q.query<{ article_id: string; n: number }>(
    "SELECT article_id, count(*)::int AS n FROM comments WHERE status = 'visible' AND article_id = ANY($1) GROUP BY article_id",
    [articleIds]
  );
  for (const c of counts) state.commentCounts.set(c.article_id, c.n);
  if (!userId) return state;
  const unlocks = await q.query<{ article_id: string; reading_tx_id: string }>(
    "SELECT article_id, reading_tx_id FROM article_unlocks WHERE user_id = $1 AND status = 'unlocked' AND article_id = ANY($2)",
    [userId, articleIds]
  );
  for (const u of unlocks) state.unlocks.set(u.article_id, u.reading_tx_id);
  const bookmarks = await q.query<{ article_id: string }>(
    'SELECT article_id FROM bookmarks WHERE user_id = $1 AND article_id = ANY($2)',
    [userId, articleIds]
  );
  for (const b of bookmarks) state.bookmarks.add(b.article_id);
  return state;
}

export function toSummary(a: Omit<ArticleRow, 'full_content'>, settings: Settings, viewer: ViewerState): ArticleSummary {
  const cost = creditCost(settings, a.category);
  const readingTxId = viewer.unlocks.get(a.id);
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    subtitle: a.subtitle,
    category: a.category,
    authorId: a.author_id,
    authorName: a.author_name,
    readTimeMinutes: a.read_time_minutes,
    previewContent: a.preview_content,
    coverImageUrl: a.cover_image_url,
    publishedAt: a.published_at ?? a.updated_at,
    isFeatured: a.is_featured,
    featuredRank: a.featured_rank,
    creditCost: cost,
    nairaEquivalent: naira(cost * settings.creditValueKobo),
    isUnlocked: Boolean(readingTxId),
    isBookmarked: viewer.bookmarks.has(a.id),
    commentCount: viewer.commentCounts.get(a.id) ?? 0,
    readingTxId,
  };
}

/** Turns free text into a prefix-matching tsquery: "lekki po" → "lekki:* & po:*". */
export function toPrefixTsQuery(text: string): string | null {
  const words = text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 0)
    .slice(0, 8);
  return words.length ? words.map((w) => `${w}:*`).join(' & ') : null;
}

export interface CatalogQuery {
  q?: string;
  category?: ArticleCategory;
  authorId?: string;
  limit: number;
  offset: number;
}

export async function listPublished(
  q: Queryable,
  settings: Settings,
  userId: string | null,
  query: CatalogQuery
): Promise<{ articles: ArticleSummary[]; total: number }> {
  const where = ["a.status = 'published'"];
  const params: unknown[] = [];
  let rank = '0';
  const tsq = query.q ? toPrefixTsQuery(query.q) : null;
  if (tsq) {
    params.push(tsq);
    const p = `$${params.length}`;
    params.push(`%${query.q!.trim()}%`);
    const like = `$${params.length}`;
    where.push(`(a.search_vector @@ to_tsquery('english', ${p}) OR a.author_name ILIKE ${like} OR a.title ILIKE ${like})`);
    rank = `ts_rank(a.search_vector, to_tsquery('english', ${p}))`;
  }
  if (query.category) {
    params.push(query.category);
    where.push(`a.category = $${params.length}`);
  }
  if (query.authorId) {
    params.push(query.authorId);
    where.push(`a.author_id = $${params.length}`);
  }
  const whereSql = where.join(' AND ');
  const total = await q.one<{ n: number }>(`SELECT count(*)::int AS n FROM articles a WHERE ${whereSql}`, params);
  params.push(query.limit, query.offset);
  const order = tsq ? `${rank} DESC, a.published_at DESC` : 'a.is_featured DESC, a.featured_rank ASC, a.published_at DESC';
  const rows = await q.query<ArticleRow>(
    `SELECT ${SUMMARY_COLUMNS} FROM articles a WHERE ${whereSql} ORDER BY ${order}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  const viewer = await loadViewerState(q, userId, rows.map((r) => r.id));
  return { articles: rows.map((r) => toSummary(r, settings, viewer)), total: total?.n ?? 0 };
}

export interface Viewer {
  id: string;
  role: string;
}

/**
 * Article page data. Readers who unlocked it, its author, and admins see the full text.
 * Archived articles stay readable for readers who already paid for them.
 */
export async function getArticleForViewer(
  q: Queryable,
  settings: Settings,
  idOrSlug: string,
  viewer: Viewer | null,
  wallet: { totalCredits: number } | null
): Promise<ArticleDetail | null> {
  const a = await q.one<ArticleRow>('SELECT * FROM articles WHERE id = $1 OR slug = $1', [idOrSlug]);
  if (!a) return null;

  const isOwner = viewer?.id === a.author_id;
  const isAdmin = viewer?.role === 'admin';
  const state = await loadViewerState(q, viewer?.id ?? null, [a.id]);
  const unlocked = state.unlocks.has(a.id);

  const visible = a.status === 'published' || isOwner || isAdmin || (a.status === 'archived' && unlocked);
  if (!visible) return null;

  const summary = toSummary(a, settings, state);
  let access: ArticleDetail['access'] = 'locked';
  if (unlocked) access = 'unlocked';
  else if (isOwner) access = 'owner';
  else if (isAdmin) access = 'admin';

  let lockedReason: ArticleDetail['lockedReason'];
  let shortfallCredits: number | undefined;
  if (access === 'locked') {
    if (!viewer) lockedReason = 'auth_required';
    else if (wallet && wallet.totalCredits < summary.creditCost) {
      lockedReason = 'insufficient_credits';
      shortfallCredits = summary.creditCost - wallet.totalCredits;
    }
  }

  let refundRequest: ArticleDetail['refundRequest'] = null;
  let canRequestRefund = false;
  if (unlocked && viewer) {
    const req = await q.one<{ status: 'open' | 'approved' | 'rejected'; created_at: string }>(
      `SELECT rr.status, rr.created_at FROM refund_requests rr
       JOIN article_unlocks u ON u.id = rr.unlock_id
       WHERE u.reading_tx_id = $1`,
      [state.unlocks.get(a.id)]
    );
    refundRequest = req ? { status: req.status, createdAt: req.created_at } : null;
    const unlock = await q.one<{ unlocked_at: string }>('SELECT unlocked_at FROM article_unlocks WHERE reading_tx_id = $1', [
      state.unlocks.get(a.id),
    ]);
    const windowMs = settings.refundRequestWindowDays * 24 * 60 * 60 * 1000;
    canRequestRefund = !req && Boolean(unlock) && Date.now() - new Date(unlock!.unlocked_at).getTime() <= windowMs;
  }

  return {
    ...summary,
    status: a.status,
    fullContent: access === 'locked' ? null : a.full_content,
    access,
    isUnlocked: access !== 'locked',
    lockedReason,
    shortfallCredits,
    refundRequest,
    canRequestRefund,
  };
}
