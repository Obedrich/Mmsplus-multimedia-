import crypto from 'node:crypto';
import { hashPassword } from '../auth.ts';
import type { Db } from '../db/index.ts';
import { makeId, makeRef } from '../http.ts';
import { generateReferralCode } from '../routes/auth.ts';
import { getSettings } from '../services/settings.ts';
import { ensureWallet, grantPromoCredits, grantVerifiedPayment, unlockArticle, type PaymentRow } from '../services/wallet.ts';
import { SEED_ARTICLES } from './articles.ts';
import { seedDocumentFeatures } from './features.ts';

/**
 * Demo data for local development and preview deployments. Built through the
 * same wallet services the app uses, so every balance matches the ledger.
 * Never run against the live database.
 */

interface DemoUser {
  id: string;
  name: string;
  email: string;
  role: 'reader' | 'creator' | 'publisher' | 'admin';
  bio: string;
}

const PERSONAS: DemoUser[] = [
  { id: 'usr-reader-active', name: 'Amaka Nwosu', email: 'reader@mmsplus.ng', role: 'reader', bio: 'Supply chain analyst and maritime trade subscriber in Lagos.' },
  { id: 'usr-reader-zero', name: 'Tunde Bakare', email: 'exhausted@mmsplus.ng', role: 'reader', bio: 'Port logistics consultant evaluating prepaid credit bundles.' },
  { id: 'usr-publisher-lagos', name: 'Lagos Maritime Press', email: 'publisher@mmsplus.ng', role: 'publisher', bio: 'Institutional maritime & trade publishing house.' },
  { id: 'usr-creator-chidi', name: 'Chidi Okafor', email: 'creator@mmsplus.ng', role: 'creator', bio: 'Senior Maritime & Trade Intelligence Correspondent covering West African ports and AfCFTA.' },
  { id: 'usr-creator-zainab', name: 'Zainab Bello', email: 'zainab@mmsplus.ng', role: 'creator', bio: 'Energy Policy Fellow and Infrastructure Economist.' },
  { id: 'usr-admin-ngozi', name: 'Dr. Ngozi Adeyemi', email: 'admin@mmsplus.ng', role: 'admin', bio: 'MMS PLUS Platform Administrator.' },
  { id: 'usr-corp-1', name: 'Atlantic Maritime Group', email: 'desk@atlanticmaritime.ng', role: 'reader', bio: 'Corporate research subscription account.' },
];

const SUBSCRIBERS: Array<[string, string, string]> = [
  ['usr-r-1', 'Ibrahim Danjuma', 'ibrahim@northernfreight.ng'],
  ['usr-r-2', 'Funke Adebayo', 'funke@lagosports.ng'],
  ['usr-r-3', 'Emeka Eze', 'emeka@onitshatrade.ng'],
  ['usr-r-4', 'Aisha Yusuf', 'aisha@abujaenergy.ng'],
  ['usr-r-5', 'Sola Ogunleye', 'sola@ibadancargo.ng'],
  ['usr-r-6', 'Kemi Adeola', 'kemi@apapalogistics.ng'],
  ['usr-r-7', 'Bola Lawal', 'bola@maritimehub.ng'],
  ['usr-r-8', 'Nnamdi Obi', 'nnamdi@enugucapital.ng'],
  ['usr-r-9', 'Halima Musa', 'halima@kanodryport.ng'],
  ['usr-r-10', 'Femi Adesina', 'femi@westcoastship.ng'],
  ['usr-r-11', 'Grace Ojo', 'grace@calabarfreight.ng'],
  ['usr-r-12', 'Victor Bassey', 'victor@portharcourtmarine.ng'],
];

export interface SeedResult {
  seeded: boolean;
  password?: string;
  accounts?: Array<{ email: string; role: string }>;
}

