import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import {
  DEFAULT_CATEGORY_CREDITS,
  DEFAULT_CREDIT_VALUE_NAIRA,
  DEFAULT_REFERRED_WELCOME_CREDITS,
  DEFAULT_REFERRER_BONUS_CREDITS,
  MIN_WITHDRAWAL_NAIRA,
  OFFICIAL_DOMAIN,
  buildReferralUrl,
  evaluateFraudSignals,
  formatShortDate,
  getNextThursdayDate,
  normalizeReferralCode,
  normalizeSignupRole,
  planCreditConsumption,
  validateReferralAttribution,
  validateWithdrawalRequest,
} from '../src/lib/walletEngine.ts';
import {
  ARTICLE_CATEGORIES,
  type ArticleCategory,
  type UserRole,
  type UserStatus,
} from '../src/types/mms.ts';
import {
  type AuthenticatedRequest,
  hashPassword,
  requireAuth,
  requireRole,
  signSessionToken,
  verifyPassword,
} from './auth.ts';
import { generateReferralCode, runInTransaction } from './db.ts';

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`;
}

function makeRef(prefix: string): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${datePart}-${rand}`;
}

function getSettings(db: DatabaseSync) {
  const rows = db.prepare('SELECT key, value FROM admin_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const creditValueNaira = Number(map.get('credit_value_naira') ?? DEFAULT_CREDIT_VALUE_NAIRA);
  let categoryCredits = { ...DEFAULT_CATEGORY_CREDITS };
  try {
    const parsed = JSON.parse(map.get('category_credits') ?? '{}');
    categoryCredits = { ...DEFAULT_CATEGORY_CREDITS, ...parsed };
  } catch {
    // fallback to default
  }
  const minWithdrawalNaira = Number(map.get('min_withdrawal_naira') ?? MIN_WITHDRAWAL_NAIRA);
  const withdrawalDay = map.get('withdrawal_day') ?? 'Thursday';
  const referrerBonusCredits = Number(
    map.get('referral_referrer_bonus_credits') ?? DEFAULT_REFERRER_BONUS_CREDITS
  );
  const referredWelcomeCredits = Number(
    map.get('referral_referred_bonus_credits') ?? DEFAULT_REFERRED_WELCOME_CREDITS
  );
  return {
    creditValueNaira,
    categoryCredits,
    minWithdrawalNaira,
    withdrawalDay,
    referrerBonusCredits,
    referredWelcomeCredits,
  };
}

function getWalletSummary(db: DatabaseSync, userId: string, creditValueNaira: number) {
  const row = db
    .prepare('SELECT user_id, purchased_credits, promo_credits, updated_at FROM reader_wallets WHERE user_id = ?')
    .get(userId) as
    | { user_id: string; purchased_credits: number; promo_credits: number; updated_at: string }
    | undefined;

  const purchasedCredits = row?.purchased_credits ?? 0;
  const promoCredits = row?.promo_credits ?? 0;
  const totalCredits = purchasedCredits + promoCredits;

  return {
    userId,
    purchasedCredits,
    promoCredits,
    totalCredits,
    creditValueNaira,
    monetaryEquivalentNaira: Math.round(totalCredits * creditValueNaira * 100) / 100,
    isExhausted: totalCredits === 0,
    isLowBalance: totalCredits > 0 && totalCredits <= 15,
    updatedAt: row?.updated_at ?? new Date().toISOString(),
  };
}

export function createApiRouter(db: DatabaseSync): Router {
  const router = Router();

  // Health check
  router.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public settings & packages
  router.get('/settings/public', (_req, res) => {
    const settings = getSettings(db);
    res.json(settings);
  });

  router.get('/packages', (_req, res) => {
    const rows = db
      .prepare(
        'SELECT id, name, slug, price_naira, credits, bonus_credits, description, is_active, sort_order FROM credit_packages WHERE is_active = 1 ORDER BY sort_order ASC, price_naira ASC'
      )
      .all() as Array<{
      id: string;
      name: string;
      slug: string;
      price_naira: number;
      credits: number;
      bonus_credits: number;
      description: string;
      is_active: number;
      sort_order: number;
    }>;

    res.json({
      packages: rows.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        priceNaira: r.price_naira,
        credits: r.credits,
        bonusCredits: r.bonus_credits,
        description: r.description,
        isActive: r.is_active === 1,
        sortOrder: r.sort_order,
      })),
    });
  });

  // Auth: Register, Login, Demo Switch, Me
  router.post('/auth/register', (req, res) => {
    const { name, email, password, role, referralCode } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Please provide your full name (at least 2 characters).' });
      return;
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const assignedRole: UserRole = normalizeSignupRole(role);
    const normalizedEmail = email.trim().toLowerCase();

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const userId = makeId('usr');
    const nowIso = new Date().toISOString();
    const passHash = hashPassword(password);
    const ownReferralCode = generateReferralCode(name, userId);

    const cleanedRefCode =
      typeof referralCode === 'string' && referralCode.trim()
        ? normalizeReferralCode(referralCode)
        : '';

    let referrer: { id: string; name: string; email: string; referral_code: string } | undefined;
    if (cleanedRefCode) {
      referrer = db
        .prepare(
          "SELECT id, name, email, referral_code FROM users WHERE referral_code = ? AND status = 'active'"
        )
        .get(cleanedRefCode) as
        | { id: string; name: string; email: string; referral_code: string }
        | undefined;

      const attrCheck = validateReferralAttribution({
        referrerUserId: referrer?.id ?? null,
        referrerEmail: referrer?.email ?? null,
        newUserId: userId,
        newUserEmail: normalizedEmail,
      });

      if (!attrCheck.valid) {
        res.status(400).json({ error: attrCheck.reason ?? 'Invalid referral code.' });
        return;
      }
    }

    const settings = getSettings(db);
    const welcomeCredits = referrer ? settings.referredWelcomeCredits : 0;

    runInTransaction(db, () => {
      db.prepare(
        `INSERT INTO users (
           id, name, email, password_hash, role, status, bio,
           referral_code, referred_by_user_id, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        userId,
        name.trim(),
        normalizedEmail,
        passHash,
        assignedRole,
        'active',
        '',
        ownReferralCode,
        referrer ? referrer.id : null,
        nowIso
      );

      db.prepare(
        'INSERT INTO reader_wallets (user_id, purchased_credits, promo_credits, updated_at) VALUES (?, 0, ?, ?)'
      ).run(userId, welcomeCredits, nowIso);

      if (referrer) {
        const refId = makeId('ref');
        const refCodeTx = makeRef('MMS-REF');
        db.prepare(`
          INSERT INTO referrals (
            id, referral_ref, referrer_user_id, referred_user_id, referral_code,
            referrer_bonus_credits, referred_bonus_credits, status, created_at, rewarded_at
          ) VALUES (?, ?, ?, ?, ?, 0, ?, 'pending_purchase', ?, NULL)
        `).run(refId, refCodeTx, referrer.id, userId, referrer.referral_code, welcomeCredits, nowIso);

        if (welcomeCredits > 0) {
          const promoRef = makeRef('MMS-REFL');
          db.prepare(`
            INSERT INTO credit_transactions (
              id, transaction_ref, user_id, package_id, payment_tx_id,
              credits_added, amount_naira, credit_type, status, created_at
            ) VALUES (?, ?, ?, NULL, NULL, ?, 0, 'promotional', 'completed', ?)
          `).run(makeId('ctx'), promoRef, userId, welcomeCredits, nowIso);

          db.prepare(`
            INSERT INTO credit_ledger (
              id, entry_ref, user_id, delta_purchased, delta_promo,
              balance_purchased_after, balance_promo_after, entry_type,
              reference_id, description, created_at
            ) VALUES (?, ?, ?, 0, ?, 0, ?, 'promo_grant', ?, ?, ?)
          `).run(
            makeId('ldg'),
            makeRef('LDG'),
            userId,
            welcomeCredits,
            welcomeCredits,
            promoRef,
            `Referral welcome bonus via ${referrer.name} (${referrer.referral_code})`,
            nowIso
          );
        }
      }
    });

    const token = signSessionToken(userId, assignedRole);
    res.status(201).json({
      token,
      user: {
        id: userId,
        name: name.trim(),
        email: normalizedEmail,
        role: assignedRole,
        status: 'active',
        bio: '',
        referralCode: ownReferralCode,
        referredByUserId: referrer ? referrer.id : null,
        createdAt: nowIso,
      },
      wallet: getWalletSummary(db, userId, settings.creditValueNaira),
    });
  });

  router.post('/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const user = db
      .prepare(
        'SELECT id, name, email, password_hash, role, status, bio, referral_code, referred_by_user_id, created_at FROM users WHERE email = ?'
      )
      .get(email.trim().toLowerCase()) as
      | {
          id: string;
          name: string;
          email: string;
          password_hash: string;
          role: UserRole;
          status: UserStatus;
          bio: string;
          referral_code: string;
          referred_by_user_id: string | null;
          created_at: string;
        }
      | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (user.status === 'suspended') {
      res.status(403).json({
        error: 'This account has been suspended by an administrator.',
        suspended: true,
      });
      return;
    }

    const token = signSessionToken(user.id, user.role);
    const settings = getSettings(db);
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        bio: user.bio,
        referralCode: user.referral_code,
        referredByUserId: user.referred_by_user_id,
        createdAt: user.created_at,
      },
      wallet: getWalletSummary(db, user.id, settings.creditValueNaira),
    });
  });

  // Explicit demo persona endpoint strictly restricted to the 4 seeded demo IDs
  const ALLOWED_DEMO_IDS = new Set([
    'usr-reader-active',
    'usr-reader-zero',
    'usr-publisher-lagos',
    'usr-creator-chidi',
    'usr-admin-ngozi',
  ]);

  router.post('/auth/demo-login', (req, res) => {
    const { demoUserId } = req.body ?? {};
    if (typeof demoUserId !== 'string' || !ALLOWED_DEMO_IDS.has(demoUserId)) {
      res.status(400).json({ error: 'Unknown demo persona.' });
      return;
    }
    const user = db
      .prepare(
        'SELECT id, name, email, role, status, bio, referral_code, referred_by_user_id, created_at FROM users WHERE id = ?'
      )
      .get(demoUserId) as
      | {
          id: string;
          name: string;
          email: string;
          role: UserRole;
          status: UserStatus;
          bio: string;
          referral_code: string;
          referred_by_user_id: string | null;
          created_at: string;
        }
      | undefined;

    if (!user) {
      res.status(404).json({ error: 'Demo user not found.' });
      return;
    }

    if (user.status === 'suspended') {
      res.status(403).json({ error: 'This account is currently suspended.', suspended: true });
      return;
    }

    const token = signSessionToken(user.id, user.role);
    const settings = getSettings(db);
    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        bio: user.bio,
        referralCode: user.referral_code,
        referredByUserId: user.referred_by_user_id,
        createdAt: user.created_at,
      },
      wallet: getWalletSummary(db, user.id, settings.creditValueNaira),
    });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = db
      .prepare(
        'SELECT id, name, email, role, status, bio, referral_code, referred_by_user_id, created_at FROM users WHERE id = ?'
      )
      .get(req.authUser!.id) as {
      id: string;
      name: string;
      email: string;
      role: UserRole;
      status: UserStatus;
      bio: string;
      referral_code: string;
      referred_by_user_id: string | null;
      created_at: string;
    };
    const settings = getSettings(db);
    res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        bio: user.bio,
        referralCode: user.referral_code,
        referredByUserId: user.referred_by_user_id,
        createdAt: user.created_at,
      },
      wallet: getWalletSummary(db, user.id, settings.creditValueNaira),
    });
  });

  // Referral Program: Public code lookup + Authenticated Referral Hub
  router.get('/referrals/resolve/:code', (req, res) => {
    const code = normalizeReferralCode(String(req.params.code ?? ''));
    if (!code) {
      res.status(400).json({ error: 'Referral code is required.' });
      return;
    }

    const referrer = db
      .prepare("SELECT id, name, referral_code FROM users WHERE referral_code = ? AND status = 'active'")
      .get(code) as { id: string; name: string; referral_code: string } | undefined;

    if (!referrer) {
      res.status(404).json({ error: 'Referral link or code was not recognized.' });
      return;
    }

    const settings = getSettings(db);
    res.json({
      valid: true,
      referralCode: referrer.referral_code,
      referrerName: referrer.name,
      referrerBonusCredits: settings.referrerBonusCredits,
      referredWelcomeCredits: settings.referredWelcomeCredits,
      officialDomain: OFFICIAL_DOMAIN,
    });
  });

  router.get('/referrals/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const settings = getSettings(db);
    const userRow = db
      .prepare('SELECT id, name, referral_code FROM users WHERE id = ?')
      .get(userId) as { id: string; name: string; referral_code: string };

    const referralCode = userRow.referral_code || generateReferralCode(userRow.name, userRow.id);

    const rows = db
      .prepare(
        `SELECT r.id, r.referral_ref, r.referred_user_id, u.name AS referred_user_name,
                u.role AS referred_user_role, r.referral_code, r.referrer_bonus_credits,
                r.referred_bonus_credits, r.status, r.created_at, r.rewarded_at
         FROM referrals r
         JOIN users u ON u.id = r.referred_user_id
         WHERE r.referrer_user_id = ?
         ORDER BY r.created_at DESC`
      )
      .all(userId) as Array<{
      id: string;
      referral_ref: string;
      referred_user_id: string;
      referred_user_name: string;
      referred_user_role: UserRole;
      referral_code: string;
      referrer_bonus_credits: number;
      referred_bonus_credits: number;
      status: 'pending_purchase' | 'rewarded';
      created_at: string;
      rewarded_at: string | null;
    }>;

    const rewardedCount = rows.filter((r) => r.status === 'rewarded').length;
    const pendingCount = rows.filter((r) => r.status === 'pending_purchase').length;
    const totalCreditsEarned = rows.reduce((sum, r) => sum + r.referrer_bonus_credits, 0);

    const forwardedProto = String(req.headers['x-forwarded-proto'] ?? req.protocol ?? 'https').split(',')[0].trim();
    const forwardedHost = String(req.headers['x-forwarded-host'] ?? req.get('host') ?? '').split(',')[0].trim();
    const requestOrigin = forwardedHost ? `${forwardedProto}://${forwardedHost}` : '';
    const appOrigin = (process.env.APP_URL || requestOrigin || OFFICIAL_DOMAIN).replace(/\/+$/, '');

    res.json({
      referralCode,
      referralLink: buildReferralUrl(referralCode, appOrigin),
      officialDomain: OFFICIAL_DOMAIN,
      referrerBonusCredits: settings.referrerBonusCredits,
      referredWelcomeCredits: settings.referredWelcomeCredits,
      stats: {
        totalInvited: rows.length,
        rewardedCount,
        pendingCount,
        totalCreditsEarned,
      },
      referrals: rows.map((r) => ({
        id: r.id,
        referralRef: r.referral_ref,
        referredUserId: r.referred_user_id,
        referredUserName: r.referred_user_name,
        referredUserRole: r.referred_user_role,
        referralCode: r.referral_code,
        referrerBonusCredits: r.referrer_bonus_credits,
        referredBonusCredits: r.referred_bonus_credits,
        status: r.status,
        createdAt: r.created_at,
        rewardedAt: r.rewarded_at,
      })),
    });
  });

  // Articles Catalog (public previews + unlocked indicator if authenticated)
  router.get('/articles', (req: AuthenticatedRequest, res) => {
    const settings = getSettings(db);
    const rows = db
      .prepare(
        `SELECT id, slug, title, subtitle, category, author_id, author_name,
                read_time_minutes, preview_content, published_at, is_featured, featured_rank
         FROM articles
         WHERE status = 'published'
         ORDER BY is_featured DESC, featured_rank ASC, published_at DESC`
      )
      .all() as Array<{
      id: string;
      slug: string;
      title: string;
      subtitle: string;
      category: ArticleCategory;
      author_id: string;
      author_name: string;
      read_time_minutes: number;
      preview_content: string;
      published_at: string;
      is_featured: number;
      featured_rank: number;
    }>;

    const unlockMap = new Map<string, string>();
    if (req.authUser) {
      const unlocks = db
        .prepare("SELECT article_id, reading_tx_id FROM article_unlocks WHERE user_id = ? AND status = 'unlocked'")
        .all(req.authUser.id) as Array<{ article_id: string; reading_tx_id: string }>;
      for (const u of unlocks) {
        unlockMap.set(u.article_id, u.reading_tx_id);
      }
    }

    const articles = rows.map((a) => {
      const creditCost = settings.categoryCredits[a.category] ?? 15;
      const readingTxId = unlockMap.get(a.id);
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
        publishedAt: a.published_at,
        isFeatured: a.is_featured === 1,
        featuredRank: a.featured_rank,
        creditCost,
        nairaEquivalent: Math.round(creditCost * settings.creditValueNaira * 100) / 100,
        isUnlocked: Boolean(readingTxId),
        readingTxId,
      };
    });

    res.json({ articles, settings });
  });

  // Article Detail (returns preview if locked, full content if unlocked or author/admin)
  router.get('/articles/:id', (req: AuthenticatedRequest, res) => {
    const settings = getSettings(db);
    const article = db
      .prepare('SELECT * FROM articles WHERE id = ? AND status = ?')
      .get(req.params.id, 'published') as
      | {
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
          published_at: string;
          is_featured: number;
          featured_rank: number;
        }
      | undefined;

    if (!article) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }

    const creditCost = settings.categoryCredits[article.category] ?? 15;
    let isUnlocked = false;
    let readingTxId: string | undefined;
    let lockedReason: 'auth_required' | 'insufficient_credits' | undefined;
    let shortfallCredits: number | undefined;

    if (req.authUser) {
      const unlockRow = db
        .prepare("SELECT reading_tx_id FROM article_unlocks WHERE user_id = ? AND article_id = ? AND status = 'unlocked'")
        .get(req.authUser.id, article.id) as { reading_tx_id: string } | undefined;

      if (unlockRow) {
        isUnlocked = true;
        readingTxId = unlockRow.reading_tx_id;
      } else {
        const wallet = getWalletSummary(db, req.authUser.id, settings.creditValueNaira);
        if (wallet.totalCredits < creditCost) {
          lockedReason = 'insufficient_credits';
          shortfallCredits = creditCost - wallet.totalCredits;
        }
      }
    } else {
      lockedReason = 'auth_required';
    }

    res.json({
      article: {
        id: article.id,
        slug: article.slug,
        title: article.title,
        subtitle: article.subtitle,
        category: article.category,
        authorId: article.author_id,
        authorName: article.author_name,
        readTimeMinutes: article.read_time_minutes,
        previewContent: article.preview_content,
        publishedAt: article.published_at,
        isFeatured: article.is_featured === 1,
        featuredRank: article.featured_rank,
        creditCost,
        nairaEquivalent: Math.round(creditCost * settings.creditValueNaira * 100) / 100,
        isUnlocked,
        readingTxId,
        fullContent: isUnlocked ? article.full_content : null,
        lockedReason,
        shortfallCredits,
      },
    });
  });

  // Atomic Pay-Per-Read Article Unlock
  router.post('/articles/:id/unlock', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const articleId = String(req.params.id);

    try {
      const result = runInTransaction(db, () => {
        const settings = getSettings(db);
        const article = db
          .prepare('SELECT * FROM articles WHERE id = ? AND status = ?')
          .get(articleId, 'published') as
          | {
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
              published_at: string;
              is_featured: number;
              featured_rank: number;
            }
          | undefined;

        if (!article) {
          return { status: 404 as const, body: { error: 'Article not found.' } };
        }

        // Prevent charging twice for an already-unlocked article
        const existingUnlock = db
          .prepare("SELECT reading_tx_id FROM article_unlocks WHERE user_id = ? AND article_id = ? AND status = 'unlocked'")
          .get(userId, articleId) as { reading_tx_id: string } | undefined;

        if (existingUnlock) {
          const wallet = getWalletSummary(db, userId, settings.creditValueNaira);
          return {
            status: 200 as const,
            body: {
              alreadyUnlocked: true,
              readingTxId: existingUnlock.reading_tx_id,
              wallet,
              article: {
                id: article.id,
                slug: article.slug,
                title: article.title,
                subtitle: article.subtitle,
                category: article.category,
                authorId: article.author_id,
                authorName: article.author_name,
                readTimeMinutes: article.read_time_minutes,
                previewContent: article.preview_content,
                fullContent: article.full_content,
                publishedAt: article.published_at,
                isFeatured: article.is_featured === 1,
                featuredRank: article.featured_rank,
                creditCost: settings.categoryCredits[article.category] ?? 15,
                nairaEquivalent:
                  Math.round((settings.categoryCredits[article.category] ?? 15) * settings.creditValueNaira * 100) /
                  100,
                isUnlocked: true,
                readingTxId: existingUnlock.reading_tx_id,
              },
            },
          };
        }

        const walletRow = db
          .prepare('SELECT purchased_credits, promo_credits FROM reader_wallets WHERE user_id = ?')
          .get(userId) as { purchased_credits: number; promo_credits: number } | undefined;

        const purchased = walletRow?.purchased_credits ?? 0;
        const promo = walletRow?.promo_credits ?? 0;
        const creditCost = settings.categoryCredits[article.category] ?? 15;

        const plan = planCreditConsumption(purchased, promo, creditCost, settings.creditValueNaira);
        if (!plan.sufficient) {
          return {
            status: 402 as const,
            body: {
              error:
                plan.totalAvailable === 0
                  ? 'Your reading credits have been exhausted.'
                  : `Insufficient reading credits. You need ${creditCost} credits (${plan.shortfallCredits} more).`,
              exhausted: plan.totalAvailable === 0,
              requiredCredits: creditCost,
              availableCredits: plan.totalAvailable,
              shortfallCredits: plan.shortfallCredits,
              wallet: getWalletSummary(db, userId, settings.creditValueNaira),
            },
          };
        }

        const nowIso = new Date().toISOString();
        const readingTxId = makeRef('READ-TX');
        const unlockId = makeId('unl');

        // 1. Deduct credits atomically
        db.prepare(
          'UPDATE reader_wallets SET purchased_credits = ?, promo_credits = ?, updated_at = ? WHERE user_id = ?'
        ).run(plan.remainingPurchasedCredits, plan.remainingPromoCredits, nowIso, userId);

        // 2. Record article unlock
        db.prepare(`
          INSERT INTO article_unlocks (
            id, reading_tx_id, user_id, article_id, credits_charged,
            purchased_credits_used, promo_credits_used, monetary_value_naira, status, unlocked_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'unlocked', ?)
        `).run(
          unlockId,
          readingTxId,
          userId,
          articleId,
          creditCost,
          plan.purchasedCreditsUsed,
          plan.promoCreditsUsed,
          plan.monetaryValueNaira,
          nowIso
        );

        // 3. Append permanent credit ledger record
        db.prepare(`
          INSERT INTO credit_ledger (
            id, entry_ref, user_id, delta_purchased, delta_promo,
            balance_purchased_after, balance_promo_after, entry_type,
            reference_id, description, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'article_unlock', ?, ?, ?)
        `).run(
          makeId('ldg'),
          makeRef('LDG'),
          userId,
          -plan.purchasedCreditsUsed,
          -plan.promoCreditsUsed,
          plan.remainingPurchasedCredits,
          plan.remainingPromoCredits,
          readingTxId,
          `Unlocked: ${article.title}`,
          nowIso
        );

        // 4. Record creator 80/20 earnings (UNIQUE on reading_tx_id prevents double distribution)
        if (plan.monetaryValueNaira > 0) {
          db.prepare(`
            INSERT INTO creator_earnings (
              id, earning_ref, reading_tx_id, creator_id, article_id,
              gross_naira, creator_share_naira, platform_share_naira, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)
          `).run(
            makeId('ern'),
            makeRef('ERN'),
            readingTxId,
            article.author_id,
            articleId,
            plan.revenueSplit.grossNaira,
            plan.revenueSplit.creatorShareNaira,
            plan.revenueSplit.platformShareNaira,
            nowIso
          );
        }

        const updatedWallet = getWalletSummary(db, userId, settings.creditValueNaira);
        return {
          status: 200 as const,
          body: {
            alreadyUnlocked: false,
            readingTxId,
            creditsCharged: creditCost,
            wallet: updatedWallet,
            article: {
              id: article.id,
              slug: article.slug,
              title: article.title,
              subtitle: article.subtitle,
              category: article.category,
              authorId: article.author_id,
              authorName: article.author_name,
              readTimeMinutes: article.read_time_minutes,
              previewContent: article.preview_content,
              fullContent: article.full_content,
              publishedAt: article.published_at,
              isFeatured: article.is_featured === 1,
              featuredRank: article.featured_rank,
              creditCost,
              nairaEquivalent: Math.round(creditCost * settings.creditValueNaira * 100) / 100,
              isUnlocked: true,
              readingTxId,
            },
          },
        };
      });

      res.status(result.status).json(result.body);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to unlock article.',
      });
    }
  });

  // Automatic credit restoration if article fails to load after deduction (§8 & §12)
  router.post('/articles/:id/restore-on-error', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const articleId = String(req.params.id);
    const { readingTxId } = req.body ?? {};

    if (typeof readingTxId !== 'string' || !readingTxId.trim()) {
      res.status(400).json({ error: 'readingTxId is required for credit restoration.' });
      return;
    }

    const result = runInTransaction(db, () => {
      const settings = getSettings(db);
      const unlock = db
        .prepare(
          "SELECT * FROM article_unlocks WHERE reading_tx_id = ? AND user_id = ? AND article_id = ? AND status = 'unlocked'"
        )
        .get(readingTxId.trim(), userId, articleId) as
        | {
            id: string;
            reading_tx_id: string;
            credits_charged: number;
            purchased_credits_used: number;
            promo_credits_used: number;
          }
        | undefined;

      if (!unlock) {
        return {
          status: 404 as const,
          body: { error: 'No active unlock found to restore for this transaction.' },
        };
      }

      const nowIso = new Date().toISOString();
      const walletRow = db
        .prepare('SELECT purchased_credits, promo_credits FROM reader_wallets WHERE user_id = ?')
        .get(userId) as { purchased_credits: number; promo_credits: number };

      const newPurchased = walletRow.purchased_credits + unlock.purchased_credits_used;
      const newPromo = walletRow.promo_credits + unlock.promo_credits_used;

      db.prepare("UPDATE article_unlocks SET status = 'refunded' WHERE id = ?").run(unlock.id);
      db.prepare("UPDATE creator_earnings SET status = 'reversed' WHERE reading_tx_id = ?").run(
        unlock.reading_tx_id
      );
      db.prepare(
        'UPDATE reader_wallets SET purchased_credits = ?, promo_credits = ?, updated_at = ? WHERE user_id = ?'
      ).run(newPurchased, newPromo, nowIso, userId);

      db.prepare(`
        INSERT INTO credit_ledger (
          id, entry_ref, user_id, delta_purchased, delta_promo,
          balance_purchased_after, balance_promo_after, entry_type,
          reference_id, description, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'refund_restore', ?, ?, ?)
      `).run(
        makeId('ldg'),
        makeRef('LDG'),
        userId,
        unlock.purchased_credits_used,
        unlock.promo_credits_used,
        newPurchased,
        newPromo,
        unlock.reading_tx_id,
        `Automatic restoration for article load failure (${unlock.reading_tx_id})`,
        nowIso
      );

      return {
        status: 200 as const,
        body: {
          restoredCredits: unlock.credits_charged,
          wallet: getWalletSummary(db, userId, settings.creditValueNaira),
          message: `${unlock.credits_charged} credits were automatically restored to your wallet.`,
        },
      };
    });

    res.status(result.status).json(result.body);
  });

  // Payment Initiation & Backend Verification (§3 & §8)
  router.post('/payments/initiate', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { packageId, paymentMethod } = req.body ?? {};
    if (typeof packageId !== 'string' || typeof paymentMethod !== 'string' || !paymentMethod.trim()) {
      res.status(400).json({ error: 'Package and payment method are required.' });
      return;
    }

    const pkg = db
      .prepare('SELECT * FROM credit_packages WHERE id = ? AND is_active = 1')
      .get(packageId) as
      | { id: string; name: string; price_naira: number; credits: number; bonus_credits: number }
      | undefined;

    if (!pkg) {
      res.status(404).json({ error: 'Selected credit package is unavailable.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const payId = makeId('pay');
    const txRef = makeRef('MMS-PAY');
    const totalCredits = pkg.credits + pkg.bonus_credits;

    db.prepare(`
      INSERT INTO payment_transactions (
        id, transaction_ref, user_id, package_id, amount_naira, credits_to_grant,
        payment_method, status, gateway_reference, created_at, verified_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, NULL)
    `).run(payId, txRef, userId, pkg.id, pkg.price_naira, totalCredits, paymentMethod.trim(), nowIso);

    // Check high-velocity purchase attempts
    const tenMinsAgo = new Date(Date.now() - 10 * 60_000).toISOString();
    const velocityRow = db
      .prepare('SELECT COUNT(*) AS cnt FROM payment_transactions WHERE user_id = ? AND created_at >= ?')
      .get(userId, tenMinsAgo) as { cnt: number };

    const flags = evaluateFraudSignals({
      duplicateCallbackAttempted: false,
      recentPurchasesLast10Min: velocityRow.cnt,
      recentFailedPaymentsLast30Min: 0,
    });
    for (const f of flags) {
      db.prepare(
        'INSERT INTO fraud_alerts (id, user_id, alert_type, severity, details, reference_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
      ).run(makeId('frd'), userId, f.alertType, f.severity, f.details, txRef, 'open', nowIso);
    }

    res.status(201).json({
      payment: {
        id: payId,
        transactionRef: txRef,
        packageId: pkg.id,
        packageName: pkg.name,
        amountNaira: pkg.price_naira,
        creditsToGrant: pkg.credits,
        bonusCreditsToGrant: pkg.bonus_credits,
        paymentMethod: paymentMethod.trim(),
        status: 'pending',
        createdAt: nowIso,
      },
    });
  });

  router.post('/payments/verify', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const { transactionRef, gatewayOutcome } = req.body ?? {};
    if (typeof transactionRef !== 'string' || !transactionRef.trim()) {
      res.status(400).json({ error: 'Transaction reference is required.' });
      return;
    }

    const outcome =
      gatewayOutcome === 'failed' || gatewayOutcome === 'pending' ? gatewayOutcome : 'verified';

    const result = runInTransaction(db, () => {
      const settings = getSettings(db);
      const payment = db
        .prepare(
          `SELECT p.*, pkg.name AS package_name, pkg.credits AS base_credits, pkg.bonus_credits AS bonus_credits
           FROM payment_transactions p
           JOIN credit_packages pkg ON pkg.id = p.package_id
           WHERE p.transaction_ref = ?`
        )
        .get(transactionRef.trim()) as
        | {
            id: string;
            transaction_ref: string;
            user_id: string;
            package_id: string;
            package_name: string;
            amount_naira: number;
            credits_to_grant: number;
            base_credits: number;
            bonus_credits: number;
            payment_method: string;
            status: 'pending' | 'verified' | 'failed' | 'refunded';
            gateway_reference: string | null;
            created_at: string;
            verified_at: string | null;
          }
        | undefined;

      if (!payment) {
        return { status: 404 as const, body: { error: 'Payment transaction reference not found.' } };
      }
      if (payment.user_id !== userId && req.authUser!.role !== 'admin') {
        return { status: 403 as const, body: { error: 'Not authorized to verify this payment.' } };
      }

      const nowIso = new Date().toISOString();

      // Prevent duplicate payment callbacks from adding credits twice (§8)
      if (payment.status === 'verified') {
        const flags = evaluateFraudSignals({
          duplicateCallbackAttempted: true,
          recentPurchasesLast10Min: 0,
          recentFailedPaymentsLast30Min: 0,
        });
        for (const f of flags) {
          db.prepare(
            'INSERT INTO fraud_alerts (id, user_id, alert_type, severity, details, reference_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          ).run(makeId('frd'), payment.user_id, f.alertType, f.severity, f.details, payment.transaction_ref, 'open', nowIso);
        }
        return {
          status: 200 as const,
          body: {
            alreadyVerified: true,
            status: 'verified',
            message: 'Payment was already verified earlier. Duplicate callback blocked—no extra credits added.',
            wallet: getWalletSummary(db, payment.user_id, settings.creditValueNaira),
            payment: {
              id: payment.id,
              transactionRef: payment.transaction_ref,
              status: payment.status,
              amountNaira: payment.amount_naira,
              creditsToGrant: payment.credits_to_grant,
              gatewayReference: payment.gateway_reference,
              verifiedAt: payment.verified_at,
            },
          },
        };
      }

      if (outcome === 'failed') {
        db.prepare("UPDATE payment_transactions SET status = 'failed', gateway_reference = ? WHERE id = ?").run(
          makeRef('GW-ERR'),
          payment.id
        );

        const thirtyMinsAgo = new Date(Date.now() - 30 * 60_000).toISOString();
        const failedCountRow = db
          .prepare(
            "SELECT COUNT(*) AS cnt FROM payment_transactions WHERE user_id = ? AND status = 'failed' AND created_at >= ?"
          )
          .get(payment.user_id, thirtyMinsAgo) as { cnt: number };

        const flags = evaluateFraudSignals({
          duplicateCallbackAttempted: false,
          recentPurchasesLast10Min: 0,
          recentFailedPaymentsLast30Min: failedCountRow.cnt,
        });
        for (const f of flags) {
          db.prepare(
            'INSERT INTO fraud_alerts (id, user_id, alert_type, severity, details, reference_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          ).run(makeId('frd'), payment.user_id, f.alertType, f.severity, f.details, payment.transaction_ref, 'open', nowIso);
        }

        return {
          status: 402 as const,
          body: {
            status: 'failed',
            error: 'Payment verification failed at the gateway. No spendable credits were added.',
            wallet: getWalletSummary(db, payment.user_id, settings.creditValueNaira),
          },
        };
      }

      if (outcome === 'pending') {
        db.prepare("UPDATE payment_transactions SET status = 'pending', gateway_reference = ? WHERE id = ?").run(
          makeRef('GW-PEND'),
          payment.id
        );
        return {
          status: 202 as const,
          body: {
            status: 'pending',
            message: 'Payment is awaiting gateway settlement confirmation. Credits remain locked until verified.',
            wallet: getWalletSummary(db, payment.user_id, settings.creditValueNaira),
          },
        };
      }

      // Verified success -> atomically add purchased credits + any package bonus credits
      const gatewayRef = makeRef('GW-OK');
      db.prepare(
        "UPDATE payment_transactions SET status = 'verified', gateway_reference = ?, verified_at = ? WHERE id = ?"
      ).run(gatewayRef, nowIso, payment.id);

      const walletRow = db
        .prepare('SELECT purchased_credits, promo_credits FROM reader_wallets WHERE user_id = ?')
        .get(payment.user_id) as { purchased_credits: number; promo_credits: number };

      const newPurchased = walletRow.purchased_credits + payment.base_credits;
      const newPromo = walletRow.promo_credits + payment.bonus_credits;

      db.prepare(
        'UPDATE reader_wallets SET purchased_credits = ?, promo_credits = ?, updated_at = ? WHERE user_id = ?'
      ).run(newPurchased, newPromo, nowIso, payment.user_id);

      db.prepare(`
        INSERT INTO credit_transactions (
          id, transaction_ref, user_id, package_id, payment_tx_id,
          credits_added, amount_naira, credit_type, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'purchased', 'completed', ?)
      `).run(
        makeId('ctx'),
        payment.transaction_ref,
        payment.user_id,
        payment.package_id,
        payment.id,
        payment.base_credits,
        payment.amount_naira,
        nowIso
      );

      if (payment.bonus_credits > 0) {
        db.prepare(`
          INSERT INTO credit_transactions (
            id, transaction_ref, user_id, package_id, payment_tx_id,
            credits_added, amount_naira, credit_type, status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 0, 'promotional', 'completed', ?)
        `).run(
          makeId('ctx'),
          `${payment.transaction_ref}-BONUS`,
          payment.user_id,
          payment.package_id,
          payment.id,
          payment.bonus_credits,
          nowIso
        );
      }

      db.prepare(`
        INSERT INTO credit_ledger (
          id, entry_ref, user_id, delta_purchased, delta_promo,
          balance_purchased_after, balance_promo_after, entry_type,
          reference_id, description, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'purchase', ?, ?, ?)
      `).run(
        makeId('ldg'),
        makeRef('LDG'),
        payment.user_id,
        payment.base_credits,
        payment.bonus_credits,
        newPurchased,
        newPromo,
        payment.transaction_ref,
        `Purchased ${payment.package_name} (${payment.base_credits} credits · ₦${payment.amount_naira.toLocaleString('en-NG')})`,
        nowIso
      );

      // Award referrer bonus promo credits if this buyer was referred and hasn't triggered reward yet
      let referralRewarded: { referrerName: string; bonusCredits: number } | undefined;
      const pendingReferral = db
        .prepare(
          `SELECT r.id, r.referral_ref, r.referrer_user_id, u.name AS referrer_name
           FROM referrals r
           JOIN users u ON u.id = r.referrer_user_id
           WHERE r.referred_user_id = ? AND r.status = 'pending_purchase' AND u.status = 'active'`
        )
        .get(payment.user_id) as
        | { id: string; referral_ref: string; referrer_user_id: string; referrer_name: string }
        | undefined;

      if (pendingReferral && settings.referrerBonusCredits > 0) {
        const refWallet = db
          .prepare('SELECT purchased_credits, promo_credits FROM reader_wallets WHERE user_id = ?')
          .get(pendingReferral.referrer_user_id) as
          | { purchased_credits: number; promo_credits: number }
          | undefined;

        if (refWallet) {
          const bonus = settings.referrerBonusCredits;
          const nextRefPromo = refWallet.promo_credits + bonus;
          const bonusRef = makeRef('MMS-REFR');

          db.prepare(
            'UPDATE reader_wallets SET promo_credits = ?, updated_at = ? WHERE user_id = ?'
          ).run(nextRefPromo, nowIso, pendingReferral.referrer_user_id);

          db.prepare(
            `UPDATE referrals
             SET status = 'rewarded', referrer_bonus_credits = ?, rewarded_at = ?
             WHERE id = ?`
          ).run(bonus, nowIso, pendingReferral.id);

          db.prepare(`
            INSERT INTO credit_transactions (
              id, transaction_ref, user_id, package_id, payment_tx_id,
              credits_added, amount_naira, credit_type, status, created_at
            ) VALUES (?, ?, ?, NULL, ?, ?, 0, 'promotional', 'completed', ?)
          `).run(makeId('ctx'), bonusRef, pendingReferral.referrer_user_id, payment.id, bonus, nowIso);

          db.prepare(`
            INSERT INTO credit_ledger (
              id, entry_ref, user_id, delta_purchased, delta_promo,
              balance_purchased_after, balance_promo_after, entry_type,
              reference_id, description, created_at
            ) VALUES (?, ?, ?, 0, ?, ?, ?, 'promo_grant', ?, ?, ?)
          `).run(
            makeId('ldg'),
            makeRef('LDG'),
            pendingReferral.referrer_user_id,
            bonus,
            refWallet.purchased_credits,
            nextRefPromo,
            bonusRef,
            `Referral reward for inviting a paying reader (${pendingReferral.referral_ref})`,
            nowIso
          );

          referralRewarded = {
            referrerName: pendingReferral.referrer_name,
            bonusCredits: bonus,
          };
        }
      }

      return {
        status: 200 as const,
        body: {
          alreadyVerified: false,
          status: 'verified',
          message: `${payment.credits_to_grant} credits verified and added to your wallet.`,
          referralRewarded,
          wallet: getWalletSummary(db, payment.user_id, settings.creditValueNaira),
          payment: {
            id: payment.id,
            transactionRef: payment.transaction_ref,
            packageName: payment.package_name,
            amountNaira: payment.amount_naira,
            creditsToGrant: payment.credits_to_grant,
            paymentMethod: payment.payment_method,
            status: 'verified',
            gatewayReference: gatewayRef,
            verifiedAt: nowIso,
          },
        },
      };
    });

    res.status(result.status).json(result.body);
  });

  // Reader Dashboard Data
  router.get('/reader/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const settings = getSettings(db);
    const wallet = getWalletSummary(db, userId, settings.creditValueNaira);

    const purchases = db
      .prepare(
        `SELECT ct.id, ct.transaction_ref, ct.user_id, ct.package_id, pkg.name AS package_name,
                ct.payment_tx_id, pt.payment_method, ct.credits_added, ct.amount_naira,
                ct.credit_type, ct.status, ct.created_at
         FROM credit_transactions ct
         LEFT JOIN credit_packages pkg ON pkg.id = ct.package_id
         LEFT JOIN payment_transactions pt ON pt.id = ct.payment_tx_id
         WHERE ct.user_id = ?
         ORDER BY ct.created_at DESC`
      )
      .all(userId) as Array<{
      id: string;
      transaction_ref: string;
      user_id: string;
      package_id: string | null;
      package_name: string | null;
      payment_tx_id: string | null;
      payment_method: string | null;
      credits_added: number;
      amount_naira: number;
      credit_type: 'purchased' | 'promotional' | 'refund';
      status: 'completed' | 'refunded';
      created_at: string;
    }>;

    const paymentHistory = db
      .prepare(
        `SELECT pt.id, pt.transaction_ref, pt.user_id, pt.package_id, pkg.name AS package_name,
                pt.amount_naira, pt.credits_to_grant, pt.payment_method, pt.status,
                pt.gateway_reference, pt.created_at, pt.verified_at
         FROM payment_transactions pt
         JOIN credit_packages pkg ON pkg.id = pt.package_id
         WHERE pt.user_id = ?
         ORDER BY pt.created_at DESC`
      )
      .all(userId) as Array<{
      id: string;
      transaction_ref: string;
      user_id: string;
      package_id: string;
      package_name: string;
      amount_naira: number;
      credits_to_grant: number;
      payment_method: string;
      status: 'pending' | 'verified' | 'failed' | 'refunded';
      gateway_reference: string | null;
      created_at: string;
      verified_at: string | null;
    }>;

    const unlocks = db
      .prepare(
        `SELECT u.id, u.reading_tx_id, u.article_id, a.title AS article_title, a.category,
                a.author_name, u.credits_charged, u.purchased_credits_used, u.promo_credits_used,
                u.monetary_value_naira, u.status, u.unlocked_at
         FROM article_unlocks u
         JOIN articles a ON a.id = u.article_id
         WHERE u.user_id = ?
         ORDER BY u.unlocked_at DESC`
      )
      .all(userId) as Array<{
      id: string;
      reading_tx_id: string;
      article_id: string;
      article_title: string;
      category: ArticleCategory;
      author_name: string;
      credits_charged: number;
      purchased_credits_used: number;
      promo_credits_used: number;
      monetary_value_naira: number;
      status: 'unlocked' | 'refunded';
      unlocked_at: string;
    }>;

    const ledger = db
      .prepare(
        `SELECT id, entry_ref, user_id, delta_purchased, delta_promo,
                balance_purchased_after, balance_promo_after, entry_type,
                reference_id, description, created_at
         FROM credit_ledger
         WHERE user_id = ?
         ORDER BY created_at DESC`
      )
      .all(userId) as Array<{
      id: string;
      entry_ref: string;
      user_id: string;
      delta_purchased: number;
      delta_promo: number;
      balance_purchased_after: number;
      balance_promo_after: number;
      entry_type: 'purchase' | 'promo_grant' | 'article_unlock' | 'refund_restore' | 'admin_adjustment';
      reference_id: string;
      description: string;
      created_at: string;
    }>;

    res.json({
      wallet,
      purchases: purchases.map((p) => ({
        id: p.id,
        transactionRef: p.transaction_ref,
        userId: p.user_id,
        packageId: p.package_id,
        packageName: p.package_name ?? undefined,
        paymentTxId: p.payment_tx_id,
        paymentMethod: p.payment_method ?? undefined,
        creditsAdded: p.credits_added,
        amountNaira: p.amount_naira,
        creditType: p.credit_type,
        status: p.status,
        createdAt: p.created_at,
      })),
      paymentHistory: paymentHistory.map((p) => ({
        id: p.id,
        transactionRef: p.transaction_ref,
        userId: p.user_id,
        packageId: p.package_id,
        packageName: p.package_name,
        amountNaira: p.amount_naira,
        creditsToGrant: p.credits_to_grant,
        paymentMethod: p.payment_method,
        status: p.status,
        gatewayReference: p.gateway_reference,
        createdAt: p.created_at,
        verifiedAt: p.verified_at,
      })),
      unlocks: unlocks.map((u) => ({
        id: u.id,
        readingTxId: u.reading_tx_id,
        articleId: u.article_id,
        articleTitle: u.article_title,
        category: u.category,
        authorName: u.author_name,
        creditsCharged: u.credits_charged,
        purchasedCreditsUsed: u.purchased_credits_used,
        promoCreditsUsed: u.promo_credits_used,
        monetaryValueNaira: u.monetary_value_naira,
        status: u.status,
        unlockedAt: u.unlocked_at,
      })),
      ledger: ledger.map((l) => ({
        id: l.id,
        entryRef: l.entry_ref,
        userId: l.user_id,
        deltaPurchased: l.delta_purchased,
        deltaPromo: l.delta_promo,
        balancePurchasedAfter: l.balance_purchased_after,
        balancePromoAfter: l.balance_promo_after,
        entryType: l.entry_type,
        referenceId: l.reference_id,
        description: l.description,
        createdAt: l.created_at,
      })),
    });
  });

  // Creator & Publisher Studio Dashboard, Publishing & Withdrawals
  router.get('/creator/dashboard', requireRole('creator', 'publisher', 'admin'), (req: AuthenticatedRequest, res) => {
    const creatorId = req.authUser!.id;
    const settings = getSettings(db);

    const agg = db
      .prepare(
        `SELECT
           COUNT(*) AS total_reads,
           COALESCE(SUM(u.credits_charged), 0) AS total_credits,
           COALESCE(SUM(e.gross_naira), 0) AS gross_naira,
           COALESCE(SUM(e.creator_share_naira), 0) AS creator_share_naira,
           COALESCE(SUM(e.platform_share_naira), 0) AS platform_share_naira,
           COALESCE(SUM(CASE WHEN e.status = 'pending' THEN e.creator_share_naira ELSE 0 END), 0) AS pending_naira,
           COALESCE(SUM(CASE WHEN e.status = 'available' THEN e.creator_share_naira ELSE 0 END), 0) AS available_naira
         FROM creator_earnings e
         JOIN article_unlocks u ON u.reading_tx_id = e.reading_tx_id
         WHERE e.creator_id = ? AND e.status != 'reversed'`
      )
      .get(creatorId) as {
      total_reads: number;
      total_credits: number;
      gross_naira: number;
      creator_share_naira: number;
      platform_share_naira: number;
      pending_naira: number;
      available_naira: number;
    };

    const withdrawalSumRow = db
      .prepare(
        "SELECT COALESCE(SUM(amount_naira), 0) AS withdrawn FROM creator_withdrawals WHERE creator_id = ? AND status IN ('scheduled_thursday', 'pending', 'paid')"
      )
      .get(creatorId) as { withdrawn: number };

    const paidSumRow = db
      .prepare("SELECT COALESCE(SUM(amount_naira), 0) AS paid FROM creator_withdrawals WHERE creator_id = ? AND status = 'paid'")
      .get(creatorId) as { paid: number };

    const withdrawableBalanceNaira = Math.max(
      0,
      Math.round((agg.available_naira - withdrawalSumRow.withdrawn) * 100) / 100
    );

    const articleRows = db
      .prepare(
        `SELECT a.id, a.title, a.category, a.published_at,
                COUNT(e.id) AS reads_count,
                COALESCE(SUM(u.credits_charged), 0) AS credits_consumed,
                COALESCE(SUM(e.gross_naira), 0) AS gross_naira,
                COALESCE(SUM(e.creator_share_naira), 0) AS creator_share_naira
         FROM articles a
         LEFT JOIN creator_earnings e ON e.article_id = a.id AND e.status != 'reversed'
         LEFT JOIN article_unlocks u ON u.reading_tx_id = e.reading_tx_id
         WHERE a.author_id = ?
         GROUP BY a.id
         ORDER BY a.published_at DESC`
      )
      .all(creatorId) as Array<{
      id: string;
      title: string;
      category: ArticleCategory;
      published_at: string;
      reads_count: number;
      credits_consumed: number;
      gross_naira: number;
      creator_share_naira: number;
    }>;

    const earningsRows = db
      .prepare(
        `SELECT e.id, e.earning_ref, e.reading_tx_id, a.title AS article_title,
                e.gross_naira, e.creator_share_naira, e.platform_share_naira, e.status, e.created_at
         FROM creator_earnings e
         JOIN articles a ON a.id = e.article_id
         WHERE e.creator_id = ?
         ORDER BY e.created_at DESC
         LIMIT 50`
      )
      .all(creatorId) as Array<{
      id: string;
      earning_ref: string;
      reading_tx_id: string;
      article_title: string;
      gross_naira: number;
      creator_share_naira: number;
      platform_share_naira: number;
      status: 'pending' | 'available' | 'reversed';
      created_at: string;
    }>;

    const withdrawalRows = db
      .prepare(
        `SELECT id, withdrawal_ref, amount_naira, bank_name, account_number, account_name,
                status, requested_at, processed_at
         FROM creator_withdrawals
         WHERE creator_id = ?
         ORDER BY requested_at DESC`
      )
      .all(creatorId) as Array<{
      id: string;
      withdrawal_ref: string;
      amount_naira: number;
      bank_name: string;
      account_number: string;
      account_name: string;
      status: 'scheduled_thursday' | 'pending' | 'paid' | 'rejected';
      requested_at: string;
      processed_at: string | null;
    }>;

    const now = new Date();
    const isThursday = now.getDay() === 4;
    const nextThursdayLabel = formatShortDate(getNextThursdayDate(now));

    res.json({
      metrics: {
        totalReads: agg.total_reads,
        totalCreditsConsumed: agg.total_credits,
        grossMonetaryNaira: agg.gross_naira,
        creatorShareNaira: agg.creator_share_naira,
        platformShareNaira: agg.platform_share_naira,
        pendingEarningsNaira: agg.pending_naira,
        withdrawableBalanceNaira,
        totalWithdrawnNaira: paidSumRow.paid,
        minWithdrawalNaira: settings.minWithdrawalNaira,
        withdrawalDay: settings.withdrawalDay,
        isWithdrawalDay: isThursday,
        nextThursdayLabel,
      },
      articles: articleRows.map((a) => ({
        id: a.id,
        title: a.title,
        category: a.category,
        creditCost: settings.categoryCredits[a.category] ?? 15,
        readsCount: a.reads_count,
        creditsConsumed: a.credits_consumed,
        grossNaira: a.gross_naira,
        creatorShareNaira: a.creator_share_naira,
        publishedAt: a.published_at,
      })),
      earningsHistory: earningsRows.map((e) => ({
        id: e.id,
        earningRef: e.earning_ref,
        readingTxId: e.reading_tx_id,
        articleTitle: e.article_title,
        grossNaira: e.gross_naira,
        creatorShareNaira: e.creator_share_naira,
        platformShareNaira: e.platform_share_naira,
        status: e.status,
        createdAt: e.created_at,
      })),
      withdrawals: withdrawalRows.map((w) => ({
        id: w.id,
        withdrawalRef: w.withdrawal_ref,
        amountNaira: w.amount_naira,
        bankName: w.bank_name,
        accountNumber: w.account_number,
        accountName: w.account_name,
        status: w.status,
        requestedAt: w.requested_at,
        processedAt: w.processed_at,
      })),
    });
  });

  router.post('/creator/articles', requireRole('creator', 'publisher', 'admin'), (req: AuthenticatedRequest, res) => {
    const { title, subtitle, category, readTimeMinutes, previewContent, fullContent } = req.body ?? {};
    if (typeof title !== 'string' || title.trim().length < 5) {
      res.status(400).json({ error: 'Article headline must be at least 5 characters.' });
      return;
    }
    if (typeof subtitle !== 'string' || subtitle.trim().length < 5) {
      res.status(400).json({ error: 'Subtitle / deck is required.' });
      return;
    }
    if (!ARTICLE_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Invalid article category.' });
      return;
    }
    if (typeof previewContent !== 'string' || previewContent.trim().length < 20) {
      res.status(400).json({ error: 'Free preview excerpt must be at least 20 characters.' });
      return;
    }
    if (typeof fullContent !== 'string' || fullContent.trim().length < 40) {
      res.status(400).json({ error: 'Full story body must be at least 40 characters.' });
      return;
    }

    const articleId = makeId('art');
    const slugBase = title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 60);
    const slug = `${slugBase}-${crypto.randomBytes(2).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const readTime = Math.max(2, Math.min(45, Number(readTimeMinutes) || 6));

    db.prepare(`
      INSERT INTO articles (
        id, slug, title, subtitle, category, author_id, author_name,
        read_time_minutes, preview_content, full_content, published_at,
        status, is_featured, featured_rank
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', 0, 50)
    `).run(
      articleId,
      slug,
      title.trim(),
      subtitle.trim(),
      category,
      req.authUser!.id,
      req.authUser!.name,
      readTime,
      previewContent.trim(),
      fullContent.trim(),
      nowIso
    );

    res.status(201).json({ articleId, slug });
  });

  router.post('/creator/withdrawals', requireRole('creator', 'publisher', 'admin'), (req: AuthenticatedRequest, res) => {
    const creatorId = req.authUser!.id;
    const { amountNaira, bankName, accountNumber, accountName } = req.body ?? {};
    const parsedAmount = Number(amountNaira);

    if (typeof bankName !== 'string' || bankName.trim().length < 2) {
      res.status(400).json({ error: 'Bank name is required.' });
      return;
    }
    if (typeof accountNumber !== 'string' || !/^\d{10}$/.test(accountNumber.trim())) {
      res.status(400).json({ error: 'Account number must be a valid 10-digit NUBAN.' });
      return;
    }
    if (typeof accountName !== 'string' || accountName.trim().length < 3) {
      res.status(400).json({ error: 'Account holder name is required.' });
      return;
    }

    const result = runInTransaction(db, () => {
      const settings = getSettings(db);
      const availRow = db
        .prepare("SELECT COALESCE(SUM(creator_share_naira), 0) AS avail FROM creator_earnings WHERE creator_id = ? AND status = 'available'")
        .get(creatorId) as { avail: number };
      const reservedRow = db
        .prepare(
          "SELECT COALESCE(SUM(amount_naira), 0) AS reserved FROM creator_withdrawals WHERE creator_id = ? AND status IN ('scheduled_thursday', 'pending', 'paid')"
        )
        .get(creatorId) as { reserved: number };

      const withdrawable = Math.max(0, Math.round((availRow.avail - reservedRow.reserved) * 100) / 100);
      const check = validateWithdrawalRequest(
        withdrawable,
        parsedAmount,
        settings.minWithdrawalNaira,
        new Date()
      );

      if (!check.allowed) {
        return { status: 400 as const, body: { error: check.reason, validation: check } };
      }

      const nowIso = new Date().toISOString();
      const withdrawalRef = makeRef('WDR');
      const withdrawalStatus = check.payoutMode === 'immediate_thursday' ? 'pending' : 'scheduled_thursday';

      db.prepare(`
        INSERT INTO creator_withdrawals (
          id, withdrawal_ref, creator_id, amount_naira, bank_name,
          account_number, account_name, status, requested_at, processed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
      `).run(
        makeId('wdr'),
        withdrawalRef,
        creatorId,
        parsedAmount,
        bankName.trim(),
        accountNumber.trim(),
        accountName.trim(),
        withdrawalStatus,
        nowIso
      );

      return {
        status: 201 as const,
        body: {
          withdrawalRef,
          status: withdrawalStatus,
          message: check.reason,
        },
      };
    });

    res.status(result.status).json(result.body);
  });

  // Admin Governance Routes
  router.get('/admin/overview', requireRole('admin'), (_req, res) => {
    const settings = getSettings(db);

    const creditAgg = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN credit_type = 'purchased' AND status = 'completed' THEN credits_added ELSE 0 END), 0) AS purchased_total,
           COALESCE(SUM(CASE WHEN credit_type = 'promotional' AND status = 'completed' THEN credits_added ELSE 0 END), 0) AS promo_total
         FROM credit_transactions`
      )
      .get() as { purchased_total: number; promo_total: number };

    const unlockAgg = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'unlocked' THEN credits_charged ELSE 0 END), 0) AS consumed_credits
         FROM article_unlocks`
      )
      .get() as { consumed_credits: number };

    const walletAgg = db
      .prepare(
        'SELECT COALESCE(SUM(purchased_credits + promo_credits), 0) AS unused_credits, COALESCE(SUM(purchased_credits), 0) AS unused_purchased FROM reader_wallets'
      )
      .get() as { unused_credits: number; unused_purchased: number };

    const revAgg = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status != 'reversed' THEN gross_naira ELSE 0 END), 0) AS gross_rev,
           COALESCE(SUM(CASE WHEN status != 'reversed' THEN platform_share_naira ELSE 0 END), 0) AS platform_comm,
           COALESCE(SUM(CASE WHEN status != 'reversed' THEN creator_share_naira ELSE 0 END), 0) AS creator_earn
         FROM creator_earnings`
      )
      .get() as { gross_rev: number; platform_comm: number; creator_earn: number };

    const payCountAgg = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_count,
           COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_count
         FROM payment_transactions`
      )
      .get() as { failed_count: number; pending_count: number };

    const packages = db
      .prepare('SELECT * FROM credit_packages ORDER BY sort_order ASC, price_naira ASC')
      .all() as Array<{
      id: string;
      name: string;
      slug: string;
      price_naira: number;
      credits: number;
      bonus_credits: number;
      description: string;
      is_active: number;
      sort_order: number;
    }>;

    const wallets = db
      .prepare(
        `SELECT u.id AS user_id, u.name, u.email, u.role, u.status, u.referral_code,
                w.purchased_credits, w.promo_credits, w.updated_at
         FROM users u
         JOIN reader_wallets w ON w.user_id = u.id
         ORDER BY (w.purchased_credits + w.promo_credits) DESC, u.created_at DESC`
      )
      .all() as Array<{
      user_id: string;
      name: string;
      email: string;
      role: UserRole;
      status: UserStatus;
      referral_code: string;
      purchased_credits: number;
      promo_credits: number;
      updated_at: string;
    }>;

    const refAgg = db
      .prepare(
        `SELECT
           COUNT(*) AS total_referrals,
           COALESCE(SUM(CASE WHEN status = 'rewarded' THEN 1 ELSE 0 END), 0) AS rewarded_referrals
         FROM referrals`
      )
      .get() as { total_referrals: number; rewarded_referrals: number };

    const payments = db
      .prepare(
        `SELECT p.id, p.transaction_ref, p.user_id, u.name AS user_name, p.package_id,
                pkg.name AS package_name, p.amount_naira, p.credits_to_grant, p.payment_method,
                p.status, p.gateway_reference, p.created_at, p.verified_at
         FROM payment_transactions p
         JOIN users u ON u.id = p.user_id
         JOIN credit_packages pkg ON pkg.id = p.package_id
         ORDER BY p.created_at DESC
         LIMIT 60`
      )
      .all() as Array<{
      id: string;
      transaction_ref: string;
      user_id: string;
      user_name: string;
      package_id: string;
      package_name: string;
      amount_naira: number;
      credits_to_grant: number;
      payment_method: string;
      status: 'pending' | 'verified' | 'failed' | 'refunded';
      gateway_reference: string | null;
      created_at: string;
      verified_at: string | null;
    }>;

    const unlocks = db
      .prepare(
        `SELECT unl.id, unl.reading_tx_id, unl.user_id, u.name AS reader_name, u.email AS reader_email,
                unl.article_id, a.title AS article_title, a.category, a.author_name,
                unl.credits_charged, unl.purchased_credits_used, unl.promo_credits_used,
                unl.monetary_value_naira, unl.status, unl.unlocked_at
         FROM article_unlocks unl
         JOIN users u ON u.id = unl.user_id
         JOIN articles a ON a.id = unl.article_id
         ORDER BY unl.unlocked_at DESC
         LIMIT 60`
      )
      .all() as Array<{
      id: string;
      reading_tx_id: string;
      user_id: string;
      reader_name: string;
      reader_email: string;
      article_id: string;
      article_title: string;
      category: ArticleCategory;
      author_name: string;
      credits_charged: number;
      purchased_credits_used: number;
      promo_credits_used: number;
      monetary_value_naira: number;
      status: 'unlocked' | 'refunded';
      unlocked_at: string;
    }>;

    const ledger = db
      .prepare(
        `SELECT l.id, l.entry_ref, l.user_id, u.name AS user_name, l.delta_purchased, l.delta_promo,
                l.balance_purchased_after, l.balance_promo_after, l.entry_type, l.reference_id,
                l.description, l.created_at
         FROM credit_ledger l
         JOIN users u ON u.id = l.user_id
         ORDER BY l.created_at DESC
         LIMIT 80`
      )
      .all() as Array<{
      id: string;
      entry_ref: string;
      user_id: string;
      user_name: string;
      delta_purchased: number;
      delta_promo: number;
      balance_purchased_after: number;
      balance_promo_after: number;
      entry_type: 'purchase' | 'promo_grant' | 'article_unlock' | 'refund_restore' | 'admin_adjustment';
      reference_id: string;
      description: string;
      created_at: string;
    }>;

    const fraudAlerts = db
      .prepare(
        `SELECT f.id, f.user_id, u.name AS user_name, f.alert_type, f.severity, f.details,
                f.reference_id, f.status, f.created_at
         FROM fraud_alerts f
         JOIN users u ON u.id = f.user_id
         ORDER BY f.created_at DESC
         LIMIT 40`
      )
      .all() as Array<{
      id: string;
      user_id: string;
      user_name: string;
      alert_type: string;
      severity: 'low' | 'medium' | 'high';
      details: string;
      reference_id: string;
      status: 'open' | 'resolved';
      created_at: string;
    }>;

    res.json({
      settings,
      kpis: {
        totalCreditsPurchased: creditAgg.purchased_total,
        totalPromoCreditsGranted: creditAgg.promo_total,
        totalCreditsConsumed: unlockAgg.consumed_credits,
        totalUnusedCredits: walletAgg.unused_credits,
        totalUnusedCreditValueNaira:
          Math.round(walletAgg.unused_purchased * settings.creditValueNaira * 100) / 100,
        totalUnlockedRevenueNaira: revAgg.gross_rev,
        platformCommissionNaira: revAgg.platform_comm,
        creatorEarningsNaira: revAgg.creator_earn,
        failedPaymentsCount: payCountAgg.failed_count,
        pendingPaymentsCount: payCountAgg.pending_count,
        totalReferrals: refAgg.total_referrals,
        rewardedReferrals: refAgg.rewarded_referrals,
      },
      packages: packages.map((r) => ({
        id: r.id,
        name: r.name,
        slug: r.slug,
        priceNaira: r.price_naira,
        credits: r.credits,
        bonusCredits: r.bonus_credits,
        description: r.description,
        isActive: r.is_active === 1,
        sortOrder: r.sort_order,
      })),
      wallets: wallets.map((w) => ({
        userId: w.user_id,
        name: w.name,
        email: w.email,
        role: w.role,
        status: w.status,
        referralCode: w.referral_code,
        purchasedCredits: w.purchased_credits,
        promoCredits: w.promo_credits,
        totalCredits: w.purchased_credits + w.promo_credits,
        unusedValueNaira:
          Math.round(w.purchased_credits * settings.creditValueNaira * 100) / 100,
        updatedAt: w.updated_at,
      })),
      payments: payments.map((p) => ({
        id: p.id,
        transactionRef: p.transaction_ref,
        userId: p.user_id,
        userName: p.user_name,
        packageId: p.package_id,
        packageName: p.package_name,
        amountNaira: p.amount_naira,
        creditsToGrant: p.credits_to_grant,
        paymentMethod: p.payment_method,
        status: p.status,
        gatewayReference: p.gateway_reference,
        createdAt: p.created_at,
        verifiedAt: p.verified_at,
      })),
      unlocks: unlocks.map((u) => ({
        id: u.id,
        readingTxId: u.reading_tx_id,
        userId: u.user_id,
        readerName: u.reader_name,
        readerEmail: u.reader_email,
        articleId: u.article_id,
        articleTitle: u.article_title,
        category: u.category,
        authorName: u.author_name,
        creditsCharged: u.credits_charged,
        purchasedCreditsUsed: u.purchased_credits_used,
        promoCreditsUsed: u.promo_credits_used,
        monetaryValueNaira: u.monetary_value_naira,
        status: u.status,
        unlockedAt: u.unlocked_at,
      })),
      ledger: ledger.map((l) => ({
        id: l.id,
        entryRef: l.entry_ref,
        userId: l.user_id,
        userName: l.user_name,
        deltaPurchased: l.delta_purchased,
        deltaPromo: l.delta_promo,
        balancePurchasedAfter: l.balance_purchased_after,
        balancePromoAfter: l.balance_promo_after,
        entryType: l.entry_type,
        referenceId: l.reference_id,
        description: l.description,
        createdAt: l.created_at,
      })),
      fraudAlerts: fraudAlerts.map((f) => ({
        id: f.id,
        userId: f.user_id,
        userName: f.user_name,
        alertType: f.alert_type,
        severity: f.severity,
        details: f.details,
        referenceId: f.reference_id,
        status: f.status,
        createdAt: f.created_at,
      })),
    });
  });

  // Admin: Update Credit Value, Category Pricing & Referral Rewards
  router.put('/admin/settings', requireRole('admin'), (req, res) => {
    const { creditValueNaira, categoryCredits, referrerBonusCredits, referredWelcomeCredits } =
      req.body ?? {};
    const nowIso = new Date().toISOString();

    if (creditValueNaira !== undefined) {
      const numVal = Number(creditValueNaira);
      if (!Number.isFinite(numVal) || numVal < 1 || numVal > 1000) {
        res.status(400).json({ error: 'Credit point value must be between ₦1 and ₦1,000.' });
        return;
      }
      db.prepare('INSERT OR REPLACE INTO admin_settings (key, value, updated_at) VALUES (?, ?, ?)').run(
        'credit_value_naira',
        String(numVal),
        nowIso
      );
    }

    if (referrerBonusCredits !== undefined) {
      const val = Number(referrerBonusCredits);
      if (!Number.isInteger(val) || val < 0 || val > 500) {
        res.status(400).json({ error: 'Referrer bonus credits must be an integer between 0 and 500.' });
        return;
      }
      db.prepare('INSERT OR REPLACE INTO admin_settings (key, value, updated_at) VALUES (?, ?, ?)').run(
        'referral_referrer_bonus_credits',
        String(val),
        nowIso
      );
    }

    if (referredWelcomeCredits !== undefined) {
      const val = Number(referredWelcomeCredits);
      if (!Number.isInteger(val) || val < 0 || val > 500) {
        res.status(400).json({ error: 'Invited welcome credits must be an integer between 0 and 500.' });
        return;
      }
      db.prepare('INSERT OR REPLACE INTO admin_settings (key, value, updated_at) VALUES (?, ?, ?)').run(
        'referral_referred_bonus_credits',
        String(val),
        nowIso
      );
    }

    if (categoryCredits && typeof categoryCredits === 'object') {
      const current = getSettings(db).categoryCredits;
      const updated = { ...current };
      for (const cat of ARTICLE_CATEGORIES) {
        if (categoryCredits[cat] !== undefined) {
          const val = Number(categoryCredits[cat]);
          if (!Number.isInteger(val) || val < 1 || val > 500) {
            res.status(400).json({ error: `Credit cost for "${cat}" must be an integer between 1 and 500.` });
            return;
          }
          updated[cat] = val;
        }
      }
      db.prepare('INSERT OR REPLACE INTO admin_settings (key, value, updated_at) VALUES (?, ?, ?)').run(
        'category_credits',
        JSON.stringify(updated),
        nowIso
      );
    }

    res.json({ settings: getSettings(db) });
  });

  // Admin: Create / Edit / Toggle Credit Packages
  router.post('/admin/packages', requireRole('admin'), (req, res) => {
    const { name, priceNaira, credits, bonusCredits, description } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Package name is required.' });
      return;
    }
    const price = Number(priceNaira);
    const cred = Number(credits);
    const bonus = Number(bonusCredits ?? 0);
    if (!Number.isFinite(price) || price <= 0 || !Number.isInteger(cred) || cred <= 0 || !Number.isInteger(bonus) || bonus < 0) {
      res.status(400).json({ error: 'Valid price, credit count, and non-negative bonus credits are required.' });
      return;
    }

    const id = makeId('pkg');
    const slug = `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomBytes(2).toString('hex')}`;
    const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS m FROM credit_packages').get() as { m: number };

    db.prepare(
      'INSERT INTO credit_packages (id, name, slug, price_naira, credits, bonus_credits, description, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)'
    ).run(id, name.trim(), slug, price, cred, bonus, String(description ?? '').trim(), maxOrder.m + 1);

    res.status(201).json({ id, slug });
  });

  router.put('/admin/packages/:id', requireRole('admin'), (req, res) => {
    const pkgId = String(req.params.id);
    const existing = db.prepare('SELECT * FROM credit_packages WHERE id = ?').get(pkgId) as
      | {
          id: string;
          name: string;
          price_naira: number;
          credits: number;
          bonus_credits: number;
          description: string;
          is_active: number;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Credit package not found.' });
      return;
    }

    const { name, priceNaira, credits, bonusCredits, description, isActive } = req.body ?? {};
    const nextName = typeof name === 'string' && name.trim() ? name.trim() : existing.name;
    const nextPrice = priceNaira !== undefined ? Number(priceNaira) : existing.price_naira;
    const nextCredits = credits !== undefined ? Number(credits) : existing.credits;
    const nextBonus = bonusCredits !== undefined ? Number(bonusCredits) : existing.bonus_credits;
    const nextDesc = description !== undefined ? String(description).trim() : existing.description;
    const nextActive = isActive !== undefined ? (isActive ? 1 : 0) : existing.is_active;

    if (!Number.isFinite(nextPrice) || nextPrice <= 0 || !Number.isInteger(nextCredits) || nextCredits <= 0 || !Number.isInteger(nextBonus) || nextBonus < 0) {
      res.status(400).json({ error: 'Invalid package numbers.' });
      return;
    }

    db.prepare(
      'UPDATE credit_packages SET name = ?, price_naira = ?, credits = ?, bonus_credits = ?, description = ?, is_active = ? WHERE id = ?'
    ).run(nextName, nextPrice, nextCredits, nextBonus, nextDesc, nextActive, pkgId);

    res.json({ ok: true });
  });

  // Admin: Grant Promotional Bonus Credits (tracked separately from purchased credits)
  router.post('/admin/bonus-credits', requireRole('admin'), (req, res) => {
    const { userId, credits, reason } = req.body ?? {};
    const credNum = Number(credits);
    if (typeof userId !== 'string' || !Number.isInteger(credNum) || credNum <= 0 || credNum > 5000) {
      res.status(400).json({ error: 'Target reader and positive integer credits (1-5,000) are required.' });
      return;
    }

    const result = runInTransaction(db, () => {
      const user = db.prepare('SELECT id, name FROM users WHERE id = ?').get(userId) as
        | { id: string; name: string }
        | undefined;
      if (!user) return { status: 404 as const, body: { error: 'User not found.' } };

      const wallet = db
        .prepare('SELECT purchased_credits, promo_credits FROM reader_wallets WHERE user_id = ?')
        .get(userId) as { purchased_credits: number; promo_credits: number };

      const nowIso = new Date().toISOString();
      const nextPromo = wallet.promo_credits + credNum;
      const ref = makeRef('MMS-PROMO');

      db.prepare('UPDATE reader_wallets SET promo_credits = ?, updated_at = ? WHERE user_id = ?').run(
        nextPromo,
        nowIso,
        userId
      );

      db.prepare(`
        INSERT INTO credit_transactions (
          id, transaction_ref, user_id, package_id, payment_tx_id,
          credits_added, amount_naira, credit_type, status, created_at
        ) VALUES (?, ?, ?, NULL, NULL, ?, 0, 'promotional', 'completed', ?)
      `).run(makeId('ctx'), ref, userId, credNum, nowIso);

      db.prepare(`
        INSERT INTO credit_ledger (
          id, entry_ref, user_id, delta_purchased, delta_promo,
          balance_purchased_after, balance_promo_after, entry_type,
          reference_id, description, created_at
        ) VALUES (?, ?, ?, 0, ?, ?, ?, 'promo_grant', ?, ?, ?)
      `).run(
        makeId('ldg'),
        makeRef('LDG'),
        userId,
        credNum,
        wallet.purchased_credits,
        nextPromo,
        ref,
        typeof reason === 'string' && reason.trim()
          ? `Promotional grant: ${reason.trim()}`
          : 'Promotional bonus credit allocation',
        nowIso
      );

      return {
        status: 200 as const,
        body: { ok: true, reference: ref, promoCredits: nextPromo },
      };
    });

    res.status(result.status).json(result.body);
  });

  // Admin: Refund & Credit Restoration for an eligible reading unlock
  router.post('/admin/refunds', requireRole('admin'), (req, res) => {
    const { readingTxId, reason } = req.body ?? {};
    if (typeof readingTxId !== 'string' || !readingTxId.trim()) {
      res.status(400).json({ error: 'readingTxId is required.' });
      return;
    }

    const result = runInTransaction(db, () => {
      const unlock = db
        .prepare("SELECT * FROM article_unlocks WHERE reading_tx_id = ? AND status = 'unlocked'")
        .get(readingTxId.trim()) as
        | {
            id: string;
            reading_tx_id: string;
            user_id: string;
            credits_charged: number;
            purchased_credits_used: number;
            promo_credits_used: number;
          }
        | undefined;

      if (!unlock) {
        return { status: 404 as const, body: { error: 'Eligible active reading transaction not found.' } };
      }

      const wallet = db
        .prepare('SELECT purchased_credits, promo_credits FROM reader_wallets WHERE user_id = ?')
        .get(unlock.user_id) as { purchased_credits: number; promo_credits: number };

      const nowIso = new Date().toISOString();
      const nextPurchased = wallet.purchased_credits + unlock.purchased_credits_used;
      const nextPromo = wallet.promo_credits + unlock.promo_credits_used;

      db.prepare("UPDATE article_unlocks SET status = 'refunded' WHERE id = ?").run(unlock.id);
      db.prepare("UPDATE creator_earnings SET status = 'reversed' WHERE reading_tx_id = ?").run(
        unlock.reading_tx_id
      );
      db.prepare(
        'UPDATE reader_wallets SET purchased_credits = ?, promo_credits = ?, updated_at = ? WHERE user_id = ?'
      ).run(nextPurchased, nextPromo, nowIso, unlock.user_id);

      db.prepare(`
        INSERT INTO credit_ledger (
          id, entry_ref, user_id, delta_purchased, delta_promo,
          balance_purchased_after, balance_promo_after, entry_type,
          reference_id, description, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'refund_restore', ?, ?, ?)
      `).run(
        makeId('ldg'),
        makeRef('LDG'),
        unlock.user_id,
        unlock.purchased_credits_used,
        unlock.promo_credits_used,
        nextPurchased,
        nextPromo,
        unlock.reading_tx_id,
        typeof reason === 'string' && reason.trim()
          ? `Admin refund (${unlock.reading_tx_id}): ${reason.trim()}`
          : `Admin refund & restoration (${unlock.reading_tx_id})`,
        nowIso
      );

      return {
        status: 200 as const,
        body: { ok: true, restoredCredits: unlock.credits_charged },
      };
    });

    res.status(result.status).json(result.body);
  });

  // Admin: Suspend or Restore User Account
  router.patch('/admin/users/:id/status', requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const targetId = String(req.params.id);
    const { status } = req.body ?? {};
    if (status !== 'active' && status !== 'suspended') {
      res.status(400).json({ error: 'Status must be active or suspended.' });
      return;
    }
    if (targetId === req.authUser!.id && status === 'suspended') {
      res.status(400).json({ error: 'You cannot suspend your own active admin session.' });
      return;
    }
    const result = db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, targetId);
    if (result.changes === 0) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ ok: true, status });
  });

  // Admin: Resolve Fraud Alert
  router.patch('/admin/fraud-alerts/:id', requireRole('admin'), (req, res) => {
    const alertId = String(req.params.id);
    const { status } = req.body ?? {};
    if (status !== 'open' && status !== 'resolved') {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }
    db.prepare('UPDATE fraud_alerts SET status = ? WHERE id = ?').run(status, alertId);
    res.json({ ok: true });
  });

  return router;
}
