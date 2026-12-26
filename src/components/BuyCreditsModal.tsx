import React, { useEffect, useState } from 'react';
import { CheckCircle2, CreditCard, AlertTriangle, Clock, Gift, ShieldCheck, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatNaira } from '../lib/walletEngine.ts';
import type { CreditPackage, PaymentTransaction, WalletSummary } from '../types/mms.ts';

interface BuyCreditsModalProps {
  isOpen: boolean;
  onClose: () => void;
  packages: CreditPackage[];
  creditValueNaira: number;
  wallet: WalletSummary | null;
  onWalletUpdated: (wallet: WalletSummary) => void;
  onNeedAuth: () => void;
}

const PAYMENT_METHODS = ['Card (Paystack)', 'Bank Transfer (NIP)', 'USSD / Mobile Wallet'];

export const BuyCreditsModal: React.FC<BuyCreditsModalProps> = ({
  isOpen,
  onClose,
  packages,
  creditValueNaira,
  wallet,
  onWalletUpdated,
  onNeedAuth,
}) => {
  const [selectedPkgId, setSelectedPkgId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [step, setStep] = useState<'select' | 'gateway' | 'receipt'>('select');
  const [pendingTx, setPendingTx] = useState<{
    transactionRef: string;
    packageName: string;
    amountNaira: number;
    creditsToGrant: number;
    bonusCreditsToGrant: number;
    paymentMethod: string;
  } | null>(null);
  const [verifiedPayment, setVerifiedPayment] = useState<PaymentTransaction | null>(null);
  const [referralRewarded, setReferralRewarded] = useState<{
    referrerName: string;
    bonusCredits: number;
  } | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && packages.length > 0 && !selectedPkgId) {
      setSelectedPkgId(packages[1]?.id ?? packages[0].id);
    }
  }, [isOpen, packages, selectedPkgId]);

  if (!isOpen) return null;

  const selectedPkg = packages.find((p) => p.id === selectedPkgId) ?? packages[0];

  const resetModal = () => {
    setStep('select');
    setPendingTx(null);
    setVerifiedPayment(null);
    setReferralRewarded(null);
    setStatusMessage(null);
  };

  const handleClose = () => {
    resetModal();
    onClose();
  };

  const handleProceedToGateway = async () => {
    if (!wallet) {
      handleClose();
      onNeedAuth();
      return;
    }
    if (!selectedPkg) return;
    setLoading(true);
    setStatusMessage(null);
    try {
      const res = await api.initiatePayment(selectedPkg.id, paymentMethod);
      setPendingTx({
        transactionRef: res.payment.transactionRef,
        packageName: res.payment.packageName,
        amountNaira: res.payment.amountNaira,
        creditsToGrant: res.payment.creditsToGrant,
        bonusCreditsToGrant: res.payment.bonusCreditsToGrant,
        paymentMethod: res.payment.paymentMethod,
      });
      setStep('gateway');
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to initiate payment.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyGateway = async (outcome: 'verified' | 'failed' | 'pending') => {
    if (!pendingTx) return;
    setLoading(true);
    setStatusMessage(null);
    try {
      const res = await api.verifyPayment(pendingTx.transactionRef, outcome);
      onWalletUpdated(res.wallet);
      if (res.status === 'verified') {
        setVerifiedPayment(res.payment ?? null);
        setReferralRewarded(res.referralRewarded ?? null);
        setStatusMessage({
          type: res.alreadyVerified ? 'warning' : 'success',
          text: res.message ?? 'Credits verified and allocated.',
        });
        setStep('receipt');
      } else {
        setStatusMessage({
          type: 'warning',
          text: res.message ?? 'Payment is pending confirmation. No credits added yet.',
        });
      }
    } catch (err: unknown) {
      const errObj = err as { data?: { wallet?: WalletSummary }; message?: string };
      if (errObj.data?.wallet) {
        onWalletUpdated(errObj.data.wallet);
      }
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gateway verification failed.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleTestDuplicateCallback = async () => {
    if (!pendingTx) return;
    setLoading(true);
    try {
      const res = await api.verifyPayment(pendingTx.transactionRef, 'verified');
      onWalletUpdated(res.wallet);
      setStatusMessage({
        type: 'warning',
        text: res.message ?? 'Duplicate callback blocked.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Replay check error.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1933]/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="buy-credits-title"
    >
      <div className="bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl max-w-3xl w-full shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#0B1933] via-[#13294B] to-[#0F766E] text-[#FAF8F3] shrink-0">
          <div>
            <h2 id="buy-credits-title" className="font-serif text-xl font-semibold">
              Top Up Reading Credits
            </h2>
            <p className="text-xs text-[#D6CEBE] mt-0.5 tabular-nums">
              1 Credit Point = {formatNaira(creditValueNaira)} · Purchased credits never expire
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close credit purchase modal"
            className="p-2 text-[#D6CEBE] hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {wallet && (
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
              <div>
                <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Current Wallet Balance</div>
                <div className="font-mono text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC] tabular-nums">
                  {wallet.totalCredits.toLocaleString()} Credits · {formatNaira(wallet.monetaryEquivalentNaira)}
                </div>
              </div>
              <div className="text-xs text-[#4B5563] dark:text-[#94A3B8] font-mono tabular-nums">
                Purchased: {wallet.purchasedCredits} · Promo Bonus: {wallet.promoCredits}
              </div>
            </div>
          )}

          {statusMessage && (
            <div
              className={`p-3.5 rounded-lg border text-sm flex items-start gap-2.5 ${
                statusMessage.type === 'success'
                  ? 'bg-[#F0FDF4] dark:bg-[#0D2E23] border-[#BBF7D0] dark:border-[#115E59] text-[#166534] dark:text-[#5EEAD4]'
                  : statusMessage.type === 'warning'
                  ? 'bg-[#FFFBEB] dark:bg-[#2A1D08] border-[#FDE68A] dark:border-[#78350F] text-[#92400E] dark:text-[#FCD34D]'
                  : 'bg-[#FEF2F2] dark:bg-[#2C1015] border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]'
              }`}
            >
              {statusMessage.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : statusMessage.type === 'warning' ? (
                <Clock className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {step === 'select' && (
            <>
              <div>
                <h3 className="text-sm font-semibold text-[#0B1933] dark:text-[#F8FAFC] mb-3">
                  1. Select Credit Package
                </h3>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {packages.map((pkg) => {
                    const isSelected = selectedPkg?.id === pkg.id;
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => setSelectedPkgId(pkg.id)}
                        className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[#0B1933] bg-[#FAF8F3] ring-1 ring-[#0B1933] dark:border-[#D4AF37] dark:bg-[#13223C] dark:ring-[#D4AF37]'
                            : 'border-[#E5E0D5] dark:border-[#1E2E4A] bg-white dark:bg-[#091326] hover:border-[#B8860B] dark:hover:border-[#D4AF37]/60'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-serif text-base font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                            {pkg.name}
                          </span>
                          <span className="font-mono text-sm font-semibold text-[#9A6B16] dark:text-[#F5D061] tabular-nums">
                            {formatNaira(pkg.priceNaira)}
                          </span>
                        </div>
                        <div className="mt-2 font-mono text-xl font-bold text-[#0B1933] dark:text-[#F8FAFC] tabular-nums">
                          {pkg.credits.toLocaleString()} Credits
                        </div>
                        {pkg.bonusCredits > 0 && (
                          <div className="text-xs font-medium text-[#166534] dark:text-[#34D399] mt-0.5 tabular-nums">
                            +{pkg.bonusCredits} promotional bonus credits
                          </div>
                        )}
                        <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-2 leading-relaxed">
                          {pkg.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#0B1933] dark:text-[#F8FAFC] mb-3">
                  2. Choose Payment Method
                </h3>
                <div className="grid sm:grid-cols-3 gap-3">
                  {PAYMENT_METHODS.map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`p-3 rounded-lg border text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer ${
                        paymentMethod === method
                          ? 'border-[#0B1933] bg-[#FAF8F3] text-[#0B1933] dark:border-[#D4AF37] dark:bg-[#13223C] dark:text-[#F8FAFC]'
                          : 'border-[#E5E0D5] dark:border-[#1E2E4A] text-[#4B5563] dark:text-[#CBD5E1] hover:border-[#0B1933]/40 dark:hover:border-[#334E7B]'
                      }`}
                    >
                      <CreditCard className="w-4 h-4 shrink-0" />
                      <span className="truncate">{method}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#E5E0D5] dark:border-[#1E2E4A]">
                <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                  Credits are credited immediately only after backend payment verification.
                </div>
                <button
                  type="button"
                  disabled={loading || !selectedPkg}
                  onClick={handleProceedToGateway}
                  className="px-5 py-2.5 text-sm font-semibold text-[#FAF8F3] bg-[#0B1933] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  {loading
                    ? 'Initiating...'
                    : `Continue to Pay ${selectedPkg ? formatNaira(selectedPkg.priceNaira) : ''}`}
                </button>
              </div>
            </>
          )}

          {step === 'gateway' && pendingTx && (
            <div className="space-y-5">
              <div className="p-5 rounded-xl border border-[#E5E0D5] dark:border-[#1E2E4A] bg-[#FAF8F3] dark:bg-[#091326] space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">
                    Transaction Reference
                  </span>
                  <span className="font-mono text-xs font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                    {pendingTx.transactionRef}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Package</span>
                  <span className="text-sm font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                    {pendingTx.packageName} ({pendingTx.creditsToGrant} Credits
                    {pendingTx.bonusCreditsToGrant > 0 ? ` + ${pendingTx.bonusCreditsToGrant} Promo` : ''})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Method</span>
                  <span className="text-sm text-[#111827] dark:text-[#E2E8F0]">{pendingTx.paymentMethod}</span>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#E5E0D5] dark:border-[#1E2E4A]">
                  <span className="text-sm font-semibold text-[#0B1933] dark:text-[#F8FAFC]">Total Payable</span>
                  <span className="font-mono text-xl font-bold text-[#0B1933] dark:text-[#F5D061] tabular-nums">
                    {formatNaira(pendingTx.amountNaira)}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs text-[#4B5563] dark:text-[#94A3B8]">
                  Backend payment verification ensures failed or pending settlements never generate spendable credits:
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleVerifyGateway('verified')}
                    className="px-5 py-2.5 text-sm font-semibold text-[#FAF8F3] bg-[#0B1933] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg transition-colors cursor-pointer"
                  >
                    {loading ? 'Verifying...' : 'Confirm & Verify Payment'}
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleVerifyGateway('pending')}
                    className="px-4 py-2.5 text-xs font-medium text-[#92400E] dark:text-[#FCD34D] bg-[#FFFBEB] dark:bg-[#2A1D08] border border-[#FDE68A] dark:border-[#78350F] hover:bg-[#FEF3C7] dark:hover:bg-[#3A280B] rounded-lg transition-colors cursor-pointer"
                  >
                    Simulate Pending Status
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleVerifyGateway('failed')}
                    className="px-4 py-2.5 text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2C1015] border border-[#FECACA] dark:border-[#7F1D1D] hover:bg-[#FEE2E2] dark:hover:bg-[#3B151B] rounded-lg transition-colors cursor-pointer"
                  >
                    Simulate Failed Payment
                  </button>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={resetModal}
                  className="text-xs font-medium text-[#4B5563] dark:text-[#94A3B8] hover:text-[#0B1933] dark:hover:text-white underline cursor-pointer"
                >
                  Change package or payment method
                </button>
              </div>
            </div>
          )}

          {step === 'receipt' && pendingTx && (
            <div className="space-y-5">
              <div className="p-5 rounded-xl border border-[#BBF7D0] dark:border-[#115E59] bg-[#F0FDF4]/60 dark:bg-[#0D2E23] space-y-2.5">
                <div className="flex items-center gap-2 text-[#166534] dark:text-[#5EEAD4] font-semibold text-sm">
                  <ShieldCheck className="w-5 h-5" />
                  <span>Payment Verified &amp; Wallet Credited</span>
                </div>
                <div className="grid sm:grid-cols-2 gap-3 pt-2 text-xs">
                  <div>
                    <span className="text-[#6B7280] dark:text-[#94A3B8] block">Transaction Reference</span>
                    <span className="font-mono font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                      {pendingTx.transactionRef}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B7280] dark:text-[#94A3B8] block">Gateway Reference</span>
                    <span className="font-mono font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                      {verifiedPayment?.gatewayReference ?? 'Verified'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B7280] dark:text-[#94A3B8] block">Credits Added</span>
                    <span className="font-mono font-semibold text-[#0B1933] dark:text-[#F5D061] tabular-nums">
                      +{pendingTx.creditsToGrant + pendingTx.bonusCreditsToGrant} Credits
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6B7280] dark:text-[#94A3B8] block">Amount Paid</span>
                    <span className="font-mono font-semibold text-[#0B1933] dark:text-[#F8FAFC] tabular-nums">
                      {formatNaira(pendingTx.amountNaira)}
                    </span>
                  </div>
                </div>
              </div>

              {referralRewarded && (
                <div
                  data-testid="referral-rewarded-banner"
                  className="p-4 rounded-xl border border-[#F5D061] dark:border-[#9A6B16] bg-[#FEF9EC] dark:bg-[#231906] text-xs text-[#0B1933] dark:text-[#F8FAFC] flex items-start gap-2.5"
                >
                  <Gift className="w-4 h-4 text-[#B45309] dark:text-[#F5D061] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold">Referral Bonus Unlocked:</span>{' '}
                    {referralRewarded.referrerName} just received{' '}
                    <span className="font-mono font-bold text-[#0F766E] dark:text-[#2DD4BF]">
                      +{referralRewarded.bonusCredits} bonus credits
                    </span>{' '}
                    for inviting you to MMS PLUS.
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E0D5] dark:border-[#1E2E4A]">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleTestDuplicateCallback}
                  className="px-3.5 py-2 text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1] border border-[#D6CEBE] dark:border-[#253A5E] hover:border-[#0B1933] dark:hover:border-[#D4AF37] rounded-lg transition-colors cursor-pointer"
                >
                  Test Duplicate Callback Guard
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={resetModal}
                    className="px-4 py-2 text-xs font-medium text-[#0B1933] dark:text-[#E2E8F0] border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg hover:bg-[#FAF8F3] dark:hover:bg-[#13223C] cursor-pointer"
                  >
                    Buy Another Package
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    className="px-5 py-2 text-sm font-semibold text-[#FAF8F3] bg-[#0B1933] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg cursor-pointer"
                  >
                    Continue Reading
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
