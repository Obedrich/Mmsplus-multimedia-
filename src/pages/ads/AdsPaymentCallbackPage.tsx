import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { Alert, Button, buttonClass, errorMessage, Spinner } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { naira } from '../../lib/format.ts';
import { useSession } from '../../lib/session.tsx';
import { useDocumentTitle } from '../../lib/useDocumentTitle.ts';

type Result = Awaited<ReturnType<typeof api.ads.verifyPayment>>;

/**
 * Paystack sends advertisers back here after paying for a campaign or an ad-balance top-up.
 * The server confirms the payment with Paystack itself; the URL is never trusted.
 */
export function AdsPaymentCallbackPage() {
  useDocumentTitle('Ad payment');
  const [params] = useSearchParams();
  const reference = params.get('reference') ?? params.get('trxref') ?? '';
  const { user, loading, openAuth } = useSession();
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attempts = useRef(0);

  useEffect(() => {
    if (loading || !user || !reference) return;
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const check = async () => {
      attempts.current += 1;
      try {
        const r = await api.ads.verifyPayment(reference);
        if (cancelled) return;
        setResult(r);
        if (r.status === 'pending' && attempts.current < 12) timer = setTimeout(check, 5000);
      } catch (err) {
        if (cancelled) return;
        const data = (err as { data?: Partial<Result> }).data;
        if (data?.status) setResult(data as Result);
        else setError(errorMessage(err));
      }
    };
    check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [loading, user, reference]);

  const next = result?.campaignId ? `/ads/campaigns/${result.campaignId}` : '/ads?tab=billing';

  return (
    <div className="min-h-[70vh] grid place-items-center px-5 py-16">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-8 text-center shadow-sm">
        {!reference ? (
          <>
            <h1 className="text-[26px] font-medium text-ink">No payment to show</h1>
            <p className="mt-2 text-[15px] text-ink-2">Open this page from the link Paystack sends you back to, or see your payments under Billing.</p>
            <Link to="/ads?tab=billing" className={buttonClass('primary', 'lg', 'mt-7 w-full')}>
              Go to billing
            </Link>
          </>
        ) : !loading && !user ? (
          <>
            <h1 className="text-[26px] font-medium text-ink">Sign in to see this payment</h1>
            <p className="mt-2 text-[15px] text-ink-2">Use the account you paid with.</p>
            <Button size="lg" className="mt-7 w-full" onClick={() => openAuth('login')}>
              Sign in
            </Button>
          </>
        ) : error ? (
          <>
            <XCircle className="w-12 h-12 mx-auto text-negative" />
            <h1 className="mt-4 text-[24px] font-medium text-ink">We could not check this payment</h1>
            <Alert tone="error" className="mt-4 text-left">
              {error}
            </Alert>
            <Link to="/ads?tab=billing" className={buttonClass('secondary', 'lg', 'mt-6 w-full')}>
              Go to billing
            </Link>
          </>
        ) : !result || result.status === 'pending' ? (
          <>
            {result ? <Clock className="w-12 h-12 mx-auto text-caution" /> : <div className="flex justify-center"><Spinner /></div>}
            <h1 className="mt-4 text-[24px] font-medium text-ink">{result ? 'Waiting for your bank' : 'Confirming your payment…'}</h1>
            <p className="mt-2 text-[15px] text-ink-2">{result?.message ?? 'This takes a few seconds.'}</p>
            {result && (
              <Link to={next} className={buttonClass('secondary', 'lg', 'mt-7 w-full')}>
                Continue, we will update it
              </Link>
            )}
          </>
        ) : result.status === 'verified' ? (
          <>
            <CheckCircle2 className="w-12 h-12 mx-auto text-positive" />
            <h1 className="mt-4 text-[24px] font-medium text-ink">Payment received</h1>
            <p className="mt-2 text-[15px] text-ink-2">
              {naira(result.amountNaira)} {result.campaignId ? 'paid. Your campaign is with an editor for review.' : 'added to your ad balance.'}
            </p>
            <Link to={next} className={buttonClass('primary', 'lg', 'mt-7 w-full')}>
              {result.campaignId ? 'View campaign' : 'View billing'}
            </Link>
          </>
        ) : (
          <>
            <XCircle className="w-12 h-12 mx-auto text-negative" />
            <h1 className="mt-4 text-[24px] font-medium text-ink">Payment not completed</h1>
            <p className="mt-2 text-[15px] text-ink-2">{result.message || 'Nothing was charged. You can try again.'}</p>
            <Link to={next} className={buttonClass('primary', 'lg', 'mt-7 w-full')}>
              Back
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
