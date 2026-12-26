import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Alert, Button, Card, errorMessage, Page, Spinner } from '../components/ui.tsx';
import { api, type VerifyPaymentResult } from '../lib/api.ts';
import { naira } from '../lib/format.ts';
import { useSession } from '../lib/session.tsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';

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
      <Page narrow>
        <Alert tone="error">This page needs a payment reference. Open it from the link Paystack sends you back to.</Alert>
      </Page>
    );
  }
  if (!loading && !user) {
    return (
      <Page narrow>
        <Card className="p-6 text-center space-y-3">
          <p>Sign in to the account you paid with to see this payment.</p>
          <Button onClick={() => openAuth('login')}>Sign in</Button>
        </Card>
      </Page>
    );
  }

  return (
    <Page narrow>
      <Card className="p-6 sm:p-8 text-center">
        <div className="text-xs font-mono text-[#6B7280] dark:text-[#94A3B8]">{reference}</div>
        {error ? (
          <Alert tone="error" className="mt-4 text-left">{error}</Alert>
        ) : !result ? (
          <Spinner label="Confirming your payment with Paystack…" />
        ) : (
          <>
            <h1 className="mt-3 text-2xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">
              {result.status === 'verified' ? 'Payment confirmed' : result.status === 'pending' ? 'Waiting for your bank' : 'Payment not completed'}
            </h1>
            <p className="mt-2 text-sm text-[#4B5563] dark:text-[#94A3B8]">{result.message}</p>
            {result.status === 'verified' && (
              <p className="mt-3 font-mono text-lg">
                {result.payment.packageName}: {naira(result.payment.amountNaira)} · you now have <strong>{result.wallet.totalCredits}</strong> credits
              </p>
            )}
            {result.referralRewarded && (
              <Alert tone="success" className="mt-4 text-left">
                {result.referralRewarded.referrerName} got {result.referralRewarded.bonusCredits} bonus credits for inviting you.
              </Alert>
            )}
            {result.status === 'pending' && <Spinner label="Checking again every few seconds…" />}
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link to="/" className="inline-flex items-center rounded-lg px-4 py-2 text-sm font-semibold bg-[#0B1933] text-[#F5E6B8] dark:bg-[#D4AF37] dark:text-[#0B1933]">
                Start reading
              </Link>
              {(result.status === 'failed' || result.status === 'abandoned') && (
                <Button variant="gold" onClick={openBuyCredits}>
                  Try again
                </Button>
              )}
              <Link to="/wallet" className="inline-flex items-center rounded-lg px-4 py-2 text-sm font-semibold border border-[#D6CEBE] dark:border-[#24365A]">
                View wallet
              </Link>
            </div>
          </>
        )}
      </Card>
    </Page>
  );
}
