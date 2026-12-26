import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CheckCircle2, Clock3, XCircle } from 'lucide-react';
import { CenteredShell } from '../components/CenteredShell.tsx';
import { Alert, Button, buttonClass, errorMessage } from '../components/ui.tsx';
import { api, type VerifyPaymentResult } from '../lib/api.ts';
import { dateTime, naira } from '../lib/format.ts';
import { useSession } from '../lib/session.tsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';

const HEAD = {
  verified: { Icon: CheckCircle2, tone: 'bg-positive-soft text-positive', title: 'Payment confirmed', eyebrow: 'Receipt' },
  pending: { Icon: Clock3, tone: 'bg-caution-soft text-caution', title: 'Waiting for your bank', eyebrow: 'In progress' },
  failed: { Icon: XCircle, tone: 'bg-negative-soft text-negative', title: 'Payment not completed', eyebrow: 'No charge made' },
  abandoned: { Icon: XCircle, tone: 'bg-negative-soft text-negative', title: 'Payment not completed', eyebrow: 'No charge made' },
} as const;

/**
 * Paystack sends the reader here after checkout (?reference=…&trxref=…).
 * We ask our server to confirm with Paystack; it never trusts the URL alone.
 */
export function PaymentCallbackPage() {
  useDocumentTitle('Payment');
  const [params] = useSearchParams();
  const reference = params.get('reference') ?? params.get('trxref') ?? '';
  const { user, loading, setWallet, openAuth, openBuyCredits } = useSession();
  const [result, setResult] = useState<VerifyPaymentResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attempts = useRef(0);

  useEffect(() => {
    if (loading || !user || !reference) return;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const check = async () => {
      attempts.current += 1;
      try {
        const r = await api.verifyPayment(reference);
        if (cancelled) return;
        setResult(r);
        setWallet(r.wallet);
        // Bank transfers can take a minute: keep checking for a while.
        if (r.status === 'pending' && attempts.current < 12) timer = setTimeout(check, 5000);
      } catch (err) {
        if (cancelled) return;
        const data = (err as { data?: Partial<VerifyPaymentResult> }).data;
        if (data?.status) {
          setResult(data as VerifyPaymentResult);
          if (data.wallet) setWallet(data.wallet);
        } else setError(errorMessage(err));
      }
    };
    check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [loading, user, reference, setWallet]);

  if (!reference) {
    return (
      <CenteredShell>
        <h1 className="text-[26px] font-medium text-ink">No payment to show</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">This page needs a payment reference. Open it from the link Paystack sends you back to, or check your payments in your wallet.</p>
        <Link to="/wallet" className={buttonClass('primary', 'lg', 'mt-7 w-full')}>
          Go to my wallet
        </Link>
      </CenteredShell>
    );
  }
  if (!loading && !user) {
    return (
      <CenteredShell>
        <h1 className="text-[26px] font-medium text-ink">Sign in to see this payment</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-2">Use the account you paid with. We'll confirm the payment and add the credits as soon as you're in.</p>
        <Button size="lg" className="mt-7 w-full" onClick={() => openAuth('login')}>
          Sign in
        </Button>
      </CenteredShell>
    );
  }

  if (error) {
    return (
      <CenteredShell>
        <h1 className="text-[26px] font-medium text-ink">We couldn't check this payment</h1>
        <Alert tone="error" className="mt-5">
          {error}
        </Alert>
        <p className="mt-4 text-sm text-ink-3">
          Reference <span className="font-mono text-ink-2">{reference}</span>. If money left your account, keep this reference: the payment will show in your wallet once Paystack confirms it.
        </p>
        <Link to="/wallet" className={buttonClass('secondary', 'md', 'mt-6')}>
          View wallet
        </Link>
      </CenteredShell>
    );
  }

  if (!result) {
    return (
      <CenteredShell>
        <div className="text-center py-4" role="status">
          <span className="relative inline-flex w-14 h-14">
            <span className="absolute inset-0 rounded-full bg-brass/30 animate-ping-slow" />
            <span className="relative inline-flex w-14 h-14 rounded-full bg-brass-soft items-center justify-center">
              <span className="w-3 h-3 rounded-full bg-brass" />
            </span>
          </span>
          <h1 className="mt-6 text-[26px] font-medium text-ink">Confirming with Paystack…</h1>
          <p className="mt-2 text-sm text-ink-3">Please don't close this page. It usually takes a few seconds.</p>
          <p className="mt-5 font-mono text-xs text-ink-4">{reference}</p>
        </div>
      </CenteredShell>
    );
  }

  const head = HEAD[result.status] ?? HEAD.failed;
  const p = result.payment;
  const bonus = p.bonusCreditsToGrant ?? 0;

  return (
    <CenteredShell width="max-w-[480px]" plain>
      <div className="animate-fade-up drop-shadow-[0_30px_40px_rgb(11_25_51/0.16)]">
        <div className="rounded-t-2xl bg-surface border border-b-0 border-line px-7 sm:px-9 pt-8 pb-6 text-center">
          <span className={`inline-flex items-center justify-center w-14 h-14 rounded-full ${head.tone}`}>
            <head.Icon className="w-7 h-7" aria-hidden="true" />
          </span>
          <div className="mt-5 eyebrow text-ink-3">{head.eyebrow}</div>
          <h1 className="mt-1.5 text-[30px] leading-tight font-medium text-ink">{head.title}</h1>
          <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{result.message}</p>
          {result.status === 'pending' && (
            <p className="mt-3 inline-flex items-center gap-2 text-[13px] text-caution">
              <span className="w-1.5 h-1.5 rounded-full bg-caution animate-pulse" /> Checking again every few seconds
            </p>
          )}
        </div>

        {/* perforation */}
        <div className="relative h-5 bg-surface border-x border-line" aria-hidden="true">
          <span className="absolute -left-2.5 top-0 w-5 h-5 rounded-full bg-canvas border border-line" />
          <span className="absolute -right-2.5 top-0 w-5 h-5 rounded-full bg-canvas border border-line" />
          <span className="absolute left-5 right-5 top-1/2 border-t-2 border-dashed border-line" />
        </div>

        <div className="rounded-b-2xl bg-surface border border-t-0 border-line px-7 sm:px-9 pt-4 pb-8">
          <dl className="text-sm divide-y divide-line">
            <Row label="Package" value={p.packageName ?? 'Credit package'} />
            <Row label="Amount" value={<span className="font-mono">{naira(p.amountNaira)}</span>} />
            <Row
              label={result.status === 'verified' ? 'Credits added' : 'Credits on confirmation'}
              value={
                <span className="font-mono">
                  +{p.creditsToGrant}
                  {bonus > 0 && <span className="text-brass-ink"> +{bonus} bonus</span>}
                </span>
              }
            />
            {p.gatewayChannel && <Row label="Paid by" value={<span className="capitalize">{p.gatewayChannel.replace(/_/g, ' ')}</span>} />}
            <Row label="Date" value={dateTime(p.verifiedAt ?? p.createdAt)} />
            <Row label="Reference" value={<span className="font-mono text-xs break-all">{p.transactionRef}</span>} />
          </dl>

          {result.status === 'verified' && (
            <div className="mt-5 rounded-lg bg-midnight text-paper px-5 py-4 flex items-center justify-between">
              <span className="text-[13px] text-mist">{result.alreadyVerified ? 'Current balance' : 'New balance'}</span>
              <span>
                <span className="font-serif text-[30px] leading-none tabular-nums">{result.wallet.totalCredits}</span>
                <span className="ml-1.5 text-sm text-mist">credits</span>
              </span>
            </div>
          )}

          {result.referralRewarded && (
            <Alert tone="success" className="mt-4">
              {result.referralRewarded.referrerName} got {result.referralRewarded.bonusCredits} bonus credits for inviting you.
            </Alert>
          )}

          <div className="mt-6 grid gap-2">
            {result.status === 'failed' || result.status === 'abandoned' ? (
              <Button variant="gold" size="lg" onClick={openBuyCredits}>
                Try again
              </Button>
            ) : (
              <Link to="/" className={buttonClass('primary', 'lg')}>
                Start reading
              </Link>
            )}
            <Link to="/wallet" className={buttonClass('ghost', 'md')}>
              View wallet
            </Link>
          </div>
        </div>
      </div>
    </CenteredShell>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 py-3">
      <dt className="text-ink-3 shrink-0">{label}</dt>
      <dd className="text-ink text-right min-w-0">{value}</dd>
    </div>
  );
}