export async function seedDemoData(db: Db, opts: { password?: string; log?: (msg: string) => void } = {}): Promise<SeedResult> {
  const log = opts.log ?? (() => undefined);
  const existing = await db.one<{ n: number }>('SELECT count(*)::int AS n FROM users');
  if (existing && existing.n > 0) {
    log('Database already has users; demo seed skipped.');
    return { seeded: false };
  }

  const password = opts.password ?? `Demo-${crypto.randomBytes(6).toString('base64url')}`;
  const passwordHash = await hashPassword(password);
  const settings = await getSettings(db);

  const allUsers: DemoUser[] = [
    ...PERSONAS,
    ...SUBSCRIBERS.map(([id, name, email]) => ({ id, name, email, role: 'reader' as const, bio: 'MMS PLUS subscriber.' })),
  ];

  await db.tx(async (q) => {
    for (const u of allUsers) {
      await q.query(
        `INSERT INTO users (id, name, email, password_hash, role, status, bio, referral_code, email_verified_at, created_at)
         VALUES ($1, $2, $3, $4, $5, 'active', $6, $7, now(), now() - interval '30 days')`,
        [u.id, u.name, u.email, passwordHash, u.role, u.bio, generateReferralCode(u.name, u.id)]
      );
      await ensureWallet(q, u.id);
    }

    for (const a of SEED_ARTICLES) {
      await q.query(
        `INSERT INTO articles (id, slug, title, subtitle, category, author_id, author_name, read_time_minutes, preview_content,
           full_content, status, is_featured, featured_rank, submitted_at, reviewed_at, published_at, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'published', $11, $12, $13, $13, $13, $13, $13)`,
        [a.id, a.slug, a.title, a.subtitle, a.category, a.authorId, a.authorName, a.readTime, a.preview, a.full,
          a.featured === 1, a.rank, a.publishedAt]
      );
    }

    // Referrals: Amaka invited Tunde (no purchase yet); Chidi invited Ibrahim (rewarded on first purchase below).
    for (const [referrer, referred] of [['usr-reader-active', 'usr-reader-zero'], ['usr-creator-chidi', 'usr-r-1']]) {
      const code = (await q.one<{ referral_code: string }>('SELECT referral_code FROM users WHERE id = $1', [referrer]))!.referral_code;
      await q.query('UPDATE users SET referred_by_user_id = $1 WHERE id = $2', [referrer, referred]);
      await q.query(
        `INSERT INTO referrals (id, referral_ref, referrer_user_id, referred_user_id, referral_code, referred_bonus_credits, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'pending_purchase')`,
        [makeId('ref'), makeRef('MMS-REF'), referrer, referred, code, settings.referredWelcomeCredits]
      );
      await grantPromoCredits(q, referred, settings.referredWelcomeCredits, 'Referral welcome bonus');
    }
  });

  const buy = async (userId: string, packageId: string, method = 'card') => {
    await db.tx(async (q) => {
      const pkg = (await q.one<{ name: string; price_kobo: number; credits: number; bonus_credits: number }>(
        'SELECT name, price_kobo, credits, bonus_credits FROM credit_packages WHERE id = $1',
        [packageId]
      ))!;
      const id = makeId('pay');
      const ref = makeRef('MMS-PAY');
      await q.query(
        `INSERT INTO payment_transactions (id, transaction_ref, user_id, package_id, amount_kobo, credits_to_grant, bonus_credits_to_grant, payment_method, provider, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'demo', 'pending')`,
        [id, ref, userId, packageId, pkg.price_kobo, pkg.credits, pkg.bonus_credits, method]
      );
      const payment = (await q.one<PaymentRow>(
        'SELECT p.*, $2::text AS package_name FROM payment_transactions p WHERE p.id = $1 FOR UPDATE',
        [id, pkg.name]
      ))!;
      await grantVerifiedPayment(q, payment, { reference: `DEMO-${ref}`, channel: method, status: 'success' }, settings);
    });
  };

  await buy('usr-reader-active', 'pkg-basic');
  await buy('usr-corp-1', 'pkg-mega', 'bank_transfer');
  await buy('usr-creator-zainab', 'pkg-standard');
  for (const [id] of SUBSCRIBERS) await buy(id, 'pkg-standard');

  const unlock = (userId: string, articleId: string) => unlockArticle(db, userId, articleId);
  await unlock('usr-reader-active', 'art-lekki-corridor');
  await unlock('usr-reader-active', 'art-barge-logistics-story');
  await unlock('usr-reader-active', 'art-opinion-single-window');
  for (const art of ['art-lekki-corridor', 'art-afcfta-rail-tariff', 'art-bi-insurance-marine']) await unlock('usr-corp-1', art);
  await unlock('usr-creator-zainab', 'art-lekki-corridor');
  for (const [id] of SUBSCRIBERS) {
    for (const art of ['art-lekki-corridor', 'art-afcfta-rail-tariff', 'art-bi-insurance-marine', 'art-barge-logistics-story', 'art-opinion-single-window', 'art-conference-port-decarbonization']) {
      await unlock(id, art);
    }
  }

  // Age the history so earnings have cleared the hold period and charts have a spread of days.
  await db.exec(`
    UPDATE article_unlocks SET unlocked_at = now() - (interval '1 hour' * (24 * 5 + (abs(hashtext(id)) % (24 * 20))));
    UPDATE creator_earnings e SET created_at = u.unlocked_at FROM article_unlocks u WHERE u.reading_tx_id = e.reading_tx_id;
    UPDATE payment_transactions SET created_at = now() - (interval '1 hour' * (24 * 26 + (abs(hashtext(id)) % 48))),
                                    verified_at = now() - (interval '1 hour' * (24 * 26 + (abs(hashtext(id)) % 48)));
    UPDATE credit_ledger SET created_at = now() - interval '25 days' WHERE entry_type IN ('purchase', 'promo_grant');
    UPDATE credit_ledger l SET created_at = u.unlocked_at FROM article_unlocks u WHERE l.reference_id = u.reading_tx_id;
    UPDATE credit_transactions SET created_at = now() - interval '25 days';
  `);

  // A failed and an abandoned checkout, plus a fraud alert, so the admin screens have something to show.
  await db.query(
    `INSERT INTO payment_transactions (id, transaction_ref, user_id, package_id, amount_kobo, credits_to_grant, payment_method, provider, status, failure_reason, created_at)
     VALUES ($1, $2, 'usr-reader-zero', 'pkg-standard', 200000, 200, 'card', 'demo', 'failed', 'Declined by issuing bank', now() - interval '90 minutes'),
            ($3, $4, 'usr-reader-zero', 'pkg-starter', 50000, 50, 'bank_transfer', 'demo', 'abandoned', 'Checkout not completed', now() - interval '2 days')`,
    [makeId('pay'), makeRef('MMS-PAY'), makeId('pay'), makeRef('MMS-PAY')]
  );
  await db.query(
    `INSERT INTO fraud_alerts (id, user_id, alert_type, severity, details, reference_id)
     VALUES ($1, 'usr-reader-zero', 'REPEATED_GATEWAY_FAILURES', 'medium', 'Several declined card attempts before switching to bank transfer.', 'demo')`,
    [makeId('frd')]
  );

  await seedDocumentFeatures(db, passwordHash);

  log(`Demo data seeded: ${allUsers.length + 3} users, ${SEED_ARTICLES.length + 3} articles.`);
  return {
    seeded: true,
    password,
    accounts: [
      ...PERSONAS.map((p) => ({ email: p.email, role: p.role as string })),
      { email: 'editor@mmsplus.ng', role: 'editor' },
      { email: 'finance@mmsplus.ng', role: 'finance' },
      { email: 'advertiser@mmsplus.ng', role: 'advertiser' },
    ],
  };
}
