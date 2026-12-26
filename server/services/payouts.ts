import crypto from 'node:crypto';
import { isLagosThursday, validateWithdrawalRequest } from '../../src/lib/walletEngine.ts';
import type { WithdrawalRecord } from '../../src/types/mms.ts';
import type { AppContext } from '../context.ts';
import type { Queryable } from '../db/index.ts';
import { HttpError, makeId, makeRef, naira } from '../http.ts';
import { getSettings, type Settings } from './settings.ts';

/** Statuses that hold money back from the creator's withdrawable balance. */
// A failed transfer stays reserved until an admin retries it, pays it by hand or rejects it,
// so the same money can never be requested twice.
const RESERVING = "('scheduled_thursday', 'pending', 'processing', 'failed', 'paid')";

export interface CreatorBalance {
  earnedKobo: number;
  /** Earnings still inside the hold period (refunds can still reverse them). */
  onHoldKobo: number;
  reservedKobo: number;
  paidKobo: number;
  withdrawableKobo: number;
}

export async function getCreatorBalance(q: Queryable, creatorId: string, settings: Settings): Promise<CreatorBalance> {
  const earned = await q.one<{ total: number; on_hold: number }>(
    `SELECT
       COALESCE(SUM(creator_share_kobo), 0)::bigint AS total,
       COALESCE(SUM(CASE WHEN created_at > now() - make_interval(days => $2) THEN creator_share_kobo ELSE 0 END), 0)::bigint AS on_hold
     FROM creator_earnings WHERE creator_id = $1 AND status = 'available'`,
    [creatorId, settings.earningsHoldDays]
  );
  const wd = await q.one<{ reserved: number; paid: number }>(
    `SELECT
       COALESCE(SUM(CASE WHEN status IN ${RESERVING} THEN amount_kobo ELSE 0 END), 0)::bigint AS reserved,
       COALESCE(SUM(CASE WHEN status = 'paid' THEN amount_kobo ELSE 0 END), 0)::bigint AS paid
     FROM creator_withdrawals WHERE creator_id = $1`,
    [creatorId]
  );
  const earnedKobo = earned?.total ?? 0;
  const onHoldKobo = earned?.on_hold ?? 0;
  const reservedKobo = wd?.reserved ?? 0;
  return {
    earnedKobo,
    onHoldKobo,
    reservedKobo,
    paidKobo: wd?.paid ?? 0,
    withdrawableKobo: Math.max(0, earnedKobo - onHoldKobo - reservedKobo),
  };
}

interface WithdrawalRow {
  id: string;
  withdrawal_ref: string;
  creator_id: string;
  creator_name?: string;
  creator_email?: string;
  amount_kobo: number;
  bank_name: string;
  bank_code: string | null;
  account_number: string;
  account_name: string;
  account_verified: boolean;
  status: WithdrawalRecord['status'];
  payout_method: 'paystack' | 'manual' | null;
  provider_recipient_code: string | null;
  provider_reference: string | null;
  admin_note: string | null;
  failure_reason: string | null;
  requested_at: string;
  processed_at: string | null;
}

export function toWithdrawalDto(w: WithdrawalRow, opts: { maskAccount?: boolean } = {}): WithdrawalRecord {
  return {
    id: w.id,
    withdrawalRef: w.withdrawal_ref,
    creatorId: w.creator_id,
    creatorName: w.creator_name,
    creatorEmail: w.creator_email,
    amountNaira: naira(w.amount_kobo),
    bankName: w.bank_name,
    bankCode: w.bank_code,
    accountNumber: opts.maskAccount ? `******${w.account_number.slice(-4)}` : w.account_number,
    accountName: w.account_name,
    accountVerified: w.account_verified,
    status: w.status,
    payoutMethod: w.payout_method,
    adminNote: w.admin_note,
    failureReason: w.failure_reason,
    requestedAt: w.requested_at,
    processedAt: w.processed_at,
  };
}

export const WITHDRAWAL_SELECT = `
  SELECT w.*, u.name AS creator_name, u.email AS creator_email
  FROM creator_withdrawals w JOIN users u ON u.id = w.creator_id`;

