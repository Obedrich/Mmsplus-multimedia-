import type { Db } from '../db/index.ts';
import { makeId } from '../http.ts';

/**
 * Transactional email. Sends through Resend's REST API when RESEND_API_KEY is set;
 * otherwise prints the message to the server log (handy in local development).
 * Every attempt is recorded in email_log.
 */

export type EmailTemplate =
  | { template: 'verify_email'; name: string; link: string }
  | { template: 'reset_password'; name: string; link: string }
  | { template: 'purchase_receipt'; name: string; packageName: string; credits: number; amount: string; reference: string; link: string }
  | { template: 'withdrawal_paid'; name: string; amount: string; reference: string; bank: string }
  | { template: 'withdrawal_failed'; name: string; amount: string; reference: string; reason: string }
  | { template: 'article_approved'; name: string; title: string; link: string }
  | { template: 'article_rejected'; name: string; title: string; note: string; link: string }
  | { template: 'refund_resolved'; name: string; title: string; approved: boolean; credits: number; note: string | null };

export interface EmailService {
  readonly configured: boolean;
  send(to: string, message: EmailTemplate): Promise<void>;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function render(m: EmailTemplate): { subject: string; lines: string[]; cta?: { label: string; href: string } } {
  switch (m.template) {
    case 'verify_email':
      return {
        subject: 'Confirm your MMS PLUS email address',
        lines: [`Hi ${m.name},`, 'Please confirm your email address to finish setting up your MMS PLUS account. The link expires in 48 hours.'],
        cta: { label: 'Confirm email', href: m.link },
      };
    case 'reset_password':
      return {
        subject: 'Reset your MMS PLUS password',
        lines: [
          `Hi ${m.name},`,
          'Someone asked to reset the password for your MMS PLUS account. The link expires in 1 hour.',
          'If this was not you, you can ignore this email; your password will not change.',
        ],
        cta: { label: 'Choose a new password', href: m.link },
      };
    case 'purchase_receipt':
      return {
        subject: `Receipt: ${m.credits} MMS PLUS credits`,
        lines: [
          `Hi ${m.name},`,
          `Thank you for your purchase. ${m.credits} credits from the ${m.packageName} package are now in your wallet.`,
          `Amount paid: ${m.amount}`,
          `Reference: ${m.reference}`,
        ],
        cta: { label: 'Open your wallet', href: m.link },
      };
    case 'withdrawal_paid':
      return {
        subject: `Payout sent: ${m.amount}`,
        lines: [`Hi ${m.name},`, `Your MMS PLUS payout of ${m.amount} has been sent to ${m.bank}.`, `Reference: ${m.reference}`],
      };
    case 'withdrawal_failed':
      return {
        subject: `Payout not completed: ${m.reference}`,
        lines: [
          `Hi ${m.name},`,
          `We could not complete your payout of ${m.amount}. The amount is back in your withdrawable balance.`,
          `Reason: ${m.reason}`,
        ],
      };
    case 'article_approved':
      return {
        subject: `Published: ${m.title}`,
        lines: [`Hi ${m.name},`, `Your story “${m.title}” has been approved and is now live on MMS PLUS.`],
        cta: { label: 'View the story', href: m.link },
      };
    case 'article_rejected':
      return {
        subject: `Changes needed: ${m.title}`,
        lines: [`Hi ${m.name},`, `Your story “${m.title}” needs changes before it can be published.`, `Editor’s note: ${m.note}`],
        cta: { label: 'Edit the story', href: m.link },
      };
    case 'refund_resolved':
      return {
        subject: m.approved ? `Refund approved: ${m.title}` : `Refund request declined: ${m.title}`,
        lines: [
          `Hi ${m.name},`,
          m.approved
            ? `Your refund request for “${m.title}” was approved. ${m.credits} credits are back in your wallet.`
            : `Your refund request for “${m.title}” was declined.`,
          ...(m.note ? [`Note from our team: ${m.note}`] : []),
        ],
      };
  }
}

function toHtml(r: ReturnType<typeof render>, appUrl: string): string {
  const paras = r.lines.map((l) => `<p style="margin:0 0 14px;line-height:1.6">${esc(l)}</p>`).join('');
  const button = r.cta
    ? `<p style="margin:24px 0"><a href="${esc(r.cta.href)}" style="background:#0B1933;color:#F5D061;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">${esc(r.cta.label)}</a></p>
       <p style="font-size:12px;color:#6B7280">Or paste this link into your browser: ${esc(r.cta.href)}</p>`
    : '';
  const logo = `${appUrl.replace(/\/$/, '')}/brand/logo.png`;
  return `<!doctype html><html><body style="margin:0;padding:24px;background:#F4F1E9;font-family:Arial,sans-serif;color:#111827">
    <div style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #E5E0D5;border-radius:12px;overflow:hidden">
      <div style="background:#0B1933;padding:22px 28px;text-align:center">
        <img src="${esc(logo)}" width="132" height="104" alt="MMS PLUS" style="display:inline-block;border:0;color:#D4AF37;font:bold 18px Georgia,serif" />
      </div>
      <div style="padding:28px">${paras}${button}</div>
    </div></body></html>`;
}

function toText(r: ReturnType<typeof render>): string {
  return [...r.lines, ...(r.cta ? ['', `${r.cta.label}: ${r.cta.href}`] : [])].join('\n\n');
}

export function createEmailService(
  db: Db,
  opts: { apiKey: string | null; from: string; appUrl?: string },
  fetchImpl: typeof fetch = fetch
): EmailService {
  return {
    configured: Boolean(opts.apiKey),
    async send(to, message) {
      const rendered = render(message);
      let status: 'sent' | 'logged' | 'failed' = 'logged';
      let providerId: string | null = null;
      let error: string | null = null;

      if (opts.apiKey) {
        try {
          const res = await fetchImpl('https://api.resend.com/emails', {
            method: 'POST',
            headers: { Authorization: `Bearer ${opts.apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              from: opts.from,
              to: [to],
              subject: rendered.subject,
              html: toHtml(rendered, opts.appUrl ?? 'https://www.mmsplus.online'),
              text: toText(rendered),
            }),
            signal: AbortSignal.timeout(15_000),
          });
          const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
          if (res.ok) {
            status = 'sent';
            providerId = json.id ?? null;
          } else {
            status = 'failed';
            error = json.message ?? `HTTP ${res.status}`;
          }
        } catch (err) {
          status = 'failed';
          error = err instanceof Error ? err.message : String(err);
        }
      } else {
        console.log(`[email] (not sent: RESEND_API_KEY unset) to=${to} subject="${rendered.subject}"\n${toText(rendered)}\n`);
      }

      if (status === 'failed') console.error(`[email] failed to send "${rendered.subject}" to ${to}: ${error}`);

      await db.query(
        `INSERT INTO email_log (id, to_email, template, subject, status, provider_message_id, error)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [makeId('eml'), to, message.template, rendered.subject, status, providerId, error]
      );
    },
  };
}
