import crypto from 'node:crypto';
import { type Request, Router } from 'express';
import type { AppContext } from '../context.ts';
import { HttpError } from '../http.ts';
import { pruneRateLimits } from '../services/guards.ts';
import { expireStalePayments } from '../services/payments.ts';
import { runThursdayPayouts } from '../services/payouts.ts';

/**
 * Scheduled jobs, called by Vercel Schedules with `Authorization: Bearer $CRON_SECRET`.
 * Both jobs are safe to run more than once.
 */
export function createCronRouter(ctx: AppContext): Router {
  const router = Router();

  const authorize = (req: Request) => {
    const secret = ctx.config.cronSecret;
    if (!secret) throw new HttpError(503, 'CRON_SECRET is not configured.');
    const header = String(req.headers.authorization ?? '');
    const expected = `Bearer ${secret}`;
    const a = Buffer.from(header);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new HttpError(401, 'Unauthorized.');
  };

  // Thursday: release scheduled requests into the queue and, if enabled, pay them via Paystack.
  router.all('/cron/thursday-payouts', async (req, res) => {
    authorize(req);
    const result = await runThursdayPayouts(ctx);
    console.info('[cron] thursday-payouts', result);
    res.json({ ok: true, ...result });
  });

  // Daily: expire abandoned checkouts and clear old rate-limit windows.
  router.all('/cron/maintenance', async (req, res) => {
    authorize(req);
    const expiredPayments = await expireStalePayments(ctx.db);
    const prunedRateLimits = await pruneRateLimits(ctx.db);
    const prunedTokens = await ctx.db.run(
      "DELETE FROM email_tokens WHERE expires_at < now() - interval '7 days' OR used_at < now() - interval '7 days'"
    );
    const prunedWebhooks = await ctx.db.run("DELETE FROM webhook_events WHERE received_at < now() - interval '30 days'");
    const result = { expiredPayments, prunedRateLimits, prunedTokens, prunedWebhooks };
    console.info('[cron] maintenance', result);
    res.json({ ok: true, ...result });
  });

  return router;
}
