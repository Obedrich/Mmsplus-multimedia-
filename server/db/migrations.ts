import {
  DEFAULT_CATEGORY_CREDITS,
  DEFAULT_CREDIT_VALUE_KOBO,
  DEFAULT_EARNINGS_HOLD_DAYS,
  DEFAULT_REFERRED_WELCOME_CREDITS,
  DEFAULT_REFERRER_BONUS_CREDITS,
  DEFAULT_REFUND_REQUEST_WINDOW_DAYS,
  MIN_WITHDRAWAL_KOBO,
} from '../../src/lib/walletEngine.ts';
import type { Db } from './index.ts';

/**
 * Schema migrations, applied in order and recorded in schema_migrations.
 * Never edit a migration that has shipped: add a new one instead.
 * All money columns are whole kobo (₦1 = 100 kobo).
 */
export const MIGRATIONS: Array<{ id: string; sql: string }> = [
  {
    id: '001_initial_schema',
    sql: `
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('reader', 'publisher', 'creator', 'admin')),
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
        bio TEXT NOT NULL DEFAULT '',
        avatar_url TEXT,
        referral_code TEXT NOT NULL UNIQUE,
        referred_by_user_id TEXT REFERENCES users(id),
        email_verified_at TIMESTAMPTZ,
        session_version INTEGER NOT NULL DEFAULT 1,
        signup_ip_hash TEXT,
        last_login_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE reader_wallets (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        purchased_credits INTEGER NOT NULL DEFAULT 0 CHECK (purchased_credits >= 0),
        promo_credits INTEGER NOT NULL DEFAULT 0 CHECK (promo_credits >= 0),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE credit_packages (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        price_kobo INTEGER NOT NULL CHECK (price_kobo > 0),
        credits INTEGER NOT NULL CHECK (credits > 0),
        bonus_credits INTEGER NOT NULL DEFAULT 0 CHECK (bonus_credits >= 0),
        description TEXT NOT NULL DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT true,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE payment_transactions (
        id TEXT PRIMARY KEY,
        transaction_ref TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL REFERENCES users(id),
        package_id TEXT NOT NULL REFERENCES credit_packages(id),
        amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
        credits_to_grant INTEGER NOT NULL,
        bonus_credits_to_grant INTEGER NOT NULL DEFAULT 0,
        payment_method TEXT NOT NULL,
        provider TEXT NOT NULL DEFAULT 'paystack',
        status TEXT NOT NULL CHECK (status IN ('pending', 'verified', 'failed', 'abandoned', 'refunded')),
        gateway_reference TEXT,
        gateway_status TEXT,
        gateway_channel TEXT,
        authorization_url TEXT,
        failure_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        verified_at TIMESTAMPTZ
      );
      CREATE INDEX payment_transactions_user_idx ON payment_transactions (user_id, created_at DESC);
      CREATE INDEX payment_transactions_status_idx ON payment_transactions (status, created_at DESC);

      CREATE TABLE credit_transactions (
        id TEXT PRIMARY KEY,
        transaction_ref TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL REFERENCES users(id),
        package_id TEXT REFERENCES credit_packages(id),
        payment_tx_id TEXT REFERENCES payment_transactions(id),
        credits_added INTEGER NOT NULL,
        amount_kobo INTEGER NOT NULL DEFAULT 0,
        credit_type TEXT NOT NULL CHECK (credit_type IN ('purchased', 'promotional', 'refund')),
        status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'refunded')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX credit_transactions_user_idx ON credit_transactions (user_id, created_at DESC);

      CREATE TABLE credit_ledger (
        id TEXT PRIMARY KEY,
        entry_ref TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL REFERENCES users(id),
        delta_purchased INTEGER NOT NULL DEFAULT 0,
        delta_promo INTEGER NOT NULL DEFAULT 0,
        balance_purchased_after INTEGER NOT NULL,
        balance_promo_after INTEGER NOT NULL,
        entry_type TEXT NOT NULL CHECK (entry_type IN ('purchase', 'promo_grant', 'article_unlock', 'refund_restore', 'admin_adjustment')),
        reference_id TEXT NOT NULL,
        description TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX credit_ledger_user_idx ON credit_ledger (user_id, created_at DESC);
      CREATE INDEX credit_ledger_created_idx ON credit_ledger (created_at DESC);

      CREATE TABLE articles (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        subtitle TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('Single story', 'Research/business intelligence', 'Special reports', 'Opinions', 'Conference papers')),
        author_id TEXT NOT NULL REFERENCES users(id),
        author_name TEXT NOT NULL,
        read_time_minutes INTEGER NOT NULL DEFAULT 6,
        preview_content TEXT NOT NULL,
        full_content TEXT NOT NULL,
        cover_image_url TEXT,
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_review', 'published', 'rejected', 'archived')),
        review_note TEXT,
        submitted_at TIMESTAMPTZ,
        reviewed_at TIMESTAMPTZ,
        reviewed_by TEXT REFERENCES users(id),
        published_at TIMESTAMPTZ,
        is_featured BOOLEAN NOT NULL DEFAULT false,
        featured_rank INTEGER NOT NULL DEFAULT 99,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        search_vector tsvector GENERATED ALWAYS AS (
          setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
          setweight(to_tsvector('english', coalesce(subtitle, '')), 'B') ||
          setweight(to_tsvector('english', coalesce(author_name, '')), 'B') ||
          setweight(to_tsvector('english', coalesce(preview_content, '')), 'C')
        ) STORED
      );
      CREATE INDEX articles_search_idx ON articles USING GIN (search_vector);
      CREATE INDEX articles_status_idx ON articles (status, published_at DESC);
      CREATE INDEX articles_author_idx ON articles (author_id);

      CREATE TABLE article_unlocks (
        id TEXT PRIMARY KEY,
        reading_tx_id TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL REFERENCES users(id),
        article_id TEXT NOT NULL REFERENCES articles(id),
        credits_charged INTEGER NOT NULL,
        purchased_credits_used INTEGER NOT NULL,
        promo_credits_used INTEGER NOT NULL,
        monetary_value_kobo INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'unlocked' CHECK (status IN ('unlocked', 'refunded')),
        unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        refunded_at TIMESTAMPTZ
      );
      -- One active unlock per reader per article: the database itself blocks double charges.
      CREATE UNIQUE INDEX article_unlocks_active_unique ON article_unlocks (user_id, article_id) WHERE status = 'unlocked';
      CREATE INDEX article_unlocks_article_idx ON article_unlocks (article_id);
      CREATE INDEX article_unlocks_time_idx ON article_unlocks (unlocked_at DESC);

      CREATE TABLE creator_earnings (
        id TEXT PRIMARY KEY,
        earning_ref TEXT NOT NULL UNIQUE,
        reading_tx_id TEXT NOT NULL UNIQUE,
        creator_id TEXT NOT NULL REFERENCES users(id),
        article_id TEXT NOT NULL REFERENCES articles(id),
        gross_kobo INTEGER NOT NULL,
        creator_share_kobo INTEGER NOT NULL,
        platform_share_kobo INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reversed')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        reversed_at TIMESTAMPTZ,
        CHECK (creator_share_kobo + platform_share_kobo = gross_kobo)
      );
      CREATE INDEX creator_earnings_creator_idx ON creator_earnings (creator_id, created_at DESC);

      CREATE TABLE creator_withdrawals (
        id TEXT PRIMARY KEY,
        withdrawal_ref TEXT NOT NULL UNIQUE,
        creator_id TEXT NOT NULL REFERENCES users(id),
        amount_kobo INTEGER NOT NULL CHECK (amount_kobo > 0),
        bank_name TEXT NOT NULL,
        bank_code TEXT,
        account_number TEXT NOT NULL,
        account_name TEXT NOT NULL,
        account_verified BOOLEAN NOT NULL DEFAULT false,
        status TEXT NOT NULL CHECK (status IN ('scheduled_thursday', 'pending', 'processing', 'paid', 'rejected', 'failed')),
        payout_method TEXT CHECK (payout_method IN ('paystack', 'manual')),
        provider_recipient_code TEXT,
        provider_transfer_code TEXT,
        provider_reference TEXT UNIQUE,
        admin_note TEXT,
        failure_reason TEXT,
        requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        processed_at TIMESTAMPTZ,
        processed_by TEXT REFERENCES users(id)
      );
      CREATE INDEX creator_withdrawals_creator_idx ON creator_withdrawals (creator_id, requested_at DESC);
      CREATE INDEX creator_withdrawals_status_idx ON creator_withdrawals (status);

      CREATE TABLE admin_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE fraud_alerts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id),
        alert_type TEXT NOT NULL,
        severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
        details TEXT NOT NULL,
        reference_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        resolved_at TIMESTAMPTZ,
        resolved_by TEXT REFERENCES users(id)
      );
      CREATE INDEX fraud_alerts_created_idx ON fraud_alerts (created_at DESC);

      CREATE TABLE referrals (
        id TEXT PRIMARY KEY,
        referral_ref TEXT NOT NULL UNIQUE,
        referrer_user_id TEXT NOT NULL REFERENCES users(id),
        referred_user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
        referral_code TEXT NOT NULL,
        referrer_bonus_credits INTEGER NOT NULL DEFAULT 0,
        referred_bonus_credits INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL CHECK (status IN ('pending_purchase', 'rewarded')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        rewarded_at TIMESTAMPTZ
      );
      CREATE INDEX referrals_referrer_idx ON referrals (referrer_user_id);

      CREATE TABLE email_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE email_log (
        id TEXT PRIMARY KEY,
        to_email TEXT NOT NULL,
        template TEXT NOT NULL,
        subject TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('sent', 'logged', 'failed')),
        provider_message_id TEXT,
        error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE refund_requests (
        id TEXT PRIMARY KEY,
        unlock_id TEXT NOT NULL UNIQUE REFERENCES article_unlocks(id),
        reading_tx_id TEXT NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id),
        article_id TEXT NOT NULL REFERENCES articles(id),
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'rejected')),
        admin_note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        resolved_at TIMESTAMPTZ,
        resolved_by TEXT REFERENCES users(id)
      );
      CREATE INDEX refund_requests_status_idx ON refund_requests (status, created_at DESC);

      CREATE TABLE bookmarks (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, article_id)
      );

      CREATE TABLE comments (
        id TEXT PRIMARY KEY,
        article_id TEXT NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id),
        body TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX comments_article_idx ON comments (article_id, created_at);

      CREATE TABLE admin_audit_log (
        id TEXT PRIMARY KEY,
        admin_id TEXT NOT NULL REFERENCES users(id),
        action TEXT NOT NULL,
        target_type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        details JSONB NOT NULL DEFAULT '{}'::jsonb,
        ip_hash TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX admin_audit_log_created_idx ON admin_audit_log (created_at DESC);

      CREATE TABLE rate_limits (
        key TEXT PRIMARY KEY,
        window_start TIMESTAMPTZ NOT NULL,
        count INTEGER NOT NULL
      );

      -- Paystack webhooks carry no unique id, so we store a hash of each body to process it once.
      CREATE TABLE webhook_events (
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        event_type TEXT NOT NULL,
        reference TEXT,
        received_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `,
  },
  {
    id: '002_default_settings_and_packages',
    sql: `
      INSERT INTO admin_settings (key, value) VALUES
        ('credit_value_kobo', '${DEFAULT_CREDIT_VALUE_KOBO}'),
        ('category_credits', '${JSON.stringify(DEFAULT_CATEGORY_CREDITS)}'),
        ('min_withdrawal_kobo', '${MIN_WITHDRAWAL_KOBO}'),
        ('withdrawal_day', 'Thursday'),
        ('referral_referrer_bonus_credits', '${DEFAULT_REFERRER_BONUS_CREDITS}'),
        ('referral_referred_bonus_credits', '${DEFAULT_REFERRED_WELCOME_CREDITS}'),
        ('require_article_review', 'true'),
        ('earnings_hold_days', '${DEFAULT_EARNINGS_HOLD_DAYS}'),
        ('auto_payouts_enabled', 'false'),
        ('refund_request_window_days', '${DEFAULT_REFUND_REQUEST_WINDOW_DAYS}')
      ON CONFLICT (key) DO NOTHING;

      INSERT INTO credit_packages (id, name, slug, price_kobo, credits, bonus_credits, description, is_active, sort_order) VALUES
        ('pkg-starter', 'Starter', 'starter', 50000, 50, 0, 'Ideal for sampling single stories and opinion columns.', true, 1),
        ('pkg-basic', 'Basic', 'basic', 100000, 100, 0, 'Covers weekly special reports and market briefings.', true, 2),
        ('pkg-standard', 'Standard', 'standard', 200000, 200, 0, 'Built for regular readers across business intelligence.', true, 3),
        ('pkg-premium', 'Premium', 'premium', 500000, 500, 0, 'Full desk access for researchers and corporate teams.', true, 4),
        ('pkg-mega', 'Mega', 'mega', 1000000, 1000, 0, 'High-volume institutional reading wallet.', true, 5)
      ON CONFLICT (id) DO NOTHING;
    `,
  },
];

/** Applies any migrations not yet recorded. Safe to run on every deploy. */
export async function migrate(db: Db, log: (msg: string) => void = () => undefined): Promise<string[]> {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  const done = new Set(
    (await db.query<{ id: string }>('SELECT id FROM schema_migrations')).map((r) => r.id)
  );
  const applied: string[] = [];
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    await db.tx(async (q) => {
      // Serialize concurrent deploys: only one migrator holds this lock at a time.
      await q.query('SELECT pg_advisory_xact_lock(727274)');
      const already = await q.one('SELECT id FROM schema_migrations WHERE id = $1', [m.id]);
      if (already) return;
      for (const statement of splitSql(m.sql)) {
        await q.query(statement);
      }
      await q.query('INSERT INTO schema_migrations (id) VALUES ($1)', [m.id]);
      applied.push(m.id);
      log(`Applied migration ${m.id}`);
    });
  }
  return applied;
}

/** Splits a migration into statements (no semicolons inside our string literals or bodies). */
function splitSql(sql: string): string[] {
  return sql
    .split(/;\s*(?:\n|$)/)
    .map((s) =>
      s
        .split('\n')
        .filter((line) => !line.trim().startsWith('--'))
        .join('\n')
        .trim()
    )
    .filter(Boolean);
}
