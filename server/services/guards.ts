import { evaluateFraudSignals, type FraudCheckInput } from '../../src/lib/walletEngine.ts';
import type { Queryable } from '../db/index.ts';
import { HttpError, makeId } from '../http.ts';

/**
 * Fixed-window rate limit stored in Postgres, so it holds across all serverless instances.
 * Throws 429 once `limit` hits within `windowSeconds` for the same key.
 */
export async function rateLimit(q: Queryable, key: string, limit: number, windowSeconds: number): Promise<void> {
  const row = await q.one<{ count: number }>(
    `INSERT INTO rate_limits (key, window_start, count) VALUES ($1, now(), 1)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start < now() - make_interval(secs => $2) THEN 1 ELSE rate_limits.count + 1 END,
       window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => $2) THEN now() ELSE rate_limits.window_start END
     RETURNING count`,
    [key, windowSeconds]
  );
  if ((row?.count ?? 0) > limit) {
    const minutes = Math.ceil(windowSeconds / 60);
    throw new HttpError(429, `Too many attempts. Please wait ${minutes} minute${minutes === 1 ? '' : 's'} and try again.`);
  }
}

/** Removes stale rate-limit rows; called from the daily maintenance job. */
export async function pruneRateLimits(q: Queryable): Promise<number> {
  return q.run("DELETE FROM rate_limits WHERE window_start < now() - interval '1 day'");
}

export async function audit(
  q: Queryable,
  entry: { adminId: string; action: string; targetType: string; targetId: string; details?: Record<string, unknown>; ipHash?: string }
): Promise<void> {
  await q.query(
    `INSERT INTO admin_audit_log (id, admin_id, action, target_type, target_id, details, ip_hash)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [
      makeId('aud'),
      entry.adminId,
      entry.action,
      entry.targetType,
      entry.targetId,
      JSON.stringify(entry.details ?? {}),
      entry.ipHash ?? null,
    ]
  );
}

/** Evaluates fraud signals and stores an alert for each one raised. */
export async function recordFraudSignals(
  q: Queryable,
  userId: string,
  referenceId: string,
  input: FraudCheckInput
): Promise<number> {
  const flags = evaluateFraudSignals(input);
  for (const f of flags) {
    await q.query(
      `INSERT INTO fraud_alerts (id, user_id, alert_type, severity, details, reference_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'open')`,
      [makeId('frd'), userId, f.alertType, f.severity, f.details, referenceId]
    );
  }
  return flags.length;
}
