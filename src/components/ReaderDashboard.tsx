import React, { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, FileText, Receipt, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatNaira, getAccountRoleDisplay } from '../lib/walletEngine.ts';
import type {
  CreditLedgerEntry,
  CreditTransaction,
  PaymentTransaction,
  UnlockedArticleRecord,
  UserProfile,
  WalletSummary,
} from '../types/mms.ts';

interface ReaderDashboardProps {
  user: UserProfile | null;
  wallet: WalletSummary | null;
  onWalletUpdated: (wallet: WalletSummary) => void;
  onOpenBuyCredits: () => void;
  onOpenAuth: () => void;
  onSelectArticle: (articleId: string) => void;
  refreshTrigger: number;
}

export const ReaderDashboard: React.FC<ReaderDashboardProps> = ({
  user,
  wallet,
  onWalletUpdated,
  onOpenBuyCredits,
  onOpenAuth,
  onSelectArticle,
  refreshTrigger,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [purchases, setPurchases] = useState<CreditTransaction[]>([]);
  const [paymentHistory, setPaymentHistory] = useState<PaymentTransaction[]>([]);
  const [unlocks, setUnlocks] = useState<UnlockedArticleRecord[]>([]);
  const [ledger, setLedger] = useState<CreditLedgerEntry[]>([]);
  const [activeTab, setActiveTab] = useState<'unlocked' | 'purchases' | 'usage' | 'receipts'>('unlocked');
  const [selectedReceipt, setSelectedReceipt] = useState<{
    title: string;
    ref: string;
    date: string;
    amount: string;
    credits: string;
    method: string;
    status: string;
  } | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .getReaderDashboard()
      .then((res) => {
        if (cancelled) return;
        onWalletUpdated(res.wallet);
        setPurchases(res.purchases);
        setPaymentHistory(res.paymentHistory);
        setUnlocks(res.unlocks);
        setLedger(res.ledger);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load wallet dashboard.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user?.id, refreshTrigger]);

  if (!user || !wallet) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16">
        <div className="max-w-xl mx-auto p-8 rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] text-center space-y-4">
          <div className="inline-flex px-3 py-1 rounded-md text-xs font-semibold bg-[#F0FDFA] dark:bg-[#0D9488]/20 text-[#0F766E] dark:text-[#5EEAD4] border border-[#99F6E4] dark:border-[#14B8A6]/40">
            Reader Account Workspace
          </div>
          <h2 className="font-serif text-2xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">
            Reader Account &amp; Credit Wallet
          </h2>
          <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
            Sign in or register a Reader Account to manage your prepaid credit balance, unlocked articles, reading history, and transaction receipts.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg cursor-pointer"
          >
            Sign In / Create Reader Account
          </button>
        </div>
      </div>
    );
  }

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString('en-NG', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const activeUnlocks = unlocks.filter((u) => u.status === 'unlocked');

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-8 pb-16">
      {/* Wallet Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-[#0F766E] dark:text-[#2DD4BF]">
            <span>
              {user.role === 'reader'
                ? 'Reader Account · Prepaid Wallet'
                : `${getAccountRoleDisplay(user.role).accountLabel} · Reading Wallet`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#9A6B16] dark:text-[#F5D061]">{user.name}</span>
          </div>
          <h1 className="font-serif text-3xl font-bold text-[#0B1933] dark:text-[#F8FAFC] mt-1">
            Prepaid Reading Balance &amp; Ledger
          </h1>
        </div>
        <button
          type="button"
          onClick={onOpenBuyCredits}
          className="px-5 py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          Buy Credits
        </button>
      </div>

      {/* Low / Exhausted Balance Warning */}
      {(wallet.isExhausted || wallet.isLowBalance) && (
        <div
          role="status"
          className={`p-5 rounded-xl border flex flex-wrap items-center justify-between gap-4 ${
            wallet.isExhausted
              ? 'bg-[#0B1933] dark:bg-[#112240] text-[#FAF8F3] border-[#D4AF37]/50'
              : 'bg-[#FFFBEB] dark:bg-[#2A1D08] text-[#92400E] dark:text-[#FCD34D] border-[#FDE68A] dark:border-[#78350F]'
          }`}
        >
          <div className="flex items-start gap-3 max-w-2xl">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold text-sm">
                {wallet.isExhausted
                  ? 'Low balance · 0 Credits — Your reading credits have been exhausted.'
                  : `Low balance notice · ${wallet.totalCredits} Credits remaining`}
              </div>
              <p
                className={`text-xs ${
                  wallet.isExhausted
                    ? 'text-[#D6CEBE]'
                    : 'text-[#92400E] dark:text-[#FDE68A]'
                }`}
              >
                {wallet.isExhausted
                  ? 'You need to purchase more credits to continue unlocking premium articles. You can continue browsing free previews.'
                  : 'Top up soon so you can continue unlocking Research Reports (30 Credits) and Conference Papers (50 Credits) uninterrupted.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenBuyCredits}
            className="px-4 py-2 text-xs font-semibold bg-[#D4AF37] text-[#0B1933] hover:bg-[#E5C158] rounded-lg whitespace-nowrap cursor-pointer"
          >
            BUY MORE CREDITS
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-lg bg-[#FEF2F2] dark:bg-[#2C1015] border border-[#FECACA] dark:border-[#7F1D1D] text-sm text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
          <div className="h-1 bg-[#0B1933] dark:bg-[#D4AF37]" />
          <div className="p-5">
            <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Available Credits</div>
            <div className="font-mono text-2xl font-bold text-[#0B1933] dark:text-[#F8FAFC] mt-1 tabular-nums">
              {wallet.totalCredits.toLocaleString()}
            </div>
            <div className="text-xs font-mono text-[#9A6B16] dark:text-[#F5D061] mt-1 tabular-nums">
              Value: {formatNaira(wallet.monetaryEquivalentNaira)}
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
          <div className="h-1 bg-[#0D9488]" />
          <div className="p-5">
            <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Purchased Credits</div>
            <div className="font-mono text-2xl font-bold text-[#0F766E] dark:text-[#2DD4BF] mt-1 tabular-nums">
              {wallet.purchasedCredits.toLocaleString()}
            </div>
            <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1">Non-expiring prepaid balance</div>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
          <div className="h-1 bg-[#2563EB]" />
          <div className="p-5">
            <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">
              Promotional &amp; Referral Credits
            </div>
            <div className="font-mono text-2xl font-bold text-[#1D4ED8] dark:text-[#60A5FA] mt-1 tabular-nums">
              {wallet.promoCredits.toLocaleString()}
            </div>
            <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1">Tracked separately from cash</div>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
          <div className="h-1 bg-[#D97706]" />
          <div className="p-5">
            <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Unlocked Articles</div>
            <div className="font-mono text-2xl font-bold text-[#B45309] dark:text-[#FBBF24] mt-1 tabular-nums">
              {activeUnlocks.length}
            </div>
            <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1">Permanent reading access</div>
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFECE4] dark:bg-[#0D182C] rounded-lg w-fit border border-transparent dark:border-[#1E2E4A]">
        {[
          { id: 'unlocked' as const, label: `Unlocked & Reading History (${unlocks.length})` },
          { id: 'purchases' as const, label: `Credit Purchases (${purchases.length})` },
          { id: 'usage' as const, label: `Audit Ledger (${ledger.length})` },
          { id: 'receipts' as const, label: `Payment Receipts (${paymentHistory.length})` },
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

      {/* Tab Panels */}
      <div className="bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#6B7280] dark:text-[#94A3B8]">
            Refreshing wallet ledger...
          </div>
        ) : activeTab === 'unlocked' ? (
          unlocks.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                No unlocked articles yet
              </p>
              <p className="text-sm text-[#6B7280] dark:text-[#94A3B8]">
                Browse Publications and unlock a story to build your reading archive.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                    <th className="py-3 px-4">Article</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Reading TX ID</th>
                    <th className="py-3 px-4 text-right">Credits</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                  {unlocks.map((u) => (
                    <tr key={u.id} className="hover:bg-[#FAF8F3]/60 dark:hover:bg-[#13223C]/50">
                      <td className="py-3.5 px-4 font-medium text-[#0B1933] dark:text-[#F8FAFC]">
                        <div>{u.articleTitle}</div>
                        <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                          {u.authorName} · {formatDate(u.unlockedAt)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#4B5563] dark:text-[#CBD5E1]">{u.category}</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#374151] dark:text-[#CBD5E1]">
                        {u.readingTxId}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                        {u.creditsCharged} ({formatNaira(u.monetaryValueNaira)})
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <span
                          className={
                            u.status === 'unlocked'
                              ? 'text-[#166534] dark:text-[#34D399] font-medium'
                              : 'text-[#92400E] dark:text-[#FBBF24] font-medium'
                          }
                        >
                          {u.status === 'unlocked' ? 'Unlocked' : 'Refunded & Restored'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectArticle(u.articleId)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1933] dark:text-[#F5D061] hover:underline cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Read</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'purchases' ? (
          purchases.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                No credit purchases recorded
              </p>
              <button
                type="button"
                onClick={onOpenBuyCredits}
                className="px-4 py-2 text-xs font-semibold bg-[#0B1933] text-white dark:bg-[#D4AF37] dark:text-[#0B1933] rounded-lg cursor-pointer"
              >
                Purchase Starter Credits
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Package / Source</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Credits Added</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                  {purchases.map((p) => (
                    <tr key={p.id} className="hover:bg-[#FAF8F3]/60 dark:hover:bg-[#13223C]/50">
                      <td className="py-3.5 px-4 font-mono text-xs text-[#0B1933] dark:text-[#F8FAFC]">
                        {p.transactionRef}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#374151] dark:text-[#CBD5E1]">
                        {p.packageName ?? 'Promotional Grant'}
                        {p.paymentMethod ? ` · ${p.paymentMethod}` : ''}
                      </td>
                      <td className="py-3.5 px-4 text-xs capitalize text-[#4B5563] dark:text-[#94A3B8]">
                        {p.creditType}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#166534] dark:text-[#34D399] text-right tabular-nums">
                        +{p.creditsAdded}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                        {formatNaira(p.amountNaira)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                        {formatDate(p.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'usage' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                  <th className="py-3 px-4">Ledger Entry</th>
                  <th className="py-3 px-4">Description</th>
                  <th className="py-3 px-4 text-right">Purchased Δ</th>
                  <th className="py-3 px-4 text-right">Promo Δ</th>
                  <th className="py-3 px-4 text-right">Balance After</th>
                  <th className="py-3 px-4">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                {ledger.map((l) => (
                  <tr key={l.id} className="hover:bg-[#FAF8F3]/60 dark:hover:bg-[#13223C]/50">
                    <td className="py-3.5 px-4 font-mono text-xs text-[#0B1933] dark:text-[#F8FAFC]">
                      {l.entryRef}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#374151] dark:text-[#CBD5E1]">
                      <div>{l.description}</div>
                      <div className="font-mono text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                        Ref: {l.referenceId}
                      </div>
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono text-xs text-right tabular-nums ${
                        l.deltaPurchased > 0
                          ? 'text-[#166534] dark:text-[#34D399]'
                          : l.deltaPurchased < 0
                          ? 'text-[#991B1B] dark:text-[#F87171]'
                          : 'text-[#6B7280] dark:text-[#94A3B8]'
                      }`}
                    >
                      {l.deltaPurchased > 0 ? `+${l.deltaPurchased}` : l.deltaPurchased}
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono text-xs text-right tabular-nums ${
                        l.deltaPromo > 0
                          ? 'text-[#166534] dark:text-[#34D399]'
                          : l.deltaPromo < 0
                          ? 'text-[#991B1B] dark:text-[#F87171]'
                          : 'text-[#6B7280] dark:text-[#94A3B8]'
                      }`}
                    >
                      {l.deltaPromo > 0 ? `+${l.deltaPromo}` : l.deltaPromo}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                      {l.balancePurchasedAfter + l.balancePromoAfter} ({l.balancePurchasedAfter}P /{' '}
                      {l.balancePromoAfter}B)
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                      {formatDate(l.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                  <th className="py-3 px-4">Transaction Ref</th>
                  <th className="py-3 px-4">Package</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                {paymentHistory.map((p) => (
                  <tr key={p.id} className="hover:bg-[#FAF8F3]/60 dark:hover:bg-[#13223C]/50">
                    <td className="py-3.5 px-4 font-mono text-xs text-[#0B1933] dark:text-[#F8FAFC]">
                      {p.transactionRef}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#374151] dark:text-[#CBD5E1]">
                      {p.packageName} ({p.creditsToGrant} Credits)
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#4B5563] dark:text-[#94A3B8]">{p.paymentMethod}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                      {formatNaira(p.amountNaira)}
                    </td>
                    <td className="py-3.5 px-4 text-xs capitalize">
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
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedReceipt({
                            title: `${p.packageName ?? 'Credit'} Top-Up Receipt`,
                            ref: p.transactionRef,
                            date: formatDate(p.verifiedAt ?? p.createdAt),
                            amount: formatNaira(p.amountNaira),
                            credits: `${p.creditsToGrant} Credits`,
                            method: p.paymentMethod,
                            status: p.status.toUpperCase(),
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B1933] dark:text-[#F5D061] hover:underline cursor-pointer"
                      >
                        <Receipt className="w-3.5 h-3.5" />
                        <span>View Receipt</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Receipt Modal */}
      {selectedReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1933]/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Transaction receipt"
        >
          <div className="bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl max-w-md w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A] pb-4">
              <div className="flex items-center gap-2.5">
                <FileText className="w-5 h-5 text-[#0B1933] dark:text-[#F5D061]" />
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#0B1933] dark:text-[#F8FAFC]">
                    {selectedReceipt.title}
                  </h3>
                  <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Official MMS PLUS Wallet Receipt</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReceipt(null)}
                aria-label="Close receipt"
                className="p-1 text-[#6B7280] dark:text-[#94A3B8] hover:text-[#0B1933] dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#6B7280] dark:text-[#94A3B8]">Account Holder</dt>
                <dd className="font-medium text-[#0B1933] dark:text-[#F8FAFC]">{user.name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6B7280] dark:text-[#94A3B8]">Transaction Ref</dt>
                <dd className="font-mono font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                  {selectedReceipt.ref}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6B7280] dark:text-[#94A3B8]">Payment Method</dt>
                <dd className="text-[#0B1933] dark:text-[#E2E8F0]">{selectedReceipt.method}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6B7280] dark:text-[#94A3B8]">Credits</dt>
                <dd className="font-mono font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                  {selectedReceipt.credits}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6B7280] dark:text-[#94A3B8]">Amount</dt>
                <dd className="font-mono font-bold text-[#0B1933] dark:text-[#F5D061]">
                  {selectedReceipt.amount}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6B7280] dark:text-[#94A3B8]">Verification Status</dt>
                <dd className="font-mono font-semibold text-[#166534] dark:text-[#34D399]">
                  {selectedReceipt.status}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#6B7280] dark:text-[#94A3B8]">Timestamp</dt>
                <dd className="text-[#0B1933] dark:text-[#E2E8F0]">{selectedReceipt.date}</dd>
              </div>
            </dl>

            <button
              type="button"
              onClick={() => setSelectedReceipt(null)}
              className="w-full py-2.5 text-xs font-semibold bg-[#0B1933] text-[#FAF8F3] dark:bg-[#D4AF37] dark:text-[#0B1933] rounded-lg cursor-pointer"
            >
              Close Receipt
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
