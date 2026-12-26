import { useEffect, useState } from 'react';
import { CreditCard, Landmark, ShieldCheck, Smartphone } from 'lucide-react';
import { api } from '../lib/api.ts';
import { naira } from '../lib/format.ts';
import { useSession } from '../lib/session.tsx';
import type { CreditPackage } from '../types/mms.ts';
import { Alert, Button, errorMessage, Modal, Spinner } from './ui.tsx';

const METHODS = [
  { id: 'any', label: 'Any method', icon: ShieldCheck },
  { id: 'card', label: 'Card', icon: CreditCard },
  { id: 'bank_transfer', label: 'Bank transfer', icon: Landmark },
  { id: 'ussd', label: 'USSD', icon: Smartphone },
];

/** Package picker that hands the reader to Paystack's secure checkout. */
export function BuyCreditsModal() {
  const { buyCreditsOpen, closeBuyCredits, settings, wallet } = useSession();
  const [packages, setPackages] = useState<CreditPackage[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [method, setMethod] = useState('any');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!buyCreditsOpen) return;
    setError(null);
    api
      .packages()
      .then((r) => {
        setPackages(r.packages);
        setSelected((s) => s ?? r.packages[1]?.id ?? r.packages[0]?.id ?? null);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [buyCreditsOpen]);

  const pay = async () => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const { authorizationUrl } = await api.initiatePayment(selected, method);
      // Paystack sends the reader back to /payments/callback?reference=… when done.
      window.location.assign(authorizationUrl);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  const pkg = packages?.find((p) => p.id === selected);

  return (
    <Modal open={buyCreditsOpen} onClose={closeBuyCredits} title="Buy reading credits" width="max-w-2xl">
      {settings && !settings.paymentsEnabled && (
        <Alert tone="warning" className="mb-4">
          Online payments are not switched on yet. Please check back soon.
        </Alert>
      )}
      {wallet && (
        <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] mb-4">
          You have <strong className="font-mono">{wallet.totalCredits}</strong> credits. One credit is worth {naira(wallet.creditValueNaira)}.
        </p>
      )}
      {!packages ? (
        error ? <Alert tone="error">{error}</Alert> : <Spinner />
      ) : (
        <>
          <div className="grid sm:grid-cols-2 gap-2.5" role="radiogroup" aria-label="Credit package">
            {packages.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={selected === p.id}
                onClick={() => setSelected(p.id)}
                className={`text-left rounded-xl border p-3.5 cursor-pointer ${
                  selected === p.id ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/40 bg-[#FEF9EC] dark:bg-[#D4AF37]/10' : 'border-[#E5E0D5] dark:border-[#1E2E4A] bg-white dark:bg-[#0E192E]'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-bold text-[#0B1933] dark:text-[#F8FAFC]">{p.name}</span>
                  <span className="font-mono font-bold">{naira(p.priceNaira)}</span>
                </div>
                <div className="mt-0.5 font-mono text-sm text-[#0F766E] dark:text-[#2DD4BF]">
                  {p.credits} credits{p.bonusCredits ? ` + ${p.bonusCredits} bonus` : ''}
                </div>
                <div className="mt-1 text-xs text-[#6B7280] dark:text-[#94A3B8]">{p.description}</div>
              </button>
            ))}
          </div>

          <div className="mt-5">
            <div className="text-xs font-semibold text-[#374151] dark:text-[#CBD5E1] mb-2">Pay with</div>
            <div className="flex flex-wrap gap-2">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMethod(m.id)}
                  aria-pressed={method === m.id}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                    method === m.id ? 'border-[#0B1933] bg-[#0B1933] text-[#F5E6B8] dark:border-[#D4AF37] dark:bg-[#D4AF37] dark:text-[#0B1933]' : 'border-[#D6CEBE] dark:border-[#24365A]'
                  }`}
                >
                  <m.icon className="w-3.5 h-3.5" /> {m.label}
                </button>
              ))}
            </div>
          </div>

          {error && <Alert tone="error" className="mt-4">{error}</Alert>}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] max-w-sm">
              You’ll finish paying on Paystack’s secure page. Credits are added as soon as Paystack confirms the payment.
            </p>
            <Button variant="gold" onClick={pay} loading={busy} disabled={!pkg || (settings ? !settings.paymentsEnabled : false)}>
              {pkg ? `Pay ${naira(pkg.priceNaira)}` : 'Choose a package'}
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
