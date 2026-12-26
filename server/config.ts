import { OFFICIAL_DOMAIN } from '../src/lib/walletEngine.ts';

/**
 * All environment-driven settings, read once at startup.
 * Production refuses to start without the secrets that protect money and sessions.
 */
export interface AppConfig {
  isProduction: boolean;
  /** Public URL of the site, used in emails, Paystack callbacks and SEO tags. */
  appUrl: string;
  sessionSecret: string;
  databaseUrl: string | null;
  /** Demo persona logins (no password). Never enable on the live site. */
  demoLoginEnabled: boolean;
  paystackSecretKey: string | null;
  resendApiKey: string | null;
  emailFrom: string;
  blobToken: string | null;
  cronSecret: string | null;
  /** Salt for hashing IP addresses before storing them. */
  ipHashSalt: string;
}

function readFlag(value: string | undefined): boolean {
  return value === 'true' || value === '1';
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production';
  const vercelUrl = clean(env.VERCEL_URL);
  const appUrl = (
    clean(env.APP_URL) ??
    (env.VERCEL_ENV === 'production' && clean(env.VERCEL_PROJECT_PRODUCTION_URL)
      ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`
      : vercelUrl
        ? `https://${vercelUrl}`
        : isProduction
          ? OFFICIAL_DOMAIN
          : `http://localhost:${env.PORT ?? 3000}`)
  ).replace(/\/+$/, '');

  const sessionSecret = clean(env.SESSION_SECRET);
  const deployed = Boolean(env.VERCEL) || isProduction;
  if (deployed && (!sessionSecret || sessionSecret.length < 32)) {
    throw new Error('SESSION_SECRET must be set to at least 32 characters in deployed environments.');
  }

  const demoLoginEnabled = readFlag(env.ENABLE_DEMO_LOGIN);
  if (demoLoginEnabled && env.VERCEL_ENV === 'production') {
    throw new Error('ENABLE_DEMO_LOGIN must not be turned on in the production environment.');
  }

  return {
    isProduction,
    appUrl,
    // Local development falls back to a fixed secret so sessions survive restarts.
    sessionSecret: sessionSecret ?? 'local-development-session-secret-not-for-production',
    databaseUrl: clean(env.DATABASE_URL) ?? clean(env.POSTGRES_URL),
    demoLoginEnabled,
    paystackSecretKey: clean(env.PAYSTACK_SECRET_KEY),
    resendApiKey: clean(env.RESEND_API_KEY),
    emailFrom: clean(env.EMAIL_FROM) ?? 'MMS PLUS <no-reply@mmsplus.online>',
    blobToken: clean(env.BLOB_READ_WRITE_TOKEN),
    cronSecret: clean(env.CRON_SECRET),
    ipHashSalt: clean(env.IP_HASH_SALT) ?? sessionSecret ?? 'local-ip-salt',
  };
}
