import { planCreditConsumption } from '../../src/lib/walletEngine.ts';
import type { ArticleCategory, WalletSummary } from '../../src/types/mms.ts';
import type { Db, Queryable } from '../db/index.ts';
import { isUniqueViolation } from '../db/index.ts';
import { HttpError, makeId, makeRef, naira } from '../http.ts';
import { creditCost, getSettings, type Settings } from './settings.ts';

/**
 * All credit movements live here. Every function that changes a balance locks the
 * wallet row (SELECT … FOR UPDATE) inside a transaction and writes a ledger entry,
 * so balances can always be rebuilt from the ledger.
 */

interface WalletRow {
  purchased_credits: number;
  promo_credits: number;
  updated_at: string;
}

export async function ensureWallet(q: Queryable, userId: string): Promise<void> {
  await q.query('INSERT INTO reader_wallets (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [userId]);
}

async function lockWallet(q: Queryable, userId: string): Promise<WalletRow> {
  await ensureWallet(q, userId);
  const row = await q.one<WalletRow>(
    'SELECT purchased_credits, promo_credits, updated_at FROM reader_wallets WHERE user_id = $1 FOR UPDATE',
    [userId]
  );
  return row!;
}

export function summarizeWallet(userId: string, row: WalletRow | undefined, settings: Settings): WalletSummary {
  const purchasedCredits = row?.purchased_credits ?? 0;
  const promoCredits = row?.promo_credits ?? 0;
  const totalCredits = purchasedCredits + promoCredits;
  return {
    userId,
    purchasedCredits,
    promoCredits,
    totalCredits,
    creditValueNaira: naira(settings.creditValueKobo),
    // Only purchased credits carry money value.
    monetaryEquivalentNaira: naira(purchasedCredits * settings.creditValueKobo),
    isExhausted: totalCredits === 0,
    isLowBalance: totalCredits > 0 && totalCredits <= 15,
    updatedAt: row?.updated_at ?? new Date().toISOString(),
  };
}

export async function getWalletSummary(q: Queryable, userId: string, settings?: Settings): Promise<WalletSummary> {
  const s = settings ?? (await getSettings(q));
  const row = await q.one<WalletRow>(
    'SELECT purchased_credits, promo_credits, updated_at FROM reader_wallets WHERE user_id = $1',
    [userId]
  );
  return summarizeWallet(userId, row, s);
}

async function writeWallet(
  q: Queryable,
  userId: string,
  next: { purchased: number; promo: number },
  ledger: {
    deltaPurchased: number;
    deltaPromo: number;
    entryType: 'purchase' | 'promo_grant' | 'article_unlock' | 'refund_restore' | 'admin_adjustment';
    referenceId: string;
    description: string;
  }
) {
  await q.query(
    'UPDATE reader_wallets SET purchased_credits = $1, promo_credits = $2, updated_at = now() WHERE user_id = $3',
    [next.purchased, next.promo, userId]
  );
  await q.query(
    `INSERT INTO credit_ledger (id, entry_ref, user_id, delta_purchased, delta_promo,
       balance_purchased_after, balance_promo_after, entry_type, reference_id, description)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      makeId('ldg'),
      makeRef('LDG'),
      userId,
      ledger.deltaPurchased,
      ledger.deltaPromo,
      next.purchased,
      next.promo,
      ledger.entryType,
      ledger.referenceId,
      ledger.description,
    ]
  );
}

/** Adds promotional (non-monetary) credits, e.g. referral or admin bonuses. */
export async function grantPromoCredits(
  q: Queryable,
  userId: string,
  credits: number,
  description: string,
  opts: { reference?: string; paymentTxId?: string | null; packageId?: string | null } = {}
): Promise<{ reference: string; promoCredits: number }> {
  const wallet = await lockWallet(q, userId);
  const reference = opts.reference ?? makeRef('MMS-PROMO');
  const nextPromo = wallet.promo_credits + credits;
  await q.query(
    `INSERT INTO credit_transactions (id, transaction_ref, user_id, package_id, payment_tx_id, credits_added, amount_kobo, credit_type, status)
     VALUES ($1, $2, $3, $4, $5, $6, 0, 'promotional', 'completed')`,
    [makeId('ctx'), reference, userId, opts.packageId ?? null, opts.paymentTxId ?? null, credits]
  );
  await writeWallet(
    q,
    userId,
    { purchased: wallet.purchased_credits, promo: nextPromo },
    { deltaPurchased: 0, deltaPromo: credits, entryType: 'promo_grant', referenceId: reference, description }
  );
  return { reference, promoCredits: nextPromo };
}

export interface PaymentRow {
  id: string;
  transaction_ref: string;
  user_id: string;
  package_id: string;
  package_name: string;
  amount_kobo: number;
  credits_to_grant: number;
  bonus_credits_to_grant: number;
  payment_method: string;
  status: 'pending' | 'verified' | 'failed' | 'abandoned' | 'refunded';
  gateway_reference: string | null;
  gateway_channel?: string | null;
  failure_reason?: string | null;
  created_at: string;
  verified_at: string | null;
}

export interface GrantResult {
  alreadyVerified: boolean;
  referralRewarded?: { referrerName: string; bonusCredits: number };
}

/**
 * Credits a verified payment. Must run inside a transaction holding the payment row lock.
 * Safe to call twice: a payment that is already verified is left untouched.
 */
export async function grantVerifiedPayment(
  q: Queryable,
  payment: PaymentRow,
  gateway: { reference: string | null; channel: string | null; status: string },
  settings: Settings
): Promise<GrantResult> {
  if (payment.status === 'verified') return { alreadyVerified: true };

  await q.query(
    `UPDATE payment_transactions
     SET status = 'verified', gateway_reference = $1, gateway_channel = $2, gateway_status = $3, verified_at = now(), failure_reason = NULL
     WHERE id = $4`,
    [gateway.reference, gateway.channel, gateway.status, payment.id]
  );

  const wallet = await lockWallet(q, payment.user_id);
  const next = {
    purchased: wallet.purchased_credits + payment.credits_to_grant,
    promo: wallet.promo_credits + payment.bonus_credits_to_grant,
  };

  await q.query(
    `INSERT INTO credit_transactions (id, transaction_ref, user_id, package_id, payment_tx_id, credits_added, amount_kobo, credit_type, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'purchased', 'completed')`,
    [makeId('ctx'), payment.transaction_ref, payment.user_id, payment.package_id, payment.id, payment.credits_to_grant, payment.amount_kobo]
  );
  if (payment.bonus_credits_to_grant > 0) {
    await q.query(
      `INSERT INTO credit_transactions (id, transaction_ref, user_id, package_id, payment_tx_id, credits_added, amount_kobo, credit_type, status)
       VALUES ($1, $2, $3, $4, $5, $6, 0, 'promotional', 'completed')`,
      [makeId('ctx'), `${payment.transaction_ref}-BONUS`, payment.user_id, payment.package_id, payment.id, payment.bonus_credits_to_grant]
    );
  }
  await writeWallet(q, payment.user_id, next, {
    deltaPurchased: payment.credits_to_grant,
    deltaPromo: payment.bonus_credits_to_grant,
    entryType: 'purchase',
    referenceId: payment.transaction_ref,
    description: `Purchased ${payment.package_name} (${payment.credits_to_grant} credits · ₦${naira(payment.amount_kobo).toLocaleString('en-NG')})`,
  });

  // First purchase by a referred reader rewards the person who invited them.
  let referralRewarded: GrantResult['referralRewarded'];
  const pendingReferral = await q.one<{ id: string; referral_ref: string; referrer_user_id: string; referrer_name: string }>(
    `SELECT r.id, r.referral_ref, r.referrer_user_id, u.name AS referrer_name
     FROM referrals r JOIN users u ON u.id = r.referrer_user_id
     WHERE r.referred_user_id = $1 AND r.status = 'pending_purchase' AND u.status = 'active'
     FOR UPDATE OF r`,
    [payment.user_id]
  );
  if (pendingReferral && settings.referrerBonusCredits > 0) {
    const bonus = settings.referrerBonusCredits;
    await grantPromoCredits(
      q,
      pendingReferral.referrer_user_id,
      bonus,
      `Referral reward for inviting a paying reader (${pendingReferral.referral_ref})`,
      { reference: makeRef('MMS-REFR'), paymentTxId: payment.id }
    );
    await q.query(
      "UPDATE referrals SET status = 'rewarded', referrer_bonus_credits = $1, rewarded_at = now() WHERE id = $2",
      [bonus, pendingReferral.id]
    );
    referralRewarded = { referrerName: pendingReferral.referrer_name, bonusCredits: bonus };
  }

  return { alreadyVerified: false, referralRewarded };
}

export interface ArticleRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category: ArticleCategory;
  author_id: string;
  author_name: string;
  read_time_minutes: number;
  preview_content: string;
  full_content: string;
  cover_image_url: string | null;
  status: 'draft' | 'pending_review' | 'published' | 'rejected' | 'archived';
  review_note: string | null;
  published_at: string | null;
  is_featured: boolean;
  featured_rank: number;
  updated_at: string;
}

export type UnlockOutcome =
  | { kind: 'unlocked'; readingTxId: string; creditsCharged: number; wallet: WalletSummary; article: ArticleRow }
  | { kind: 'already_unlocked'; readingTxId: string; wallet: WalletSummary; article: ArticleRow };

/** Pay-per-read: deducts credits once, records the unlock and the creator's 80%. */
export async function unlockArticle(db: Db, userId: string, articleIdOrSlug: string): Promise<UnlockOutcome> {
  try {
    return await db.tx(async (q) => {
      const settings = await getSettings(q);
      const article = await q.one<ArticleRow>(
        "SELECT * FROM articles WHERE (id = $1 OR slug = $1) AND status = 'published'",
        [articleIdOrSlug]
      );
      if (!article) throw new HttpError(404, 'Article not found.');
      if (article.author_id === userId) throw new HttpError(400, 'You wrote this story, so you can already read it in full.');

      const wallet = await lockWallet(q, userId);

      const existing = await q.one<{ reading_tx_id: string }>(
        "SELECT reading_tx_id FROM article_unlocks WHERE user_id = $1 AND article_id = $2 AND status = 'unlocked'",
        [userId, article.id]
      );
      if (existing) {
        return {
          kind: 'already_unlocked' as const,
          readingTxId: existing.reading_tx_id,
          wallet: summarizeWallet(userId, wallet, settings),
          article,
        };
      }

      const cost = creditCost(settings, article.category);
      const plan = planCreditConsumption(wallet.purchased_credits, wallet.promo_credits, cost, settings.creditValueKobo);
      if (!plan.sufficient) {
        throw new HttpError(
          402,
          plan.totalAvailable === 0
            ? 'Your reading credits have been exhausted.'
            : `Not enough credits. This story needs ${cost} credits (${plan.shortfallCredits} more).`,
          {
            exhausted: plan.totalAvailable === 0,
            requiredCredits: cost,
            availableCredits: plan.totalAvailable,
            shortfallCredits: plan.shortfallCredits,
            wallet: summarizeWallet(userId, wallet, settings),
          }
        );
      }

      const readingTxId = makeRef('READ-TX');
      await q.query(
        `INSERT INTO article_unlocks (id, reading_tx_id, user_id, article_id, credits_charged,
           purchased_credits_used, promo_credits_used, monetary_value_kobo, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'unlocked')`,
        [makeId('unl'), readingTxId, userId, article.id, cost, plan.purchasedCreditsUsed, plan.promoCreditsUsed, plan.monetaryValueKobo]
      );
      await writeWallet(
        q,
        userId,
        { purchased: plan.remainingPurchasedCredits, promo: plan.remainingPromoCredits },
        {
          deltaPurchased: -plan.purchasedCreditsUsed,
          deltaPromo: -plan.promoCreditsUsed,
          entryType: 'article_unlock',
          referenceId: readingTxId,
          description: `Unlocked: ${article.title}`,
        }
      );
      if (plan.monetaryValueKobo > 0) {
        await q.query(
          `INSERT INTO creator_earnings (id, earning_ref, reading_tx_id, creator_id, article_id,
             gross_kobo, creator_share_kobo, platform_share_kobo, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'available')`,
          [
            makeId('ern'),
            makeRef('ERN'),
            readingTxId,
            article.author_id,
            article.id,
            plan.revenueSplit.grossKobo,
            plan.revenueSplit.creatorShareKobo,
            plan.revenueSplit.platformShareKobo,
          ]
        );
      }

      return {
        kind: 'unlocked' as const,
        readingTxId,
        creditsCharged: cost,
        wallet: summarizeWallet(
          userId,
          { purchased_credits: plan.remainingPurchasedCredits, promo_credits: plan.remainingPromoCredits, updated_at: new Date().toISOString() },
          settings
        ),
        article,
      };
    });
  } catch (err) {
    // Two simultaneous unlocks: the unique index rejects the second one. Treat it as already unlocked.
    if (isUniqueViolation(err)) {
      const row = await db.one<{ reading_tx_id: string; article_id: string }>(
        `SELECT u.reading_tx_id, u.article_id FROM article_unlocks u JOIN articles a ON a.id = u.article_id
         WHERE u.user_id = $1 AND (a.id = $2 OR a.slug = $2) AND u.status = 'unlocked'`,
        [userId, articleIdOrSlug]
      );
      const article = await db.one<ArticleRow>('SELECT * FROM articles WHERE id = $1', [row?.article_id]);
      if (row && article) {
        return { kind: 'already_unlocked', readingTxId: row.reading_tx_id, wallet: await getWalletSummary(db, userId), article };
      }
    }
    throw err;
  }
}

/**
 * Restores the credits of one unlock and reverses the creator's earning.
 * Run inside a transaction. Returns the credits restored.
 */
export async function refundUnlock(q: Queryable, readingTxId: string, description: string): Promise<{ userId: string; credits: number; articleId: string }> {
  const unlock = await q.one<{
    id: string;
    user_id: string;
    article_id: string;
    credits_charged: number;
    purchased_credits_used: number;
    promo_credits_used: number;
  }>("SELECT * FROM article_unlocks WHERE reading_tx_id = $1 AND status = 'unlocked' FOR UPDATE", [readingTxId]);
  if (!unlock) throw new HttpError(404, 'No active reading transaction with that ID.');

  const wallet = await lockWallet(q, unlock.user_id);
  await q.query("UPDATE article_unlocks SET status = 'refunded', refunded_at = now() WHERE id = $1", [unlock.id]);
  await q.query("UPDATE creator_earnings SET status = 'reversed', reversed_at = now() WHERE reading_tx_id = $1", [readingTxId]);
  await writeWallet(
    q,
    unlock.user_id,
    {
      purchased: wallet.purchased_credits + unlock.purchased_credits_used,
      promo: wallet.promo_credits + unlock.promo_credits_used,
    },
    {
      deltaPurchased: unlock.purchased_credits_used,
      deltaPromo: unlock.promo_credits_used,
      entryType: 'refund_restore',
      referenceId: readingTxId,
      description,
    }
  );
  return { userId: unlock.user_id, credits: unlock.credits_charged, articleId: unlock.article_id };
}
