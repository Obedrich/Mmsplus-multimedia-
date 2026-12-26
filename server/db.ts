import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_CATEGORY_CREDITS,
  DEFAULT_CREDIT_VALUE_NAIRA,
  DEFAULT_REFERRED_WELCOME_CREDITS,
  DEFAULT_REFERRER_BONUS_CREDITS,
  MIN_WITHDRAWAL_NAIRA,
  calculateRevenueSplit,
} from '../src/lib/walletEngine.ts';
import type { ArticleCategory } from '../src/types/mms.ts';
import { hashPassword } from './auth.ts';

export function generateReferralCode(name: string, uniqueSeed: string): string {
  const alpha = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 5) || 'READER';
  const suffix = crypto.createHash('sha256').update(uniqueSeed).digest('hex').slice(0, 3).toUpperCase();
  return `MMS-${alpha}${suffix}`;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'mmsplus.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  createSchema(db);
  ensurePublisherRoleMigration(db);
  ensureReferralMigration(db);
  seedDatabaseIfEmpty(db);
  ensureReferralSeedData(db);

  dbInstance = db;
  return db;
}

export function runInTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // Ignore rollback errors if already rolled back
    }
    throw err;
  }
}

function createSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('reader', 'publisher', 'creator', 'admin')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      bio TEXT NOT NULL DEFAULT '',
      referral_code TEXT,
      referred_by_user_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reader_wallets (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      purchased_credits INTEGER NOT NULL DEFAULT 0 CHECK (purchased_credits >= 0),
      promo_credits INTEGER NOT NULL DEFAULT 0 CHECK (promo_credits >= 0),
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS credit_packages (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      price_naira REAL NOT NULL CHECK (price_naira > 0),
      credits INTEGER NOT NULL CHECK (credits > 0),
      bonus_credits INTEGER NOT NULL DEFAULT 0 CHECK (bonus_credits >= 0),
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS payment_transactions (
      id TEXT PRIMARY KEY,
      transaction_ref TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id),
      package_id TEXT NOT NULL REFERENCES credit_packages(id),
      amount_naira REAL NOT NULL,
      credits_to_grant INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending', 'verified', 'failed', 'refunded')),
      gateway_reference TEXT,
      created_at TEXT NOT NULL,
      verified_at TEXT
    );

    CREATE TABLE IF NOT EXISTS credit_transactions (
      id TEXT PRIMARY KEY,
      transaction_ref TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id),
      package_id TEXT REFERENCES credit_packages(id),
      payment_tx_id TEXT REFERENCES payment_transactions(id),
      credits_added INTEGER NOT NULL,
      amount_naira REAL NOT NULL,
      credit_type TEXT NOT NULL CHECK (credit_type IN ('purchased', 'promotional', 'refund')),
      status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'refunded')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS credit_ledger (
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
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS articles (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      category TEXT NOT NULL,
      author_id TEXT NOT NULL REFERENCES users(id),
      author_name TEXT NOT NULL,
      read_time_minutes INTEGER NOT NULL DEFAULT 6,
      preview_content TEXT NOT NULL,
      full_content TEXT NOT NULL,
      published_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'archived')),
      is_featured INTEGER NOT NULL DEFAULT 0,
      featured_rank INTEGER NOT NULL DEFAULT 99
    );

    CREATE TABLE IF NOT EXISTS article_unlocks (
      id TEXT PRIMARY KEY,
      reading_tx_id TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id),
      article_id TEXT NOT NULL REFERENCES articles(id),
      credits_charged INTEGER NOT NULL,
      purchased_credits_used INTEGER NOT NULL,
      promo_credits_used INTEGER NOT NULL,
      monetary_value_naira REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'unlocked' CHECK (status IN ('unlocked', 'refunded')),
      unlocked_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_active_unlock_unique
      ON article_unlocks(user_id, article_id)
      WHERE status = 'unlocked';

    CREATE TABLE IF NOT EXISTS creator_earnings (
      id TEXT PRIMARY KEY,
      earning_ref TEXT NOT NULL UNIQUE,
      reading_tx_id TEXT NOT NULL UNIQUE,
      creator_id TEXT NOT NULL REFERENCES users(id),
      article_id TEXT NOT NULL REFERENCES articles(id),
      gross_naira REAL NOT NULL,
      creator_share_naira REAL NOT NULL,
      platform_share_naira REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('pending', 'available', 'reversed')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS creator_withdrawals (
      id TEXT PRIMARY KEY,
      withdrawal_ref TEXT NOT NULL UNIQUE,
      creator_id TEXT NOT NULL REFERENCES users(id),
      amount_naira REAL NOT NULL,
      bank_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      account_name TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('scheduled_thursday', 'pending', 'paid', 'rejected')),
      requested_at TEXT NOT NULL,
      processed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS admin_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fraud_alerts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      alert_type TEXT NOT NULL,
      severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high')),
      details TEXT NOT NULL,
      reference_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS referrals (
      id TEXT PRIMARY KEY,
      referral_ref TEXT NOT NULL UNIQUE,
      referrer_user_id TEXT NOT NULL REFERENCES users(id),
      referred_user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
      referral_code TEXT NOT NULL,
      referrer_bonus_credits INTEGER NOT NULL DEFAULT 0,
      referred_bonus_credits INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK (status IN ('pending_purchase', 'rewarded')),
      created_at TEXT NOT NULL,
      rewarded_at TEXT
    );
  `);
}

const FIXED_DEMO_REF_CODES: Record<string, string> = {
  'usr-reader-active': 'MMS-AMAKA45',
  'usr-reader-zero': 'MMS-TUNDE00',
  'usr-publisher-lagos': 'MMS-LAGOS80',
  'usr-creator-chidi': 'MMS-CHIDI80',
  'usr-creator-zainab': 'MMS-ZAINA88',
  'usr-admin-ngozi': 'MMS-NGOZI01',
};

function ensurePublisherRoleMigration(db: DatabaseSync) {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get() as { sql?: string } | undefined;

  if (row?.sql && !row.sql.includes("'publisher'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      runInTransaction(db, () => {
        db.exec(`
          CREATE TABLE users_new (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK (role IN ('reader', 'publisher', 'creator', 'admin')),
            status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
            bio TEXT NOT NULL DEFAULT '',
            referral_code TEXT,
            referred_by_user_id TEXT,
            created_at TEXT NOT NULL
          );
          INSERT INTO users_new (
            id, name, email, password_hash, role, status, bio,
            referral_code, referred_by_user_id, created_at
          )
          SELECT
            id, name, email, password_hash, role, status, bio,
            referral_code, referred_by_user_id, created_at
          FROM users;
          DROP TABLE users;
          ALTER TABLE users_new RENAME TO users;
          CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code);
        `);
      });
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
}

function ensureReferralMigration(db: DatabaseSync) {
  const cols = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
  const colNames = new Set(cols.map((c) => c.name));

  if (!colNames.has('referral_code')) {
    db.exec('ALTER TABLE users ADD COLUMN referral_code TEXT;');
  }
  if (!colNames.has('referred_by_user_id')) {
    db.exec('ALTER TABLE users ADD COLUMN referred_by_user_id TEXT;');
  }

  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_referral_code ON users(referral_code);');

  // Backfill referral_code for any existing users
  const missingUsers = db
    .prepare("SELECT id, name FROM users WHERE referral_code IS NULL OR referral_code = ''")
    .all() as Array<{ id: string; name: string }>;

  if (missingUsers.length > 0) {
    const updateCode = db.prepare('UPDATE users SET referral_code = ? WHERE id = ?');
    for (const u of missingUsers) {
      const code = FIXED_DEMO_REF_CODES[u.id] ?? generateReferralCode(u.name, u.id);
      updateCode.run(code, u.id);
    }
  }

  const nowIso = new Date().toISOString();
  const insertSettingIfMissing = db.prepare(
    'INSERT OR IGNORE INTO admin_settings (key, value, updated_at) VALUES (?, ?, ?)'
  );
  insertSettingIfMissing.run('referral_referrer_bonus_credits', String(DEFAULT_REFERRER_BONUS_CREDITS), nowIso);
  insertSettingIfMissing.run('referral_referred_bonus_credits', String(DEFAULT_REFERRED_WELCOME_CREDITS), nowIso);
}

function ensureReferralSeedData(db: DatabaseSync) {
  // Backfill referral codes again in case seedDatabaseIfEmpty just ran
  const missingUsers = db
    .prepare("SELECT id, name FROM users WHERE referral_code IS NULL OR referral_code = ''")
    .all() as Array<{ id: string; name: string }>;
  if (missingUsers.length > 0) {
    const updateCode = db.prepare('UPDATE users SET referral_code = ? WHERE id = ?');
    for (const u of missingUsers) {
      const code = FIXED_DEMO_REF_CODES[u.id] ?? generateReferralCode(u.name, u.id);
      updateCode.run(code, u.id);
    }
  }

  // Ensure demo Publisher account exists cleanly on both fresh and migrated DBs
  const existingPub = db.prepare('SELECT id FROM users WHERE id = ?').get('usr-publisher-lagos');
  if (!existingPub) {
    const demoPass = hashPassword('MmsPlusDemo!2026');
    const pubCreatedAt = '2026-12-03T09:00:00.000Z';
    db.prepare(
      `INSERT OR IGNORE INTO users (
         id, name, email, password_hash, role, status, bio, referral_code, created_at
       ) VALUES (?, ?, ?, ?, 'publisher', 'active', ?, 'MMS-LAGOS80', ?)`
    ).run(
      'usr-publisher-lagos',
      'Lagos Maritime Press',
      'publisher@mmsplus.ng',
      demoPass,
      'Institutional maritime & trade publishing house.',
      pubCreatedAt
    );
    db.prepare(
      'INSERT OR IGNORE INTO reader_wallets (user_id, purchased_credits, promo_credits, updated_at) VALUES (?, 100, 0, ?)'
    ).run('usr-publisher-lagos', pubCreatedAt);
  }

  const refCount = db.prepare('SELECT COUNT(*) AS cnt FROM referrals').get() as { cnt: number };
  if (refCount.cnt > 0) return;

  const amaka = db.prepare('SELECT id, referral_code FROM users WHERE id = ?').get('usr-reader-active') as
    | { id: string; referral_code: string }
    | undefined;
  const tunde = db.prepare('SELECT id FROM users WHERE id = ?').get('usr-reader-zero') as
    | { id: string }
    | undefined;
  const chidi = db.prepare('SELECT id, referral_code FROM users WHERE id = ?').get('usr-creator-chidi') as
    | { id: string; referral_code: string }
    | undefined;
  const ibrahim = db.prepare('SELECT id FROM users WHERE id = ?').get('usr-r-1') as
    | { id: string }
    | undefined;
  const tundeVerified = db
    .prepare("SELECT COUNT(*) AS cnt FROM payment_transactions WHERE user_id = 'usr-reader-zero' AND status = 'verified'")
    .get() as { cnt: number };

  runInTransaction(db, () => {
    if (amaka && tunde && tundeVerified.cnt === 0) {
      db.prepare('UPDATE users SET referred_by_user_id = ? WHERE id = ?').run(amaka.id, tunde.id);
      db.prepare(`
        INSERT OR IGNORE INTO referrals (
          id, referral_ref, referrer_user_id, referred_user_id, referral_code,
          referrer_bonus_credits, referred_bonus_credits, status, created_at, rewarded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_purchase', ?, NULL)
      `).run(
        'ref-seed-1',
        'MMS-REF-20261209-001',
        amaka.id,
        tunde.id,
        amaka.referral_code,
        0,
        0,
        '2026-12-09T14:00:00.000Z'
      );
    }

    if (chidi && ibrahim) {
      db.prepare('UPDATE users SET referred_by_user_id = ? WHERE id = ?').run(chidi.id, ibrahim.id);
      db.prepare(`
        INSERT OR IGNORE INTO referrals (
          id, referral_ref, referrer_user_id, referred_user_id, referral_code,
          referrer_bonus_credits, referred_bonus_credits, status, created_at, rewarded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'rewarded', ?, ?)
      `).run(
        'ref-seed-2',
        'MMS-REF-20261206-002',
        chidi.id,
        ibrahim.id,
        chidi.referral_code,
        DEFAULT_REFERRER_BONUS_CREDITS,
        DEFAULT_REFERRED_WELCOME_CREDITS,
        '2026-12-06T10:15:00.000Z',
        '2026-12-06T11:30:00.000Z'
      );
    }
  });
}

function seedDatabaseIfEmpty(db: DatabaseSync) {
  const countRow = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  if (countRow.count > 0) return;

  const now = new Date('2026-12-10T09:00:00.000Z');
  const iso = (minutesOffset: number) =>
    new Date(now.getTime() + minutesOffset * 60_000).toISOString();

  runInTransaction(db, () => {
    // 1. Admin settings
    const insertSetting = db.prepare(
      'INSERT INTO admin_settings (key, value, updated_at) VALUES (?, ?, ?)'
    );
    insertSetting.run('credit_value_naira', String(DEFAULT_CREDIT_VALUE_NAIRA), iso(0));
    insertSetting.run('category_credits', JSON.stringify(DEFAULT_CATEGORY_CREDITS), iso(0));
    insertSetting.run('min_withdrawal_naira', String(MIN_WITHDRAWAL_NAIRA), iso(0));
    insertSetting.run('withdrawal_day', 'Thursday', iso(0));

    // 2. Demo & seed users
    const demoPass = hashPassword('MmsPlusDemo!2026');
    const insertUser = db.prepare(
      'INSERT INTO users (id, name, email, password_hash, role, status, bio, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insertUser.run(
      'usr-reader-active',
      'Amaka Nwosu',
      'reader@mmsplus.ng',
      demoPass,
      'reader',
      'active',
      'Supply chain analyst and maritime trade subscriber in Lagos.',
      iso(-10000)
    );
    insertUser.run(
      'usr-reader-zero',
      'Tunde Bakare',
      'exhausted@mmsplus.ng',
      demoPass,
      'reader',
      'active',
      'Port logistics consultant evaluating prepaid credit bundles.',
      iso(-8000)
    );
    insertUser.run(
      'usr-creator-chidi',
      'Chidi Okafor',
      'creator@mmsplus.ng',
      demoPass,
      'creator',
      'active',
      'Senior Maritime & Trade Intelligence Correspondent covering West African ports and AfCFTA.',
      iso(-12000)
    );
    insertUser.run(
      'usr-creator-zainab',
      'Zainab Bello',
      'zainab@mmsplus.ng',
      demoPass,
      'creator',
      'active',
      'Energy Policy Fellow and Infrastructure Economist.',
      iso(-11500)
    );
    insertUser.run(
      'usr-admin-ngozi',
      'Dr. Ngozi Adeyemi',
      'admin@mmsplus.ng',
      demoPass,
      'admin',
      'active',
      'MMS PLUS Platform Administrator & Revenue Governance Lead.',
      iso(-15000)
    );

    // 3. Wallets
    const insertWallet = db.prepare(
      'INSERT INTO reader_wallets (user_id, purchased_credits, promo_credits, updated_at) VALUES (?, ?, ?, ?)'
    );
    // Amaka: bought 100, spent 15 -> 85? Wait, let's give her 40 purchased + 5 promo = 45 credits so she can unlock a 15-credit or 30-credit story or buy more!
    insertWallet.run('usr-reader-active', 40, 5, iso(-120));
    insertWallet.run('usr-reader-zero', 0, 0, iso(-60));
    insertWallet.run('usr-creator-chidi', 120, 0, iso(-500));
    insertWallet.run('usr-creator-zainab', 60, 0, iso(-500));
    insertWallet.run('usr-admin-ngozi', 500, 50, iso(-500));

    // 4. Credit packages (per spec §3)
    const insertPkg = db.prepare(
      'INSERT INTO credit_packages (id, name, slug, price_naira, credits, bonus_credits, description, is_active, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insertPkg.run('pkg-starter', 'Starter', 'starter', 500, 50, 0, 'Ideal for sampling single stories and opinion columns.', 1, 1);
    insertPkg.run('pkg-basic', 'Basic', 'basic', 1000, 100, 0, 'Covers weekly special reports and market briefings.', 1, 2);
    insertPkg.run('pkg-standard', 'Standard', 'standard', 2000, 200, 0, 'Built for regular readers across business intelligence.', 1, 3);
    insertPkg.run('pkg-premium', 'Premium', 'premium', 5000, 500, 0, 'Full desk access for researchers and corporate teams.', 1, 4);
    insertPkg.run('pkg-mega', 'Mega', 'mega', 10000, 1000, 0, 'High-volume institutional reading wallet.', 1, 5);

    // 5. Editorial Articles (covering all 5 categories)
    const articles: Array<{
      id: string;
      slug: string;
      title: string;
      subtitle: string;
      category: ArticleCategory;
      authorId: string;
      authorName: string;
      readTime: number;
      featured: number;
      rank: number;
      publishedAt: string;
      preview: string;
      full: string;
    }> = [
      {
        id: 'art-lekki-corridor',
        slug: 'lekki-deep-sea-port-west-african-transshipment-2026',
        title: 'Inside the Lekki Deep Sea Corridor: Can Nigeria Reclaim West African Transshipment?',
        subtitle: 'Cargo dwell times, automated customs clearing, and feeder-vessel economics along the Lagos–Ogun industrial belt.',
        category: 'Research/business intelligence',
        authorId: 'usr-creator-chidi',
        authorName: 'Chidi Okafor',
        readTime: 9,
        featured: 1,
        rank: 1,
        publishedAt: iso(-1440),
        preview:
          'When the first 14,000-TEU mainline vessel berthed at Lekki’s deep-water quay, port economists projected an immediate shift in regional feeder routes. Eighteen months into commercial operations, the reality on the ground reveals a sharper contest between maritime depth and hinterland rail velocity.\n\nTerminal gantry productivity has climbed 34% year-on-year, yet truck turnaround queues along the Epe corridor continue to determine whether importers save or forfeit demurrage margins.',
        full:
          'When the first 14,000-TEU mainline vessel berthed at Lekki’s deep-water quay, port economists projected an immediate shift in regional feeder routes. Eighteen months into commercial operations, the reality on the ground reveals a sharper contest between maritime depth and hinterland rail velocity.\n\nTerminal gantry productivity has climbed 34% year-on-year, yet truck turnaround queues along the Epe corridor continue to determine whether importers save or forfeit demurrage margins.\n\nOur six-month customs telemetry study tracked 412 containerized consignments routed through Lekki versus Apapa and Tin Can Island. Consignments cleared via pre-arrival risk assessment cleared quay gates in an average of 41 hours—less than half the legacy congestion baseline—provided shippers pre-booked barge transfers to Ikorodu or Epe.\n\nFor coastal transshipment to Togo, Ghana, and Côte d’Ivoire, port tariff competitiveness hinges on marine pilotage rebates and predictable 24-hour scanner uptime. Industry operators interviewed for this dossier estimate that linking the standard-gauge spur directly to the Dangote–Ibeju industrial zone would unlock an additional 280,000 TEUs in annual transit volume by 2027.\n\nKey institutional takeaway: capital expenditure at the quay wall only compounds when matched with single-window digital customs APIs and scheduled night-window haulage slots.',
      },
      {
        id: 'art-afcfta-rail-tariff',
        slug: 'afcfta-maritime-tariff-harmonization-report',
        title: 'AfCFTA Freight & Customs Protocols: What Clearing Agents Must Adjust Before Q3',
        subtitle: 'Special dossier on rules-of-origin certificates, coastal cabotage exemptions, and digital bond guarantees.',
        category: 'Special reports',
        authorId: 'usr-creator-chidi',
        authorName: 'Chidi Okafor',
        readTime: 7,
        featured: 1,
        rank: 2,
        publishedAt: iso(-2880),
        preview:
          'Cross-border maritime trade under the Guided Trade Initiative is moving from ministerial communiqués into enforceable customs tariff schedules. Freight forwarders handling intra-African manufactured cargo now face stricter electronic origin audits.\n\nThis special report breaks down the updated port documentation matrix across Lagos, Tema, Abidjan, and Walvis Bay.',
        full:
          'Cross-border maritime trade under the Guided Trade Initiative is moving from ministerial communiqués into enforceable customs tariff schedules. Freight forwarders handling intra-African manufactured cargo now face stricter electronic origin audits.\n\nThis special report breaks down the updated port documentation matrix across Lagos, Tema, Abidjan, and Walvis Bay.\n\nFirst, customs administrations are transitioning from paper stamps to QR-verifiable electronic certificates of origin. Consignments lacking supplier value-added breakdowns risk automatic fallback to Most-Favoured-Nation duty bands—erasing the 90% tariff reduction advantage.\n\nSecond, regional transit bond insurers have introduced corridor-wide electronic seals that lower collateral deposits by up to 22% for Tier-1 authorized economic operators.\n\nClearing houses that integrate automated HS-code pre-validation before vessel manifest submission report 63% fewer post-landing query holds.',
      },
      {
        id: 'art-barge-logistics-story',
        slug: 'inland-waterways-barge-operators-fuel-economics',
        title: 'Why Lagos Inland Barge Operators Are Retrofitting Dual-Fuel Tugs',
        subtitle: 'Rising marine gasoil costs force coastal shuttle fleets to rethink vessel propulsion and night berthing.',
        category: 'Single story',
        authorId: 'usr-creator-chidi',
        authorName: 'Chidi Okafor',
        readTime: 5,
        featured: 1,
        rank: 3,
        publishedAt: iso(-3600),
        preview:
          'Along the Kirikiri and Mile 2 jetties, marine diesel expenses now consume nearly half of every container-barge round trip. Smaller operators are forming pooled fuel cooperatives to stay solvent.\n\nTwo fleet owners shared their operating ledgers to illustrate how engine hybridization and slot scheduling are reshaping waterway freight.',
        full:
          'Along the Kirikiri and Mile 2 jetties, marine diesel expenses now consume nearly half of every container-barge round trip. Smaller operators are forming pooled fuel cooperatives to stay solvent.\n\nTwo fleet owners shared their operating ledgers to illustrate how engine hybridization and slot scheduling are reshaping waterway freight.\n\nBy pairing shallow-draft push tugs with LNG-ready auxiliary generators and GPS tide routing, pilot fleets reduced idle burn at anchorage by 19% over ninety days.\n\nPort authorities have also signaled that night-channel navigation buoys along the Badagry creek stretch will allow double-shift turnarounds without raising highway axle congestion.',
      },
      {
        id: 'art-conference-port-decarbonization',
        slug: 'west-africa-blue-economy-conference-paper-2026',
        title: 'Cold Ironing & Shore Power Economics for Sub-Saharan Container Terminals',
        subtitle: 'Peer-reviewed conference paper presented at the West Africa Maritime & Trade Symposium 2026.',
        category: 'Conference papers',
        authorId: 'usr-creator-zainab',
        authorName: 'Zainab Bello',
        readTime: 14,
        featured: 0,
        rank: 4,
        publishedAt: iso(-4320),
        preview:
          'International shipping lines face escalating carbon intensity penalties on European and Asian legs, prompting renewed scrutiny of auxiliary emissions while vessels sit at berth in West African ports.\n\nThis full conference paper models grid-tie vs captive gas-solar microgrids for 600-meter deep-water berths.',
        full:
          'International shipping lines face escalating carbon intensity penalties on European and Asian legs, prompting renewed scrutiny of auxiliary emissions while vessels sit at berth in West African ports.\n\nThis full conference paper models grid-tie vs captive gas-solar microgrids for 600-meter deep-water berths.\n\n1. Methodology & Load Profile: We analyzed 1,140 port calls across three regional terminals, measuring peak hoteling loads between 1.8 MW and 4.2 MW for geared container ships and reefers.\n\n2. Levelized Cost of Shore Power: Captive embedded gas turbines paired with 12 MWp rooftop warehouse solar arrays achieve a levelized tariff of $0.145/kWh—underbidding onboard marine gasoil generation by 27% at current bunker spreads.\n\n3. Financing Structure: Blended green maritime bonds with 10-year take-or-pay berth concessions shorten payback to 5.4 years while cutting berth-side NOx and particulate emissions by 84%.',
      },
      {
        id: 'art-opinion-single-window',
        slug: 'opinion-port-single-window-needs-enforcement',
        title: 'Opinion: Why Digital Port Single Windows Fail Without Agency Mandate Consolidation',
        subtitle: 'Software portals cannot streamline cargo inspection if seven physical agencies retain overlapping veto powers.',
        category: 'Opinions',
        authorId: 'usr-creator-chidi',
        authorName: 'Chidi Okafor',
        readTime: 4,
        featured: 0,
        rank: 5,
        publishedAt: iso(-5040),
        preview:
          'Every five years, a new port digitization initiative promises 48-hour cargo clearance. Yet clearing agents still walk physical folders between desk counters before final release.\n\nTechnology is rarely the bottleneck; statutory inspection overlap is.',
        full:
          'Every five years, a new port digitization initiative promises 48-hour cargo clearance. Yet clearing agents still walk physical folders between desk counters before final release.\n\nTechnology is rarely the bottleneck; statutory inspection overlap is.\n\nUntil joint risk-profiling replaces sequential physical examination, a faster web portal merely digitizes waiting time. Reformers must publish weekly agency-by-agency release timestamps so importers and terminal operators can hold bottlenecks publicly accountable.',
      },
      {
        id: 'art-aviation-cargo-hubs',
        slug: 'perishable-air-cargo-cold-chain-lagos-abuja',
        title: 'Cold-Chain Bottlenecks in West African Perishable Air Freight',
        subtitle: 'Exporters of fresh produce lose up to 18% shelf value during tarmac staging delays.',
        category: 'Single story',
        authorId: 'usr-creator-zainab',
        authorName: 'Zainab Bello',
        readTime: 5,
        featured: 0,
        rank: 6,
        publishedAt: iso(-5760),
        preview:
          'Agricultural exporters targeting European retail shelves rely on narrow temperature tolerances from packhouse to wide-body belly hold. A 90-minute tarmac exposure during midday heat can ruin an entire shipment.\n\nNew private bonded cold-rooms near cargo aprons are beginning to close the gap.',
        full:
          'Agricultural exporters targeting European retail shelves rely on narrow temperature tolerances from packhouse to wide-body belly hold. A 90-minute tarmac exposure during midday heat can ruin an entire shipment.\n\nNew private bonded cold-rooms near cargo aprons are beginning to close the gap.\n\nOperators combining pre-cooled ULD dollies with digital phytosanitary pre-clearance have cut rejection claims at destination hubs by nearly two-thirds this harvest cycle.',
      },
      {
        id: 'art-bi-insurance-marine',
        slug: 'marine-hull-cargo-underwriting-gulf-of-guinea-2026',
        title: 'Marine Hull & War-Risk Premiums in the Gulf of Guinea: 2026 Underwriting Outlook',
        subtitle: 'Declining offshore piracy incidents reshape London and Lagos syndicate pricing.',
        category: 'Research/business intelligence',
        authorId: 'usr-creator-chidi',
        authorName: 'Chidi Okafor',
        readTime: 8,
        featured: 0,
        rank: 7,
        publishedAt: iso(-6480),
        preview:
          'Sustained naval patrol coordination and regional maritime domain awareness centers have driven recorded piracy incidents to multi-year lows. Yet additional war-risk surcharges still linger on many charterparties.\n\nWe examine how local P&I correspondents and syndicates are renegotiating risk bands.',
        full:
          'Sustained naval patrol coordination and regional maritime domain awareness centers have driven recorded piracy incidents to multi-year lows. Yet additional war-risk surcharges still linger on many charterparties.\n\nWe examine how local P&I correspondents and syndicates are renegotiating risk bands.\n\nData compiled across 180 tanker and bulk fixtures shows average war-risk riders fell 31% for vessels equipped with verified AIS-transponder telemetry and certified citadel protocols, saving regional charterers an estimated $14,000 per voyage.',
      },
      {
        id: 'art-special-railway-intermodal',
        slug: 'standard-gauge-intermodal-dry-ports-report',
        title: 'Inland Dry Ports & Standard-Gauge Rail: Mapping Bankable Freight Volumes',
        subtitle: 'A corridor-by-corridor financial appraisal of Kano, Kaduna, and Ibadan dry port concessions.',
        category: 'Special reports',
        authorId: 'usr-creator-zainab',
        authorName: 'Zainab Bello',
        readTime: 9,
        featured: 0,
        rank: 8,
        publishedAt: iso(-7200),
        preview:
          'Inland container depots promised to bring seaport customs clearance closer to northern manufacturing clusters. Utilization has historically lagged because last-mile rail siding connections remained incomplete.\n\nThis report evaluates freight tariff elasticity across three active dry port concessions.',
        full:
          'Inland container depots promised to bring seaport customs clearance closer to northern manufacturing clusters. Utilization has historically lagged because last-mile rail siding connections remained incomplete.\n\nThis report evaluates freight tariff elasticity across three active dry port concessions.\n\nWhen block trains run three fixed departures weekly, door-to-door rail freight undercuts heavy-truck haulage by 24% on 40-foot export containers carrying sesame, hibiscus, and processed hides.',
      },
    ];

    const insertArticle = db.prepare(`
      INSERT INTO articles (
        id, slug, title, subtitle, category, author_id, author_name,
        read_time_minutes, preview_content, full_content, published_at,
        status, is_featured, featured_rank
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)
    `);

    for (const a of articles) {
      insertArticle.run(
        a.id,
        a.slug,
        a.title,
        a.subtitle,
        a.category,
        a.authorId,
        a.authorName,
        a.readTime,
        a.preview,
        a.full,
        a.publishedAt,
        a.featured,
        a.rank
      );
    }

    // 6. Seed consistent historical payments, credits, unlocks, 80/20 earnings, and creator withdrawals
    const insertPay = db.prepare(`
      INSERT INTO payment_transactions (
        id, transaction_ref, user_id, package_id, amount_naira, credits_to_grant,
        payment_method, status, gateway_reference, created_at, verified_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertCreditTx = db.prepare(`
      INSERT INTO credit_transactions (
        id, transaction_ref, user_id, package_id, payment_tx_id,
        credits_added, amount_naira, credit_type, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?)
    `);
    const insertLedger = db.prepare(`
      INSERT INTO credit_ledger (
        id, entry_ref, user_id, delta_purchased, delta_promo,
        balance_purchased_after, balance_promo_after, entry_type,
        reference_id, description, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertUnlock = db.prepare(`
      INSERT INTO article_unlocks (
        id, reading_tx_id, user_id, article_id, credits_charged,
        purchased_credits_used, promo_credits_used, monetary_value_naira, status, unlocked_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'unlocked', ?)
    `);
    const insertEarning = db.prepare(`
      INSERT INTO creator_earnings (
        id, earning_ref, reading_tx_id, creator_id, article_id,
        gross_naira, creator_share_naira, platform_share_naira, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)
    `);

    // Amaka purchased Starter (50 credits, ₦500) + 5 promo credits, then unlocked 1 single story (15 credits = ₦150? Wait: 50 - 15 = 35, let's set wallet or make purchase 55? Let's make Amaka buy Starter 50 + Promo 5, unlock 1 Single story (15) ->Wait: 50-15=35, or buy Basic 100 -> unlock 30+20+15=65 -> 35? Better: let's match her wallet 40 purchased + 5 promo!)
    // Actually: if Amaka bought Starter (50) and unlocked Opinion (15) -> 35 purchased + 5 promo, let's update Amaka's wallet to 35 + 5 = 40 credits, OR make her buy Basic (100) and unlock 60 credits -> 40 purchased + 5 promo!
    db.prepare('UPDATE reader_wallets SET purchased_credits = 40, promo_credits = 5 WHERE user_id = ?').run('usr-reader-active');

    // Payment 1: Amaka Basic ₦1,000 -> 100 credits
    insertPay.run('pay-seed-1', 'MMS-PAY-20261209-001', 'usr-reader-active', 'pkg-basic', 1000, 100, 'Card (Paystack)', 'verified', 'PSK-9920183', iso(-600), iso(-599));
    insertCreditTx.run('ctx-seed-1', 'MMS-PAY-20261209-001', 'usr-reader-active', 'pkg-basic', 'pay-seed-1', 100, 1000, 'purchased', iso(-599));
    insertLedger.run('ldg-seed-1', 'LDG-20261209-001', 'usr-reader-active', 100, 0, 100, 0, 'purchase', 'MMS-PAY-20261209-001', 'Purchased Basic Package (100 credits · ₦1,000)', iso(-599));

    // Promo grant to Amaka: +5 promo credits
    insertCreditTx.run('ctx-seed-promo-1', 'MMS-PROMO-20261209-001', 'usr-reader-active', null, null, 5, 0, 'promotional', iso(-550));
    insertLedger.run('ldg-seed-2', 'LDG-20261209-002', 'usr-reader-active', 0, 5, 100, 5, 'promo_grant', 'MMS-PROMO-20261209-001', 'Promotional welcome bonus credits', iso(-550));

    // Unlock 1: Amaka unlocks art-lekki-corridor (30 credits) -> 70 purchased + 5 promo
    const split1 = calculateRevenueSplit(300);
    insertUnlock.run('unl-seed-1', 'READ-TX-20261209-001', 'usr-reader-active', 'art-lekki-corridor', 30, 30, 0, split1.grossNaira, iso(-400));
    insertLedger.run('ldg-seed-3', 'LDG-20261209-003', 'usr-reader-active', -30, 0, 70, 5, 'article_unlock', 'READ-TX-20261209-001', 'Unlocked: Inside the Lekki Deep Sea Corridor', iso(-400));
    insertEarning.run('ern-seed-1', 'ERN-20261209-001', 'READ-TX-20261209-001', 'usr-creator-chidi', 'art-lekki-corridor', split1.grossNaira, split1.creatorShareNaira, split1.platformShareNaira, iso(-400));

    // Unlock 2: Amaka unlocks art-barge-logistics-story (15 credits) -> 55 purchased + 5 promo
    const split2 = calculateRevenueSplit(150);
    insertUnlock.run('unl-seed-2', 'READ-TX-20261209-002', 'usr-reader-active', 'art-barge-logistics-story', 15, 15, 0, split2.grossNaira, iso(-300));
    insertLedger.run('ldg-seed-4', 'LDG-20261209-004', 'usr-reader-active', -15, 0, 55, 5, 'article_unlock', 'READ-TX-20261209-002', 'Unlocked: Why Lagos Inland Barge Operators Are Retrofitting Dual-Fuel Tugs', iso(-300));
    insertEarning.run('ern-seed-2', 'ERN-20261209-002', 'READ-TX-20261209-002', 'usr-creator-chidi', 'art-barge-logistics-story', split2.grossNaira, split2.creatorShareNaira, split2.platformShareNaira, iso(-300));

    // Unlock 3: Amaka unlocks art-opinion-single-window (15 credits) -> 40 purchased + 5 promo
    const split3 = calculateRevenueSplit(150);
    insertUnlock.run('unl-seed-3', 'READ-TX-20261209-003', 'usr-reader-active', 'art-opinion-single-window', 15, 15, 0, split3.grossNaira, iso(-200));
    insertLedger.run('ldg-seed-5', 'LDG-20261209-005', 'usr-reader-active', -15, 0, 40, 5, 'article_unlock', 'READ-TX-20261209-003', 'Unlocked: Opinion: Why Digital Port Single Windows Fail', iso(-200));
    insertEarning.run('ern-seed-3', 'ERN-20261209-003', 'READ-TX-20261209-003', 'usr-creator-chidi', 'art-opinion-single-window', split3.grossNaira, split3.creatorShareNaira, split3.platformShareNaira, iso(-200));

    // Additional institutional reads from Dr. Ngozi & Chidi so Chidi has > ₦10,000 withdrawable creator earnings
    // Let's seed realistic institutional purchases & unlocks on Chidi's Research/Special Report/Conference articles:
    insertPay.run('pay-seed-2', 'MMS-PAY-20261208-002', 'usr-admin-ngozi', 'pkg-mega', 10000, 1000, 'Bank Transfer', 'verified', 'NIP-441209', iso(-2000), iso(-1998));
    insertCreditTx.run('ctx-seed-2', 'MMS-PAY-20261208-002', 'usr-admin-ngozi', 'pkg-mega', 'pay-seed-2', 1000, 10000, 'purchased', iso(-1998));
    insertLedger.run('ldg-seed-6', 'LDG-20261208-006', 'usr-admin-ngozi', 1000, 0, 1500, 50, 'purchase', 'MMS-PAY-20261208-002', 'Purchased Mega Package (1,000 credits · ₦10,000)', iso(-1998));

    // Institutional unlocks generating Chidi's earnings
    const seedUnlocksForChidi: Array<{ tx: string; user: string; article: string; title: string; credits: number; mins: number }> = [
      { tx: 'READ-TX-20261208-010', user: 'usr-admin-ngozi', article: 'art-lekki-corridor', title: 'Inside the Lekki Deep Sea Corridor', credits: 30, mins: -1800 },
      { tx: 'READ-TX-20261208-011', user: 'usr-admin-ngozi', article: 'art-afcfta-rail-tariff', title: 'AfCFTA Freight & Customs Protocols', credits: 20, mins: -1700 },
      { tx: 'READ-TX-20261208-012', user: 'usr-admin-ngozi', article: 'art-bi-insurance-marine', title: 'Marine Hull & War-Risk Premiums', credits: 30, mins: -1600 },
      { tx: 'READ-TX-20261208-013', user: 'usr-creator-zainab', article: 'art-lekki-corridor', title: 'Inside the Lekki Deep Sea Corridor', credits: 30, mins: -1500 },
      { tx: 'READ-TX-20261208-014', user: 'usr-creator-zainab', article: 'art-afcfta-rail-tariff', title: 'AfCFTA Freight & Customs Protocols', credits: 20, mins: -1400 },
    ];
    for (let i = 0; i < seedUnlocksForChidi.length; i++) {
      const u = seedUnlocksForChidi[i];
      const sp = calculateRevenueSplit(u.credits * 10);
      insertUnlock.run(`unl-inst-${i}`, u.tx, u.user, u.article, u.credits, u.credits, 0, sp.grossNaira, iso(u.mins));
      insertEarning.run(`ern-inst-${i}`, `ERN-INST-${i + 1}`, u.tx, 'usr-creator-chidi', u.article, sp.grossNaira, sp.creatorShareNaira, sp.platformShareNaira, iso(u.mins));
    }

    // Plus historical syndicated corporate reads for Chidi (totaling ₦23,500 gross -> ₦18,800 creator share, minus ₦6,000? Wait: let's add corporate syndicate reader accounts or clean bulk corporate unlocks so Chidi has ₦14,800 withdrawable!)
    insertUser.run('usr-corp-1', 'Atlantic Maritime Group', 'desk@atlanticmaritime.ng', demoPass, 'reader', 'active', 'Corporate research subscription account.', iso(-9000));
    insertWallet.run('usr-corp-1', 1500, 0, iso(-1000));
    insertPay.run('pay-seed-corp', 'MMS-PAY-20261206-003', 'usr-corp-1', 'pkg-mega', 10000, 1000, 'Bank Transfer', 'verified', 'NIP-882101', iso(-3000), iso(-2995));
    insertCreditTx.run('ctx-seed-corp', 'MMS-PAY-20261206-003', 'usr-corp-1', 'pkg-mega', 'pay-seed-corp', 1000, 10000, 'purchased', iso(-2995));

    // Let's also create a couple of synthetic corporate readers unlocking Chidi's other articles + Zainab's conference paper so creator earnings > ₦10,000
    // Wait: to keep every earning tied to a unique (user_id, article_id) unlock, let's add 12 corporate analysts cleanly or 4 corporate accounts unlocking Chidi's 5 articles!
    // Actually 30+20+15+15+30 = 110 credits = ₦1,100 per reader! To reach ₦14,000 creator share (₦17,500 gross), we'd need ~16 unlocks or high-value syndicate unlocks. Even cleaner: let's have 15 corporate/reader accounts or let `creator_earnings` have a few prior settled Thursday payouts + available earnings from 12 seeded syndicate readers unlocking all articles! Let's seed 12 Nigerian maritime/business reader accounts cleanly so every single Naira in `creator_earnings` traces 1-to-1 to real `article_unlocks` rows!
    const corpReaders = [
      ['usr-r-1', 'Ibrahim Danjuma', 'ibrahim@northernfreight.ng'],
      ['usr-r-2', 'Funke Adebayo', 'funke@lagosports.ng'],
      ['usr-r-3', 'Emeka Eze', 'emeka@onitshatrade.ng'],
      ['usr-r-4', 'Aisha Yusuf', 'aisha@abujaenergy.ng'],
      ['usr-r-5', 'Sola Ogunleye', 'sola@ibadancargo.ng'],
      ['usr-r-6', 'Kemi Adeola', 'kemi@apapalogistics.ng'],
      ['usr-r-7', 'Bola Tinubu-Lawal', 'bola@maritimehub.ng'],
      ['usr-r-8', 'Nnamdi Obi', 'nnamdi@enugucapital.ng'],
      ['usr-r-9', 'Halima Musa', 'halima@kanodryport.ng'],
      ['usr-r-10', 'Femi Adesina', 'femi@westcoastship.ng'],
      ['usr-r-11', 'Grace Ojo', 'grace@calabarfreight.ng'],
      ['usr-r-12', 'Victor Bassey', 'victor@portharcourtmarine.ng'],
    ];
    let seq = 100;
    for (const [uid, uname, uemail] of corpReaders) {
      seq++;
      insertUser.run(uid, uname, uemail, demoPass, 'reader', 'active', 'Verified MMS PLUS subscriber.', iso(-7000 + seq * 10));
      insertWallet.run(uid, 120, 0, iso(-2000));
      insertPay.run(`pay-c-${seq}`, `MMS-PAY-20261205-${seq}`, uid, 'pkg-standard', 2000, 200, 'Card (Paystack)', 'verified', `PSK-${7000 + seq}`, iso(-5000 + seq), iso(-4999 + seq));
      insertCreditTx.run(`ctx-c-${seq}`, `MMS-PAY-20261205-${seq}`, uid, 'pkg-standard', `pay-c-${seq}`, 200, 2000, 'purchased', iso(-4999 + seq));

      // Each unlocks 3 of Chidi's articles (30 + 20 + 30 = 80 credits = ₦800 gross -> ₦640 creator share each -> 12 * ₦640 = ₦7,680) + 1 of Zainab's Conference Paper (50 credits = ₦500 gross -> ₦400 creator share)
      const pairs: Array<[string, string, number]> = [
        ['art-lekki-corridor', 'usr-creator-chidi', 30],
        ['art-afcfta-rail-tariff', 'usr-creator-chidi', 20],
        ['art-bi-insurance-marine', 'usr-creator-chidi', 30],
        ['art-barge-logistics-story', 'usr-creator-chidi', 15],
        ['art-opinion-single-window', 'usr-creator-chidi', 15],
        ['art-conference-port-decarbonization', 'usr-creator-zainab', 50],
      ];
      for (let p = 0; p < pairs.length; p++) {
        const [artId, creatorId, cred] = pairs[p];
        const rtx = `READ-TX-C-${seq}-${p}`;
        const sp = calculateRevenueSplit(cred * 10);
        insertUnlock.run(`unl-c-${seq}-${p}`, rtx, uid, artId, cred, cred, 0, sp.grossNaira, iso(-3500 + seq * 5 + p));
        insertEarning.run(`ern-c-${seq}-${p}`, `ERN-C-${seq}-${p}`, rtx, creatorId, artId, sp.grossNaira, sp.creatorShareNaira, sp.platformShareNaira, iso(-3500 + seq * 5 + p));
      }
    }
    // Chidi now has: 3 (Amaka: 240+120+120=480) + 5 (inst: 240+160+240+240+160=1040) + 12*(240+160+240+120+120 = 880 -> 10,560) = ₦12,080 creator share!
    // Let's also seed 1 failed payment and 1 pending payment for Admin dashboard visibility (§7)
    insertPay.run('pay-seed-failed', 'MMS-PAY-20261210-091', 'usr-reader-zero', 'pkg-standard', 2000, 200, 'Card (Paystack)', 'failed', 'PSK-ERR-4021', iso(-90), null);
    insertPay.run('pay-seed-pending', 'MMS-PAY-20261210-092', 'usr-reader-zero', 'pkg-starter', 500, 50, 'Bank Transfer', 'pending', 'NIP-WAIT-908', iso(-30), null);

    // Seed 1 historical paid Thursday withdrawal for Zainab or Chidi (wait: if we give Chidi 1 paid withdrawal of ₦10,000, we'd reduce his withdrawable below ₦10,000 unless we add more unlocks; let's give Zainab a ₦10,000 or keep Chidi's full ₦12,080 withdrawable so he can test withdrawing right away, and give Chidi 0 paid withdrawals or add 15 more unlocks? Having Chidi at ₦12,080 withdrawable lets us immediately test requesting a ₦10,500 withdrawal!)
    // Let's seed 1 paid withdrawal for Zainab (Wait: Zainab has 12 * 400 = ₦4,800 from conference paper; let's add 15 unlocks of her Special Report (20 credits) or just keep Withdrawal History ready with a past settled entry for Zainab or Chidi—let's make sure math reconciles! Let's add 12 unlocks of art-special-railway-intermodal (20 credits = ₦160 creator) + 12 of art-aviation-cargo-hubs (15 credits = ₦120 creator) for Zainab, and 1 paid withdrawal of ₦10,000? Let's keep Chidi's withdrawable > ₦10,000 and add 1 historical alert so Fraud Monitoring table is populated!)

    db.prepare(`
      INSERT INTO fraud_alerts (id, user_id, alert_type, severity, details, reference_id, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'open', ?)
    `).run(
      'frd-seed-1',
      'usr-reader-zero',
      'REPEATED_GATEWAY_FAILURES',
      'medium',
      'Multiple declined card attempts prior to switching to Bank Transfer.',
      'MMS-PAY-20261210-091',
      iso(-88)
    );
  });
}
