import { createInterface } from 'node:readline/promises';
import { hashPassword } from '../server/auth.ts';
import { migrate } from '../server/db/migrations.ts';
import { makeId } from '../server/http.ts';
import { generateReferralCode } from '../server/routes/auth.ts';
import { ensureWallet } from '../server/services/wallet.ts';
import { openDatabase } from './db.ts';

/**
 * Creates an admin account, or promotes an existing one.
 *   ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" npm run admin:create
 * The password is read from ADMIN_PASSWORD or typed at the prompt (min 12 characters).
 */
const email = (process.env.ADMIN_EMAIL ?? process.argv[2] ?? '').trim().toLowerCase();
const name = (process.env.ADMIN_NAME ?? process.argv[3] ?? 'MMS PLUS Admin').trim();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error('Usage: ADMIN_EMAIL=you@example.com ADMIN_NAME="Your Name" npm run admin:create');
  process.exit(1);
}

let password = process.env.ADMIN_PASSWORD ?? '';
if (!password) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  password = (await rl.question('Password for the admin account (min 12 characters, leave blank to keep an existing one): ')).trim();
  rl.close();
}
if (password && password.length < 12) {
  console.error('Admin passwords must be at least 12 characters.');
  process.exit(1);
}

const { db, label } = await openDatabase();
try {
  await migrate(db);
  const existing = await db.one<{ id: string; role: string }>('SELECT id, role FROM users WHERE email = $1', [email]);
  if (existing) {
    await db.query(
      `UPDATE users SET role = 'admin', status = 'active', email_verified_at = COALESCE(email_verified_at, now()),
         password_hash = COALESCE($1, password_hash), session_version = session_version + 1 WHERE id = $2`,
      [password ? await hashPassword(password) : null, existing.id]
    );
    console.log(`Promoted ${email} (was ${existing.role}) to admin on ${label}.`);
  } else {
    if (!password) {
      console.error('A password is required to create a new account.');
      process.exit(1);
    }
    const id = makeId('usr');
    await db.tx(async (q) => {
      await q.query(
        `INSERT INTO users (id, name, email, password_hash, role, status, referral_code, email_verified_at)
         VALUES ($1, $2, $3, $4, 'admin', 'active', $5, now())`,
        [id, name, email, await hashPassword(password), generateReferralCode(name, id)]
      );
      await ensureWallet(q, id);
    });
    console.log(`Created admin ${email} on ${label}.`);
  }
} finally {
  await db.close();
}
