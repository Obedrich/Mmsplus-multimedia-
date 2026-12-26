import React, { useEffect, useState } from 'react';
import { CheckCircle2, Gift, RotateCcw, ShieldAlert } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatNaira } from '../lib/walletEngine.ts';
import {
  ARTICLE_CATEGORIES,
  type AdminOverviewData,
  type ArticleCategory,
  type UserProfile,
} from '../types/mms.ts';

interface AdminDashboardProps {
  user: UserProfile | null;
  onOpenAuth: () => void;
  onQuickSwitchAdmin: () => void;
  onSettingsChanged: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  onOpenAuth,
  onQuickSwitchAdmin,
  onSettingsChanged,
}) => {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'pricing' | 'wallets' | 'transactions' | 'fraud'>('pricing');

  // Pricing & referral bonus controls
  const [creditValueNaira, setCreditValueNaira] = useState<number>(10);
  const [referrerBonusCredits, setReferrerBonusCredits] = useState<number>(15);
  const [referredWelcomeCredits, setReferredWelcomeCredits] = useState<number>(10);
  const [categoryCredits, setCategoryCredits] = useState<Record<ArticleCategory, number>>({
    'Single story': 15,
    'Research/business intelligence': 30,
    'Special reports': 20,
    'Opinions': 15,
    'Conference papers': 50,
  });

  // New package form
  const [pkgName, setPkgName] = useState('');
  const [pkgPrice, setPkgPrice] = useState('3500');
  const [pkgCredits, setPkgCredits] = useState('350');
  const [pkgBonus, setPkgBonus] = useState('25');
  const [pkgDesc, setPkgDesc] = useState('');

  // Promo credit grant form
  const [promoUserId, setPromoUserId] = useState('');
  const [promoAmount, setPromoAmount] = useState('20');
  const [promoReason, setPromoReason] = useState('Editorial reader retention bonus');

  const loadOverview = () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    setError(null);
    api
      .getAdminOverview()
      .then((res) => {
        setData(res);
        setCreditValueNaira(res.settings.creditValueNaira);
        setCategoryCredits(res.settings.categoryCredits);
        setReferrerBonusCredits(res.settings.referrerBonusCredits ?? 15);
        setReferredWelcomeCredits(res.settings.referredWelcomeCredits ?? 10);
        if (!promoUserId && res.wallets.length > 0) {
          setPromoUserId(res.wallets[0].userId);
        }
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load admin governance console.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadOverview();
  }, [user?.id, user?.role]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16">
        <div className="max-w-xl mx-auto p-8 rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] text-center space-y-4">
          <h2 className="font-serif text-2xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">
            Admin Credit Governance Console
          </h2>
          <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
            Configure Naira-to-credit pricing, package tiers, category costs, promotional grants, refunds, fraud monitoring, and account controls.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onQuickSwitchAdmin}
              className="px-5 py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg cursor-pointer"
            >
              Switch to Demo Admin (Dr. Ngozi Adeyemi)
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2.5 text-sm font-medium text-[#0B1933] dark:text-[#E2E8F0] border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg cursor-pointer"
            >
              Sign In
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    try {
      await api.updateAdminSettings({
        creditValueNaira,
        categoryCredits,
        referrerBonusCredits,
        referredWelcomeCredits,
      });
      setFeedback('Credit conversion rate, referral bonuses, and category requirements updated live.');
      onSettingsChanged();
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings.');
    }
  };

  const handleCreatePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    try {
      await api.createPackage({
        name: pkgName,
        priceNaira: Number(pkgPrice),
        credits: Number(pkgCredits),
        bonusCredits: Number(pkgBonus),
        description: pkgDesc || 'Custom promotional credit bundle.',
      });
      setPkgName('');
      setPkgDesc('');
      setFeedback('New credit package published.');
      onSettingsChanged();
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create package.');
    }
  };

  const handleTogglePackage = async (id: string, currentlyActive: boolean) => {
    setFeedback(null);
    try {
      await api.updatePackage(id, { isActive: !currentlyActive });
      setFeedback(`Package ${currentlyActive ? 'disabled' : 'activated'}.`);
      onSettingsChanged();
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update package.');
    }
  };

  const handleGrantPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setError(null);
    try {
      const res = await api.grantBonusCredits({
        userId: promoUserId,
        credits: Number(promoAmount),
        reason: promoReason,
      });
      setFeedback(`Granted ${promoAmount} promotional bonus credits (Ref: ${res.reference}).`);
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to grant promotional credits.');
    }
  };

  const handleRefund = async (readingTxId: string) => {
    setFeedback(null);
    setError(null);
    try {
      const res = await api.refundUnlock({
        readingTxId,
        reason: 'Admin verified refund & credit restoration',
      });
      setFeedback(`Refunded ${readingTxId} and restored ${res.restoredCredits} credits to reader wallet.`);
      onSettingsChanged();
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process refund.');
    }
  };

  const handleToggleUserStatus = async (targetId: string, currentStatus: 'active' | 'suspended') => {
    setFeedback(null);
    setError(null);
    try {
      const next = currentStatus === 'active' ? 'suspended' : 'active';
      await api.updateUserStatus(targetId, next);
      setFeedback(`Account status updated to ${next}.`);
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update account status.');
    }
  };

  const handleResolveAlert = async (alertId: string) => {
    try {
      await api.resolveFraudAlert(alertId, 'resolved');
      setFeedback('Fraud alert marked as resolved.');
      loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update alert.');
    }
  };

  const k = data?.kpis;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
        <div>
          <div className="text-xs font-medium tracking-wider uppercase text-[#9A6B16] dark:text-[#F5D061]">
            Platform Administration · {user.name}
          </div>
          <h1 className="font-serif text-3xl font-bold text-[#0B1933] dark:text-[#F8FAFC] mt-1">
            Credit Governance, Pricing &amp; Audit Console
          </h1>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg bg-[#F0FDF4] dark:bg-[#0D2E23] border border-[#BBF7D0] dark:border-[#115E59] text-sm text-[#166534] dark:text-[#5EEAD4] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg bg-[#FEF2F2] dark:bg-[#2C1015] border border-[#FECACA] dark:border-[#7F1D1D] text-sm text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Financial Reporting KPIs */}
      {k && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
            <div className="h-1 bg-[#0B1933] dark:bg-[#D4AF37]" />
            <div className="p-5">
              <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">
                Credits Purchased / Consumed
              </div>
              <div className="font-mono text-2xl font-bold text-[#0B1933] dark:text-[#F8FAFC] mt-1 tabular-nums">
                {k.totalCreditsPurchased.toLocaleString()} / {k.totalCreditsConsumed.toLocaleString()}
              </div>
              <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1 tabular-nums">
                Promo: {k.totalPromoCreditsGranted.toLocaleString()} · Referrals: {k.totalReferrals} Invited / {k.rewardedReferrals} Rewarded
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
            <div className="h-1 bg-[#2563EB]" />
            <div className="p-5">
              <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Unused Wallet Liability</div>
              <div className="font-mono text-2xl font-bold text-[#1D4ED8] dark:text-[#60A5FA] mt-1 tabular-nums">
                {formatNaira(k.totalUnusedCreditValueNaira)}
              </div>
              <div className="text-xs font-mono text-[#6B7280] dark:text-[#94A3B8] mt-1 tabular-nums">
                {k.totalUnusedCredits.toLocaleString()} unused credits
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
            <div className="h-1 bg-[#0D9488]" />
            <div className="p-5">
              <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Unlocked Content Revenue</div>
              <div className="font-mono text-2xl font-bold text-[#0F766E] dark:text-[#2DD4BF] mt-1 tabular-nums">
                {formatNaira(k.totalUnlockedRevenueNaira)}
              </div>
              <div className="text-xs font-mono text-[#6B7280] dark:text-[#94A3B8] mt-1 tabular-nums">
                Creator 80%: {formatNaira(k.creatorEarningsNaira)} · MMS 20%: {formatNaira(k.platformCommissionNaira)}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
            <div className="h-1 bg-[#DC2626]" />
            <div className="p-5">
              <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Gateway Exceptions</div>
              <div className="font-mono text-lg xl:text-xl font-bold text-[#991B1B] dark:text-[#FCA5A5] mt-1 tabular-nums whitespace-nowrap">
                {k.failedPaymentsCount} Failed / {k.pendingPaymentsCount} Pending
              </div>
              <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1">
                Zero spendable credits granted
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin Section Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFECE4] dark:bg-[#0D182C] rounded-lg w-fit border border-transparent dark:border-[#1E2E4A]">
        {[
          { id: 'pricing' as const, label: 'Credit & Package Pricing' },
          { id: 'wallets' as const, label: 'Wallets, Bonus & Accounts' },
          { id: 'transactions' as const, label: 'Transactions, Unlocks & Refunds' },
          { id: 'fraud' as const, label: `Fraud Monitoring (${data?.fraudAlerts.length ?? 0})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === t.id
                ? 'bg-white dark:bg-[#162744] text-[#0B1933] dark:text-[#F8FAFC] shadow-xs'
                : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#0B1933] dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="p-8 text-center text-sm text-[#6B7280] dark:text-[#94A3B8]">
          Loading governance ledger...
        </div>
      ) : activeTab === 'pricing' && data ? (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Credit Value & Category Requirements */}
          <form
            onSubmit={handleSavePricing}
            className="lg:col-span-5 p-6 bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl space-y-4"
          >
            <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
              Live Credit Conversion &amp; Category Pricing
            </h2>
            <div>
              <label
                htmlFor="adm-credit-val"
                className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
              >
                1 Credit Point Value (₦)
              </label>
              <input
                id="adm-credit-val"
                type="number"
                min={1}
                max={1000}
                value={creditValueNaira}
                onChange={(e) => setCreditValueNaira(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
              />
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#E5E0D5] dark:border-[#1E2E4A]">
              <div className="text-xs font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Credits Required per Category
              </div>
              {ARTICLE_CATEGORIES.map((cat) => (
                <div key={cat} className="flex items-center justify-between gap-3">
                  <label htmlFor={`cat-${cat}`} className="text-xs text-[#374151] dark:text-[#CBD5E1]">
                    {cat}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={`cat-${cat}`}
                      type="number"
                      min={1}
                      max={500}
                      value={categoryCredits[cat] ?? 15}
                      onChange={(e) =>
                        setCategoryCredits((prev) => ({ ...prev, [cat]: Number(e.target.value) }))
                      }
                      className="w-20 px-2.5 py-1.5 text-xs font-mono text-right border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                    />
                    <span className="text-xs font-mono text-[#6B7280] dark:text-[#94A3B8] w-16 text-right tabular-nums">
                      {formatNaira((categoryCredits[cat] ?? 15) * creditValueNaira)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#E5E0D5] dark:border-[#1E2E4A]">
              <div className="text-xs font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Referral Program Bonus Credits
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="adm-ref-bonus"
                    className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    Referrer Bonus Credits
                  </label>
                  <input
                    id="adm-ref-bonus"
                    type="number"
                    min={0}
                    max={500}
                    value={referrerBonusCredits}
                    onChange={(e) => setReferrerBonusCredits(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="adm-ref-welcome"
                    className="block text-[11px] font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    Friend Welcome Credits
                  </label>
                  <input
                    id="adm-ref-welcome"
                    type="number"
                    min={0}
                    max={500}
                    value={referredWelcomeCredits}
                    onChange={(e) => setReferredWelcomeCredits(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg cursor-pointer"
            >
              Save Live Pricing &amp; Referral Rules
            </button>
          </form>

          {/* Package Management */}
          <div className="lg:col-span-7 space-y-6">
            <div className="bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
                <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                  Credit Packages
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                      <th className="py-3 px-4">Package</th>
                      <th className="py-3 px-4 text-right">Price</th>
                      <th className="py-3 px-4 text-right">Credits</th>
                      <th className="py-3 px-4 text-right">Promo Bonus</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                    {data.packages.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4 font-medium text-[#0B1933] dark:text-[#F8FAFC]">{p.name}</td>
                        <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                          {formatNaira(p.priceNaira)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                          {p.credits}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                          {p.bonusCredits}
                        </td>
                        <td className="py-3 px-4 text-xs">
                          <span
                            className={
                              p.isActive
                                ? 'text-[#166534] dark:text-[#34D399] font-semibold'
                                : 'text-[#6B7280] dark:text-[#94A3B8]'
                            }
                          >
                            {p.isActive ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleTogglePackage(p.id, p.isActive)}
                            className="text-xs font-semibold text-[#0B1933] dark:text-[#F5D061] hover:underline cursor-pointer"
                          >
                            {p.isActive ? 'Disable' : 'Enable'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <form
              onSubmit={handleCreatePackage}
              className="p-6 bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl space-y-4"
            >
              <h3 className="font-serif text-base font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Create New Credit Package
              </h3>
              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="pkg-name" className="block text-xs text-[#374151] dark:text-[#CBD5E1] mb-1">
                    Name
                  </label>
                  <input
                    id="pkg-name"
                    type="text"
                    required
                    value={pkgName}
                    onChange={(e) => setPkgName(e.target.value)}
                    placeholder="Corporate"
                    className="w-full px-3 py-2 text-xs border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#94A3B8]"
                  />
                </div>
                <div>
                  <label htmlFor="pkg-price" className="block text-xs text-[#374151] dark:text-[#CBD5E1] mb-1">
                    Price (₦)
                  </label>
                  <input
                    id="pkg-price"
                    type="number"
                    required
                    value={pkgPrice}
                    onChange={(e) => setPkgPrice(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label htmlFor="pkg-credits" className="block text-xs text-[#374151] dark:text-[#CBD5E1] mb-1">
                    Credits
                  </label>
                  <input
                    id="pkg-credits"
                    type="number"
                    required
                    value={pkgCredits}
                    onChange={(e) => setPkgCredits(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label htmlFor="pkg-bonus" className="block text-xs text-[#374151] dark:text-[#CBD5E1] mb-1">
                    Bonus Credits
                  </label>
                  <input
                    id="pkg-bonus"
                    type="number"
                    required
                    value={pkgBonus}
                    onChange={(e) => setPkgBonus(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={pkgDesc}
                  onChange={(e) => setPkgDesc(e.target.value)}
                  placeholder="Optional package description..."
                  className="flex-1 min-w-[200px] px-3 py-2 text-xs border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#94A3B8]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#0B1933] text-[#FAF8F3] dark:bg-[#D4AF37] dark:text-[#0B1933] rounded-lg cursor-pointer"
                >
                  Add Package
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : activeTab === 'wallets' && data ? (
        <div className="grid lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleGrantPromo}
            className="lg:col-span-4 p-6 bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl space-y-4 h-fit"
          >
            <div className="flex items-center gap-2 text-[#0B1933] dark:text-[#F8FAFC]">
              <Gift className="w-5 h-5 dark:text-[#F5D061]" />
              <h2 className="font-serif text-lg font-semibold">Grant Promotional Credits</h2>
            </div>
            <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] leading-relaxed">
              Promotional bonus credits are recorded in a separate ledger bucket so creator monetary payouts remain strictly reconciled.
            </p>
            <div>
              <label
                htmlFor="promo-user"
                className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
              >
                Recipient Account
              </label>
              <select
                id="promo-user"
                value={promoUserId}
                onChange={(e) => setPromoUserId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
              >
                {data.wallets.map((w) => (
                  <option key={w.userId} value={w.userId}>
                    {w.name} ({w.email}) — {w.totalCredits} cr
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="promo-amt"
                className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
              >
                Bonus Credits
              </label>
              <input
                id="promo-amt"
                type="number"
                min={1}
                max={5000}
                required
                value={promoAmount}
                onChange={(e) => setPromoAmount(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
              />
            </div>
            <div>
              <label
                htmlFor="promo-reason"
                className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
              >
                Campaign / Reason
              </label>
              <input
                id="promo-reason"
                type="text"
                required
                value={promoReason}
                onChange={(e) => setPromoReason(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] dark:bg-[#D4AF37] dark:text-[#0B1933] rounded-lg cursor-pointer"
            >
              Allocate Promotional Credits
            </button>
          </form>

          <div className="lg:col-span-8 bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A] flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Reader &amp; Creator Wallets &amp; Account Control
              </h2>
              <span className="text-xs font-mono text-[#6B7280] dark:text-[#94A3B8]">
                {data.wallets.length} accounts
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4 text-right">Purchased</th>
                    <th className="py-3 px-4 text-right">Promo</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                  {data.wallets.map((w) => (
                    <tr key={w.userId}>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#0B1933] dark:text-[#F8FAFC] text-xs">{w.name}</div>
                        <div className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">{w.email}</div>
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-[#4B5563] dark:text-[#CBD5E1]">{w.role}</td>
                      <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                        {w.purchasedCredits}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                        {w.promoCredits}
                      </td>
                      <td className="py-3 px-4 text-xs capitalize">
                        <span
                          className={
                            w.status === 'active'
                              ? 'text-[#166534] dark:text-[#34D399] font-semibold'
                              : 'text-[#991B1B] dark:text-[#F87171] font-semibold'
                          }
                        >
                          {w.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {w.userId !== user.id && (
                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(w.userId, w.status)}
                            className="text-xs font-semibold text-[#0B1933] dark:text-[#F5D061] hover:underline cursor-pointer"
                          >
                            {w.status === 'active' ? 'Suspend' : 'Restore'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeTab === 'transactions' && data ? (
        <div className="space-y-6">
          {/* Article Unlocks & Refunds */}
          <div className="bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
              <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Article Unlock Deductions &amp; Refunds
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                    <th className="py-3 px-4">Reading TX ID</th>
                    <th className="py-3 px-4">Reader</th>
                    <th className="py-3 px-4">Article</th>
                    <th className="py-3 px-4 text-right">Credits</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Refund</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                  {data.unlocks.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4 font-mono text-xs text-[#0B1933] dark:text-[#F8FAFC]">
                        {u.readingTxId}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#374151] dark:text-[#CBD5E1]">{u.readerName}</td>
                      <td className="py-3 px-4 text-xs text-[#0B1933] dark:text-[#F8FAFC] max-w-xs truncate">
                        {u.articleTitle}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                        {u.creditsCharged} ({formatNaira(u.monetaryValueNaira)})
                      </td>
                      <td className="py-3 px-4 text-xs capitalize">
                        <span
                          className={
                            u.status === 'unlocked'
                              ? 'text-[#166534] dark:text-[#34D399]'
                              : 'text-[#92400E] dark:text-[#FBBF24]'
                          }
                        >
                          {u.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {u.status === 'unlocked' ? (
                          <button
                            type="button"
                            onClick={() => handleRefund(u.readingTxId)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#991B1B] dark:text-[#FCA5A5] hover:underline cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Refund</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Restored</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Gateway Payment Transactions */}
          <div className="bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
              <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Payment Gateway Verification Log
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                    <th className="py-3 px-4">Transaction Ref</th>
                    <th className="py-3 px-4">Reader</th>
                    <th className="py-3 px-4">Package</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-mono text-xs text-[#0B1933] dark:text-[#F8FAFC]">
                        {p.transactionRef}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#374151] dark:text-[#CBD5E1]">{p.userName}</td>
                      <td className="py-3 px-4 text-xs text-[#374151] dark:text-[#CBD5E1]">
                        {p.packageName} ({p.creditsToGrant} cr)
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4B5563] dark:text-[#94A3B8]">{p.paymentMethod}</td>
                      <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                        {formatNaira(p.amountNaira)}
                      </td>
                      <td className="py-3 px-4 text-xs capitalize">
                        <span
                          className={
                            p.status === 'verified'
                              ? 'text-[#166534] dark:text-[#34D399] font-semibold'
                              : p.status === 'failed'
                              ? 'text-[#991B1B] dark:text-[#F87171] font-semibold'
                              : 'text-[#92400E] dark:text-[#FBBF24] font-semibold'
                          }
                        >
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : data ? (
        <div className="bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A] flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#991B1B] dark:text-[#FCA5A5]" />
            <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
              Fraud &amp; Anomaly Monitoring Alerts
            </h2>
          </div>
          {data.fraudAlerts.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#6B7280] dark:text-[#94A3B8]">
              No suspicious patterns detected.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                    <th className="py-3 px-4">Alert Type</th>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Severity</th>
                    <th className="py-3 px-4">Details</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                  {data.fraudAlerts.map((f) => (
                    <tr key={f.id}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                        {f.alertType}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#374151] dark:text-[#CBD5E1]">{f.userName}</td>
                      <td className="py-3 px-4 text-xs uppercase font-mono">
                        <span
                          className={
                            f.severity === 'high'
                              ? 'text-[#991B1B] dark:text-[#F87171] font-semibold'
                              : f.severity === 'medium'
                              ? 'text-[#92400E] dark:text-[#FBBF24] font-semibold'
                              : 'text-[#4B5563] dark:text-[#94A3B8]'
                          }
                        >
                          {f.severity}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4B5563] dark:text-[#CBD5E1]">{f.details}</td>
                      <td className="py-3 px-4 text-xs capitalize">
                        <span
                          className={
                            f.status === 'open'
                              ? 'text-[#991B1B] dark:text-[#F87171] font-semibold'
                              : 'text-[#166534] dark:text-[#34D399]'
                          }
                        >
                          {f.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {f.status === 'open' ? (
                          <button
                            type="button"
                            onClick={() => handleResolveAlert(f.id)}
                            className="text-xs font-semibold text-[#0B1933] dark:text-[#F5D061] hover:underline cursor-pointer"
                          >
                            Resolve
                          </button>
                        ) : (
                          <span className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Closed</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
};