export async function requestWithdrawal(
  ctx: AppContext,
  creatorId: string,
  input: { amountKobo: number; bankCode: string | null; bankName: string; accountNumber: string; accountName: string }
): Promise<{ withdrawalRef: string; status: string; message: string; accountName: string }> {
  // Confirm the account holder's name with the bank when Paystack is available.
  let accountName = input.accountName.trim();
  let verified = false;
  if (ctx.paystack.configured) {
    if (!input.bankCode) throw new HttpError(400, 'Choose your bank from the list.');
    const resolved = await ctx.paystack.resolveAccount(input.accountNumber, input.bankCode);
    accountName = resolved.accountName;
    verified = true;
  }

  return ctx.db.tx(async (q) => {
    // Lock the creator row so two simultaneous requests cannot both pass the balance check.
    await q.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [creatorId]);
    const settings = await getSettings(q);
    const balance = await getCreatorBalance(q, creatorId, settings);
    const check = validateWithdrawalRequest(balance.withdrawableKobo, input.amountKobo, settings.minWithdrawalKobo, ctx.now());
    if (!check.allowed) throw new HttpError(400, check.reason ?? 'Withdrawal not allowed.', { validation: check });

    const ref = makeRef('WDR');
    const status = check.payoutMode === 'immediate_thursday' ? 'pending' : 'scheduled_thursday';
    await q.query(
      `INSERT INTO creator_withdrawals (id, withdrawal_ref, creator_id, amount_kobo, bank_name, bank_code,
         account_number, account_name, account_verified, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [makeId('wdr'), ref, creatorId, input.amountKobo, input.bankName.trim(), input.bankCode, input.accountNumber, accountName, verified, status]
    );
    return { withdrawalRef: ref, status, message: check.reason ?? '', accountName };
  });
}

/** Sends one withdrawal through Paystack Transfers. The webhook later marks it paid or failed. */
export async function payWithPaystack(ctx: AppContext, withdrawalId: string, adminId: string | null): Promise<WithdrawalRecord> {
  const claimed = await ctx.db.tx(async (q) => {
    const w = await q.one<WithdrawalRow>(`SELECT * FROM creator_withdrawals WHERE id = $1 FOR UPDATE`, [withdrawalId]);
    if (!w) throw new HttpError(404, 'Withdrawal not found.');
    if (!['pending', 'scheduled_thursday', 'failed'].includes(w.status)) {
      throw new HttpError(409, `This withdrawal is already ${w.status.replace('_', ' ')}.`);
    }
    if (!w.bank_code) throw new HttpError(400, 'This request has no bank code, so it must be paid manually.');
    // A fresh reference per attempt; the row lock above stops two attempts running at once.
    const reference = `mmswdr_${w.id.replace(/[^a-z0-9]/gi, '').toLowerCase()}_${crypto.randomBytes(3).toString('hex')}`;
    await q.query(
      `UPDATE creator_withdrawals SET status = 'processing', payout_method = 'paystack', provider_reference = $1, processed_by = $2 WHERE id = $3`,
      [reference, adminId, w.id]
    );
    return { ...w, provider_reference: reference };
  });

  try {
    let recipient = claimed.provider_recipient_code;
    if (!recipient) {
      recipient = await ctx.paystack.createTransferRecipient({
        name: claimed.account_name,
        accountNumber: claimed.account_number,
        bankCode: claimed.bank_code!,
      });
      await ctx.db.query('UPDATE creator_withdrawals SET provider_recipient_code = $1 WHERE id = $2', [recipient, claimed.id]);
    }
    const transfer = await ctx.paystack.initiateTransfer({
      amountKobo: claimed.amount_kobo,
      recipientCode: recipient,
      reference: claimed.provider_reference!,
      reason: `MMS PLUS creator payout ${claimed.withdrawal_ref}`,
    });
    await ctx.db.query('UPDATE creator_withdrawals SET provider_transfer_code = $1 WHERE id = $2', [transfer.transfer_code, claimed.id]);
    if (transfer.status === 'success') await settleTransfer(ctx, claimed.provider_reference!, 'success', null);
    if (transfer.status === 'otp') {
      await ctx.db.query(
        "UPDATE creator_withdrawals SET admin_note = 'Paystack is asking for an OTP. Turn off transfer OTP in the Paystack dashboard to automate payouts.' WHERE id = $1",
        [claimed.id]
      );
    }
  } catch (err) {
    // Put the request back so an admin can retry or pay manually.
    await ctx.db.query(
      "UPDATE creator_withdrawals SET status = $1, payout_method = NULL, provider_reference = NULL, failure_reason = $2 WHERE id = $3 AND status = 'processing'",
      [claimed.status === 'failed' ? 'failed' : 'pending', err instanceof Error ? err.message.slice(0, 300) : 'Transfer failed to start', claimed.id]
    );
    throw err;
  }

  return toWithdrawalDto((await ctx.db.one<WithdrawalRow>(`${WITHDRAWAL_SELECT} WHERE w.id = $1`, [claimed.id]))!);
}

/** Applies a Paystack transfer outcome (from webhook or immediate response). Idempotent. */
export async function settleTransfer(
  ctx: AppContext,
  providerReference: string,
  outcome: 'success' | 'failed' | 'reversed',
  reason: string | null
): Promise<void> {
  const w = await ctx.db.one<WithdrawalRow>(`${WITHDRAWAL_SELECT} WHERE w.provider_reference = $1`, [providerReference]);
  if (!w || w.status !== 'processing') return;
  if (outcome === 'success') {
    const changed = await ctx.db.run(
      "UPDATE creator_withdrawals SET status = 'paid', processed_at = now(), failure_reason = NULL WHERE id = $1 AND status = 'processing'",
      [w.id]
    );
    if (changed && w.creator_email) {
      await ctx.email.send(w.creator_email, {
        template: 'withdrawal_paid',
        name: w.creator_name ?? 'there',
        amount: `₦${naira(w.amount_kobo).toLocaleString('en-NG')}`,
        reference: w.withdrawal_ref,
        bank: `${w.bank_name} ••••${w.account_number.slice(-4)}`,
      });
    }
  } else {
    const changed = await ctx.db.run(
      "UPDATE creator_withdrawals SET status = 'failed', processed_at = now(), failure_reason = $1 WHERE id = $2 AND status = 'processing'",
      [reason ?? `Transfer ${outcome}`, w.id]
    );
    if (changed && w.creator_email) {
      await ctx.email.send(w.creator_email, {
        template: 'withdrawal_failed',
        name: w.creator_name ?? 'there',
        amount: `₦${naira(w.amount_kobo).toLocaleString('en-NG')}`,
        reference: w.withdrawal_ref,
        reason: reason ?? `The bank transfer was ${outcome}.`,
      });
    }
  }
}

export async function markPaidManually(ctx: AppContext, withdrawalId: string, adminId: string, note: string): Promise<void> {
  const w = await ctx.db.one<WithdrawalRow>(`${WITHDRAWAL_SELECT} WHERE w.id = $1`, [withdrawalId]);
  if (!w) throw new HttpError(404, 'Withdrawal not found.');
  if (!['pending', 'scheduled_thursday', 'failed'].includes(w.status)) {
    throw new HttpError(409, `This withdrawal is already ${w.status.replace('_', ' ')}.`);
  }
  await ctx.db.query(
    "UPDATE creator_withdrawals SET status = 'paid', payout_method = 'manual', admin_note = $1, processed_at = now(), processed_by = $2, failure_reason = NULL WHERE id = $3",
    [note, adminId, w.id]
  );
  if (w.creator_email) {
    await ctx.email.send(w.creator_email, {
      template: 'withdrawal_paid',
      name: w.creator_name ?? 'there',
      amount: `₦${naira(w.amount_kobo).toLocaleString('en-NG')}`,
      reference: w.withdrawal_ref,
      bank: `${w.bank_name} ••••${w.account_number.slice(-4)}`,
    });
  }
}

export async function rejectWithdrawal(ctx: AppContext, withdrawalId: string, adminId: string, reason: string): Promise<void> {
  const w = await ctx.db.one<WithdrawalRow>(`${WITHDRAWAL_SELECT} WHERE w.id = $1`, [withdrawalId]);
  if (!w) throw new HttpError(404, 'Withdrawal not found.');
  if (!['pending', 'scheduled_thursday', 'failed'].includes(w.status)) {
    throw new HttpError(409, `This withdrawal is already ${w.status.replace('_', ' ')}.`);
  }
  await ctx.db.query(
    "UPDATE creator_withdrawals SET status = 'rejected', admin_note = $1, processed_at = now(), processed_by = $2 WHERE id = $3",
    [reason, adminId, w.id]
  );
  if (w.creator_email) {
    await ctx.email.send(w.creator_email, {
      template: 'withdrawal_failed',
      name: w.creator_name ?? 'there',
      amount: `₦${naira(w.amount_kobo).toLocaleString('en-NG')}`,
      reference: w.withdrawal_ref,
      reason,
    });
  }
}

/**
 * Thursday job: releases queued requests for today's run and, if the admin has switched
 * on automatic payouts, sends each one through Paystack.
 */
export async function runThursdayPayouts(ctx: AppContext): Promise<{ released: number; attempted: number; failed: number; skipped?: string }> {
  if (!isLagosThursday(ctx.now())) return { released: 0, attempted: 0, failed: 0, skipped: 'Not Thursday in Lagos.' };
  const released = await ctx.db.run("UPDATE creator_withdrawals SET status = 'pending' WHERE status = 'scheduled_thursday'");
  const settings = await getSettings(ctx.db);
  if (!settings.autoPayoutsEnabled || !ctx.paystack.configured) return { released, attempted: 0, failed: 0 };

  const queue = await ctx.db.query<{ id: string }>(
    "SELECT id FROM creator_withdrawals WHERE status = 'pending' AND bank_code IS NOT NULL AND account_verified = true ORDER BY requested_at"
  );
  let failed = 0;
  for (const { id } of queue) {
    try {
      await payWithPaystack(ctx, id, null);
    } catch (err) {
      failed++;
      console.error('[payouts] automatic payout failed', id, err);
    }
  }
  return { released, attempted: queue.length, failed };
}
