import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { formatShortDate, getNextThursdayDate, isLagosThursday, nairaToKobo, slugify } from '../../src/lib/walletEngine.ts';
import type { ArticleCategory, CreatorDashboardData, EditableArticle } from '../../src/types/mms.ts';
import { ARTICLE_CATEGORIES } from '../../src/types/mms.ts';
import { type AuthedRequest, requireRole, requireVerifiedEmail } from '../auth.ts';
import type { AppContext } from '../context.ts';
import { HttpError, makeId, naira, parse } from '../http.ts';
import { getCreatorBalance, requestWithdrawal, toWithdrawalDto, WITHDRAWAL_SELECT } from '../services/payouts.ts';
import { rateLimit } from '../services/guards.ts';
import { creditCost, getSettings } from '../services/settings.ts';
import type { ArticleRow } from '../services/wallet.ts';

const publishers = requireRole('creator', 'publisher', 'admin');

const articleBody = z.object({
  title: z.string().trim().min(5, 'Headline must be at least 5 characters.').max(200),
  subtitle: z.string().trim().min(5, 'Add a short subtitle (at least 5 characters).').max(400),
  category: z.enum(ARTICLE_CATEGORIES as [string, ...string[]], { message: 'Choose a valid category.' }),
  readTimeMinutes: z.coerce.number().int().min(1).max(120).default(6),
  previewContent: z.string().trim().min(20, 'The free preview must be at least 20 characters.').max(5_000),
  fullContent: z.string().trim().min(40, 'The full story must be at least 40 characters.').max(200_000),
  coverImageUrl: z.union([z.url().max(500), z.literal(''), z.null()]).optional(),
  /** draft = save only; submit = send for review (or publish straight away when review is off). */
  action: z.enum(['draft', 'submit']).default('submit'),
});

