import {
  DEFAULT_CATEGORY_CREDITS,
  DEFAULT_CREDIT_VALUE_KOBO,
  DEFAULT_EARNINGS_HOLD_DAYS,
  DEFAULT_REFERRED_WELCOME_CREDITS,
  DEFAULT_REFERRER_BONUS_CREDITS,
  DEFAULT_REFUND_REQUEST_WINDOW_DAYS,
  MIN_WITHDRAWAL_KOBO,
} from '../../src/lib/walletEngine.ts';
import type { AdminSettings, ArticleCategory } from '../../src/types/mms.ts';
import type { Queryable } from '../db/index.ts';
import { naira } from '../http.ts';

export interface Settings {
  creditValueKobo: number;
  categoryCredits: Record<ArticleCategory, number>;
  minWithdrawalKobo: number;
  withdrawalDay: string;
  referrerBonusCredits: number;
  referredWelcomeCredits: number;
  requireArticleReview: boolean;
  earningsHoldDays: number;
  autoPayoutsEnabled: boolean;
  refundRequestWindowDays: number;
}

function num(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export async function getSettings(q: Queryable): Promise<Settings> {
  const rows = await q.query<{ key: string; value: string }>('SELECT key, value FROM admin_settings');
  const map = new Map(rows.map((r) => [r.key, r.value]));
  let categoryCredits = { ...DEFAULT_CATEGORY_CREDITS };
  try {
    categoryCredits = { ...DEFAULT_CATEGORY_CREDITS, ...JSON.parse(map.get('category_credits') ?? '{}') };
  } catch {
    // keep defaults
  }
  return {
    creditValueKobo: num(map.get('credit_value_kobo'), DEFAULT_CREDIT_VALUE_KOBO),
    categoryCredits,
    minWithdrawalKobo: num(map.get('min_withdrawal_kobo'), MIN_WITHDRAWAL_KOBO),
    withdrawalDay: map.get('withdrawal_day') ?? 'Thursday',
    referrerBonusCredits: num(map.get('referral_referrer_bonus_credits'), DEFAULT_REFERRER_BONUS_CREDITS),
    referredWelcomeCredits: num(map.get('referral_referred_bonus_credits'), DEFAULT_REFERRED_WELCOME_CREDITS),
    requireArticleReview: (map.get('require_article_review') ?? 'true') === 'true',
    earningsHoldDays: num(map.get('earnings_hold_days'), DEFAULT_EARNINGS_HOLD_DAYS),
    autoPayoutsEnabled: map.get('auto_payouts_enabled') === 'true',
    refundRequestWindowDays: num(map.get('refund_request_window_days'), DEFAULT_REFUND_REQUEST_WINDOW_DAYS),
  };
}

export async function setSetting(q: Queryable, key: string, value: string): Promise<void> {
  await q.query(
    `INSERT INTO admin_settings (key, value, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [key, value]
  );
}

export function creditCost(settings: Settings, category: ArticleCategory): number {
  return settings.categoryCredits[category] ?? 15;
}

/** The admin/API view of settings, in Naira. */
export function toAdminSettings(s: Settings): AdminSettings {
  return {
    creditValueNaira: naira(s.creditValueKobo),
    categoryCredits: s.categoryCredits,
    minWithdrawalNaira: naira(s.minWithdrawalKobo),
    withdrawalDay: s.withdrawalDay,
    referrerBonusCredits: s.referrerBonusCredits,
    referredWelcomeCredits: s.referredWelcomeCredits,
    requireArticleReview: s.requireArticleReview,
    earningsHoldDays: s.earningsHoldDays,
    autoPayoutsEnabled: s.autoPayoutsEnabled,
    refundRequestWindowDays: s.refundRequestWindowDays,
  };
}