export function createCreatorRouter(ctx: AppContext): Router {
  const router = Router();

  router.get('/creator/dashboard', publishers, async (req: AuthedRequest, res) => {
    const creatorId = req.authUser!.id;
    const settings = await getSettings(ctx.db);
    const balance = await getCreatorBalance(ctx.db, creatorId, settings);

    const agg = (await ctx.db.one<{ reads: number; credits: number; gross: number; creator: number; platform: number }>(
      `SELECT count(*)::int AS reads, COALESCE(SUM(u.credits_charged), 0)::int AS credits,
              COALESCE(SUM(e.gross_kobo), 0)::bigint AS gross, COALESCE(SUM(e.creator_share_kobo), 0)::bigint AS creator,
              COALESCE(SUM(e.platform_share_kobo), 0)::bigint AS platform
       FROM creator_earnings e JOIN article_unlocks u ON u.reading_tx_id = e.reading_tx_id
       WHERE e.creator_id = $1 AND e.status = 'available'`,
      [creatorId]
    ))!;

    const articles = await ctx.db.query<{
      id: string;
      slug: string;
      title: string;
      category: ArticleCategory;
      status: EditableArticle['status'];
      review_note: string | null;
      published_at: string | null;
      updated_at: string;
      reads: number;
      credits: number;
      gross: number;
      creator: number;
    }>(
      `SELECT a.id, a.slug, a.title, a.category, a.status, a.review_note, a.published_at, a.updated_at,
              count(e.id)::int AS reads, COALESCE(SUM(u.credits_charged), 0)::int AS credits,
              COALESCE(SUM(e.gross_kobo), 0)::bigint AS gross, COALESCE(SUM(e.creator_share_kobo), 0)::bigint AS creator
       FROM articles a
       LEFT JOIN creator_earnings e ON e.article_id = a.id AND e.status = 'available'
       LEFT JOIN article_unlocks u ON u.reading_tx_id = e.reading_tx_id
       WHERE a.author_id = $1
       GROUP BY a.id ORDER BY a.updated_at DESC`,
      [creatorId]
    );

    const earnings = await ctx.db.query<{
      id: string;
      earning_ref: string;
      reading_tx_id: string;
      article_title: string;
      gross_kobo: number;
      creator_share_kobo: number;
      platform_share_kobo: number;
      status: 'available' | 'reversed';
      created_at: string;
    }>(
      `SELECT e.id, e.earning_ref, e.reading_tx_id, a.title AS article_title, e.gross_kobo, e.creator_share_kobo,
              e.platform_share_kobo, e.status, e.created_at
       FROM creator_earnings e JOIN articles a ON a.id = e.article_id
       WHERE e.creator_id = $1 ORDER BY e.created_at DESC LIMIT 50`,
      [creatorId]
    );
    const withdrawals = await ctx.db.query(`${WITHDRAWAL_SELECT} WHERE w.creator_id = $1 ORDER BY w.requested_at DESC`, [creatorId]);

    const now = ctx.now();
    const holdMs = settings.earningsHoldDays * 86_400_000;
    const data: CreatorDashboardData = {
      metrics: {
        totalReads: agg.reads,
        totalCreditsConsumed: agg.credits,
        grossMonetaryNaira: naira(agg.gross),
        creatorShareNaira: naira(agg.creator),
        platformShareNaira: naira(agg.platform),
        pendingEarningsNaira: naira(balance.onHoldKobo),
        withdrawableBalanceNaira: naira(balance.withdrawableKobo),
        totalWithdrawnNaira: naira(balance.paidKobo),
        minWithdrawalNaira: naira(settings.minWithdrawalKobo),
        withdrawalDay: settings.withdrawalDay,
        isWithdrawalDay: isLagosThursday(now),
        nextThursdayLabel: formatShortDate(getNextThursdayDate(now)),
        earningsHoldDays: settings.earningsHoldDays,
      },
      articles: articles.map((a) => ({
        id: a.id,
        slug: a.slug,
        title: a.title,
        category: a.category,
        status: a.status,
        reviewNote: a.review_note,
        creditCost: creditCost(settings, a.category),
        readsCount: a.reads,
        creditsConsumed: a.credits,
        grossNaira: naira(a.gross),
        creatorShareNaira: naira(a.creator),
        publishedAt: a.published_at,
        updatedAt: a.updated_at,
      })),
      earningsHistory: earnings.map((e) => ({
        id: e.id,
        earningRef: e.earning_ref,
        readingTxId: e.reading_tx_id,
        articleTitle: e.article_title,
        grossNaira: naira(e.gross_kobo),
        creatorShareNaira: naira(e.creator_share_kobo),
        platformShareNaira: naira(e.platform_share_kobo),
        status:
          e.status === 'reversed' ? 'reversed' : now.getTime() - new Date(e.created_at).getTime() < holdMs ? 'pending' : 'available',
        createdAt: e.created_at,
      })),
      withdrawals: withdrawals.map((w) => toWithdrawalDto(w as never)),
    };
    res.json(data);
  });

  const loadOwnArticle = async (req: AuthedRequest): Promise<ArticleRow> => {
    const article = await ctx.db.one<ArticleRow>('SELECT * FROM articles WHERE id = $1', [String(req.params.id)]);
    if (!article) throw new HttpError(404, 'Article not found.');
    if (article.author_id !== req.authUser!.id && req.authUser!.role !== 'admin') {
      throw new HttpError(403, 'You can only manage your own articles.');
    }
    return article;
  };

  router.get('/creator/articles/:id', publishers, async (req: AuthedRequest, res) => {
    const a = await loadOwnArticle(req);
    const unlocks = await ctx.db.one('SELECT 1 FROM article_unlocks WHERE article_id = $1 LIMIT 1', [a.id]);
    const article: EditableArticle = {
      id: a.id,
      slug: a.slug,
      title: a.title,
      subtitle: a.subtitle,
      category: a.category,
      readTimeMinutes: a.read_time_minutes,
      previewContent: a.preview_content,
      fullContent: a.full_content,
      coverImageUrl: a.cover_image_url,
      status: a.status,
      reviewNote: a.review_note,
      hasUnlocks: Boolean(unlocks),
    };
    res.json({ article });
  });

  /** Where a submission goes: straight to the catalog when review is off, otherwise to the review queue. */
  const statusForSubmit = async (role: string) => {
    const settings = await getSettings(ctx.db);
    return !settings.requireArticleReview || role === 'admin' ? 'published' : 'pending_review';
  };

  router.post('/creator/articles', publishers, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const body = parse(articleBody, req.body);
    if (body.action === 'submit' && !user.emailVerified) {
      throw new HttpError(403, 'Please verify your email address before submitting stories.', { emailUnverified: true });
    }
    await rateLimit(ctx.db, `article-create:${user.id}`, 20, 60 * 60);
    const id = makeId('art');
    const slug = `${slugify(body.title) || 'story'}-${crypto.randomBytes(3).toString('hex')}`;
    const status = body.action === 'draft' ? 'draft' : await statusForSubmit(user.role);
    await ctx.db.query(
      `INSERT INTO articles (id, slug, title, subtitle, category, author_id, author_name, read_time_minutes,
         preview_content, full_content, cover_image_url, status, submitted_at, published_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
         CASE WHEN $12 = 'draft' THEN NULL ELSE now() END,
         CASE WHEN $12 = 'published' THEN now() ELSE NULL END)`,
      [id, slug, body.title, body.subtitle, body.category, user.id, user.name, body.readTimeMinutes, body.previewContent,
        body.fullContent, body.coverImageUrl || null, status]
    );
    res.status(201).json({ articleId: id, slug, status });
  });

  router.put('/creator/articles/:id', publishers, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const existing = await loadOwnArticle(req);
    const body = parse(articleBody, req.body);
    if (existing.status === 'archived') throw new HttpError(409, 'Restore this article before editing it.');

    let status = existing.status;
    if (existing.status !== 'published') {
      if (body.action === 'submit') {
        if (!user.emailVerified) {
          throw new HttpError(403, 'Please verify your email address before submitting stories.', { emailUnverified: true });
        }
        status = await statusForSubmit(user.role);
      } else {
        status = existing.status === 'pending_review' ? 'pending_review' : 'draft';
      }
    }
    // Live articles stay live when edited; readers who paid keep access.
    await ctx.db.query(
      `UPDATE articles SET title = $1, subtitle = $2, category = $3, read_time_minutes = $4, preview_content = $5,
         full_content = $6, cover_image_url = $7, status = $8, updated_at = now(),
         review_note = CASE WHEN $8 = 'pending_review' THEN NULL ELSE review_note END,
         submitted_at = CASE WHEN $8 = 'pending_review' AND status <> 'pending_review' THEN now() ELSE submitted_at END,
         published_at = CASE WHEN $8 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END
       WHERE id = $9`,
      [body.title, body.subtitle, body.category, body.readTimeMinutes, body.previewContent, body.fullContent,
        body.coverImageUrl || null, status, existing.id]
    );
    res.json({ articleId: existing.id, slug: existing.slug, status });
  });

  router.post('/creator/articles/:id/archive', publishers, async (req: AuthedRequest, res) => {
    const a = await loadOwnArticle(req);
    if (a.status === 'archived') {
      res.json({ status: 'archived' });
      return;
    }
    await ctx.db.query("UPDATE articles SET status = 'archived', updated_at = now() WHERE id = $1", [a.id]);
    res.json({ status: 'archived' });
  });

  router.post('/creator/articles/:id/restore', publishers, async (req: AuthedRequest, res) => {
    const a = await loadOwnArticle(req);
    if (a.status !== 'archived') throw new HttpError(409, 'Only archived articles can be restored.');
    // Previously approved work goes straight back; anything else re-enters review.
    const status = a.published_at ? 'published' : await statusForSubmit(req.authUser!.role);
    await ctx.db.query('UPDATE articles SET status = $1, updated_at = now() WHERE id = $2', [status, a.id]);
    res.json({ status });
  });

  router.delete('/creator/articles/:id', publishers, async (req: AuthedRequest, res) => {
    const a = await loadOwnArticle(req);
    const unlocks = await ctx.db.one('SELECT 1 FROM article_unlocks WHERE article_id = $1 LIMIT 1', [a.id]);
    if (unlocks) {
      throw new HttpError(409, 'Readers have paid for this article, so it cannot be deleted. Archive it instead.');
    }
    await ctx.db.query('DELETE FROM articles WHERE id = $1', [a.id]);
    res.json({ ok: true });
  });

  // Payouts
  router.get('/creator/banks', publishers, async (_req, res) => {
    if (!ctx.paystack.configured) {
      res.json({ banks: [], verificationAvailable: false });
      return;
    }
    res.json({ banks: await ctx.paystack.listBanks(), verificationAvailable: true });
  });

  router.post('/creator/resolve-account', publishers, async (req: AuthedRequest, res) => {
    const body = parse(
      z.object({ accountNumber: z.string().regex(/^\d{10}$/, 'Account number must be 10 digits.'), bankCode: z.string().min(2).max(20) }),
      req.body
    );
    await rateLimit(ctx.db, `resolve-acct:${req.authUser!.id}`, 15, 60 * 60);
    const result = await ctx.paystack.resolveAccount(body.accountNumber, body.bankCode);
    res.json(result);
  });

  router.post('/creator/withdrawals', publishers, requireVerifiedEmail, async (req: AuthedRequest, res) => {
    const body = parse(
      z.object({
        amountNaira: z.coerce.number().positive('Enter a valid amount.'),
        bankCode: z.string().min(2).max(20).nullish(),
        bankName: z.string().trim().min(2, 'Bank name is required.').max(120),
        accountNumber: z.string().trim().regex(/^\d{10}$/, 'Account number must be a 10-digit NUBAN.'),
        accountName: z.string().trim().min(3, 'Account holder name is required.').max(120),
      }),
      req.body
    );
    await rateLimit(ctx.db, `withdraw:${req.authUser!.id}`, 5, 60 * 60);
    const result = await requestWithdrawal(ctx, req.authUser!.id, {
      amountKobo: nairaToKobo(body.amountNaira),
      bankCode: body.bankCode ?? null,
      bankName: body.bankName,
      accountNumber: body.accountNumber,
      accountName: body.accountName,
    });
    res.status(201).json(result);
  });

  return router;
}
