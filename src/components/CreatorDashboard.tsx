import React, { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, FilePlus2 } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatNaira } from '../lib/walletEngine.ts';
import {
  ARTICLE_CATEGORIES,
  type ArticleCategory,
  type CreatorDashboardData,
  type UserProfile,
} from '../types/mms.ts';

interface CreatorDashboardProps {
  user: UserProfile | null;
  onOpenAuth: () => void;
  onQuickSwitchCreator: () => void;
  onQuickSwitchPublisher?: () => void;
  onArticlePublished: () => void;
}

export const CreatorDashboard: React.FC<CreatorDashboardProps> = ({
  user,
  onOpenAuth,
  onQuickSwitchCreator,
  onQuickSwitchPublisher,
  onArticlePublished,
}) => {
  const [data, setData] = useState<CreatorDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'publish' | 'withdrawals'>('overview');

  // Publish form
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<ArticleCategory>('Single story');
  const [readTimeMinutes, setReadTimeMinutes] = useState(6);
  const [previewContent, setPreviewContent] = useState('');
  const [fullContent, setFullContent] = useState('');
  const [publishFeedback, setPublishFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Withdrawal form
  const [amountNaira, setAmountNaira] = useState('10000');
  const [bankName, setBankName] = useState('Zenith Bank');
  const [accountNumber, setAccountNumber] = useState('2045891234');
  const [accountName, setAccountName] = useState(user?.name ?? '');
  const [withdrawalFeedback, setWithdrawalFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const isStudioAuthorized =
    Boolean(user) && (user?.role === 'creator' || user?.role === 'publisher' || user?.role === 'admin');

  const loadDashboard = () => {
    if (!user || (user.role !== 'creator' && user.role !== 'publisher' && user.role !== 'admin')) return;
    setLoading(true);
    setError(null);
    api
      .getCreatorDashboard()
      .then((res) => {
        setData(res);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load studio dashboard.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (user?.name) {
      setAccountName(user.name);
    }
    loadDashboard();
  }, [user?.id, user?.role]);

  if (!user || !isStudioAuthorized) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16">
        <div className="max-w-2xl mx-auto p-8 rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] text-center space-y-4">
          <div className="inline-flex px-3 py-1 rounded-md text-xs font-semibold bg-[#EFF6FF] dark:bg-[#2563EB]/20 text-[#1D4ED8] dark:text-[#93C5FD] border border-[#BFDBFE] dark:border-[#3B82F6]/35">
            Publisher &amp; Creator Workspace
          </div>
          <h2 className="font-serif text-2xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">
            Publisher &amp; Creator Earnings Studio
          </h2>
          {user?.role === 'reader' && (
            <p className="text-xs font-medium text-[#0F766E] dark:text-[#5EEAD4] bg-[#F0FDFA] dark:bg-[#0D9488]/15 border border-[#99F6E4] dark:border-[#14B8A6]/35 rounded-lg px-4 py-2.5">
              You are currently signed in with a <strong>Reader Account</strong> ({user.name}). Readers purchase credits and unlock stories; switch to or register a Publisher or Creator account to publish and earn 80%.
            </p>
          )}
          <p className="text-sm text-[#4B5563] dark:text-[#94A3B8]">
            Publishers and independent Creators retain story ownership and receive 80% of the monetary value of every paid article unlock, with Thursday payouts starting at ₦10,000.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {onQuickSwitchPublisher && (
              <button
                type="button"
                onClick={onQuickSwitchPublisher}
                className="px-4 py-2.5 text-sm font-semibold bg-[#1D4ED8] text-white hover:bg-[#1E40AF] rounded-lg cursor-pointer"
              >
                Demo Publisher (Lagos Maritime Press)
              </button>
            )}
            <button
              type="button"
              onClick={onQuickSwitchCreator}
              className="px-4 py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg cursor-pointer"
            >
              Demo Creator (Chidi Okafor)
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2.5 text-sm font-medium text-[#0B1933] dark:text-[#E2E8F0] border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg hover:border-[#0B1933] dark:hover:border-[#D4AF37] cursor-pointer"
            >
              Register as Publisher or Creator
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setPublishFeedback(null);
    setError(null);
    try {
      await api.publishArticle({
        title,
        subtitle,
        category,
        readTimeMinutes,
        previewContent,
        fullContent,
      });
      setPublishFeedback('Story published to the live MMS PLUS catalog.');
      setTitle('');
      setSubtitle('');
      setPreviewContent('');
      setFullContent('');
      onArticlePublished();
      loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish article.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setWithdrawalFeedback(null);
    try {
      const res = await api.requestWithdrawal({
        amountNaira: Number(amountNaira),
        bankName,
        accountNumber,
        accountName,
      });
      setWithdrawalFeedback({
        type: 'success',
        text: `${res.withdrawalRef}: ${res.message}`,
      });
      loadDashboard();
    } catch (err) {
      setWithdrawalFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Withdrawal request rejected.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  const m = data?.metrics;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
        <div>
          <div className="text-xs font-semibold tracking-wider uppercase text-[#9A6B16] dark:text-[#F5D061]">
            {user.role === 'publisher'
              ? 'Publisher Account · Editorial Studio'
              : user.role === 'admin'
              ? 'Administrator · Studio View'
              : 'Creator Account · Studio'}{' '}
            · {user.name}
          </div>
          <h1 className="font-serif text-3xl font-bold text-[#0B1933] dark:text-[#F8FAFC] mt-1">
            80 / 20 Revenue Sharing &amp; Publishing
          </h1>
          <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] mt-1">
            Publishers and Creators retain ownership and earn 80% of unlocked article value. Payouts run Thursdays (₦10,000 minimum).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('publish')}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            <span>Publish Story</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-[#FEF2F2] dark:bg-[#2C1015] border border-[#FECACA] dark:border-[#7F1D1D] text-sm text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {m && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
            <div className="h-1 bg-[#0B1933] dark:bg-[#D4AF37]" />
            <div className="p-5">
              <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Creator 80% Earnings</div>
              <div className="font-mono text-2xl font-bold text-[#0B1933] dark:text-[#F8FAFC] mt-1 tabular-nums">
                {formatNaira(m.creatorShareNaira)}
              </div>
              <div className="text-xs font-mono text-[#6B7280] dark:text-[#94A3B8] mt-1 tabular-nums">
                Gross: {formatNaira(m.grossMonetaryNaira)} · MMS PLUS 20%: {formatNaira(m.platformShareNaira)}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
            <div className="h-1 bg-[#0D9488]" />
            <div className="p-5">
              <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Withdrawable Balance</div>
              <div
                data-testid="creator-withdrawable"
                className="font-mono text-2xl font-bold text-[#0F766E] dark:text-[#2DD4BF] mt-1 tabular-nums"
              >
                {formatNaira(m.withdrawableBalanceNaira)}
              </div>
              <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1 tabular-nums">
                Pending: {formatNaira(m.pendingEarningsNaira)} · Min: {formatNaira(m.minWithdrawalNaira)}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
            <div className="h-1 bg-[#2563EB]" />
            <div className="p-5">
              <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Total Paid Article Reads</div>
              <div className="font-mono text-2xl font-bold text-[#1D4ED8] dark:text-[#60A5FA] mt-1 tabular-nums">
                {m.totalReads.toLocaleString()}
              </div>
              <div className="text-xs font-mono text-[#9A6B16] dark:text-[#F5D061] mt-1 tabular-nums">
                {m.totalCreditsConsumed.toLocaleString()} credits consumed
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden shadow-xs">
            <div className="h-1 bg-[#D4AF37]" />
            <div className="p-5">
              <div className="text-xs font-medium text-[#6B7280] dark:text-[#94A3B8]">Payout Schedule</div>
              <div className="font-serif text-lg font-bold text-[#9A6B16] dark:text-[#F5D061] mt-1">
                {m.withdrawalDay}s
              </div>
              <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1">
                {m.isWithdrawalDay ? 'Today is payout day' : `Next window: ${m.nextThursdayLabel}`}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EFECE4] dark:bg-[#0D182C] rounded-lg w-fit border border-transparent dark:border-[#1E2E4A]">
        {[
          { id: 'overview' as const, label: 'Earnings & Story Performance' },
          { id: 'withdrawals' as const, label: 'Thursday Withdrawals & History' },
          { id: 'publish' as const, label: 'Publish New Story' },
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
          Loading creator revenue ledger...
        </div>
      ) : activeTab === 'overview' && data ? (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A] flex items-center justify-between">
              <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Published Stories Performance
              </h2>
              <span className="text-xs font-mono text-[#6B7280] dark:text-[#94A3B8]">
                {data.articles.length} stories
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                    <th className="py-3 px-4">Headline</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Reads</th>
                    <th className="py-3 px-4 text-right">Credits</th>
                    <th className="py-3 px-4 text-right">Gross Value</th>
                    <th className="py-3 px-4 text-right">Your 80%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                  {data.articles.map((a) => (
                    <tr key={a.id} className="hover:bg-[#FAF8F3]/60 dark:hover:bg-[#13223C]/50">
                      <td className="py-3.5 px-4 font-medium text-[#0B1933] dark:text-[#F8FAFC]">{a.title}</td>
                      <td className="py-3.5 px-4 text-xs text-[#4B5563] dark:text-[#CBD5E1]">{a.category}</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                        {a.readsCount}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                        {a.creditsConsumed}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                        {formatNaira(a.grossNaira)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#166534] dark:text-[#34D399] text-right tabular-nums">
                        {formatNaira(a.creatorShareNaira)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
              <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Verified 80/20 Settlement Ledger (Recent Unlocks)
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                    <th className="py-3 px-4">Reading TX ID</th>
                    <th className="py-3 px-4">Story</th>
                    <th className="py-3 px-4 text-right">Gross</th>
                    <th className="py-3 px-4 text-right">Creator 80%</th>
                    <th className="py-3 px-4 text-right">MMS PLUS 20%</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                  {data.earningsHistory.map((e) => (
                    <tr key={e.id} className="hover:bg-[#FAF8F3]/60 dark:hover:bg-[#13223C]/50">
                      <td className="py-3 px-4 font-mono text-xs text-[#0B1933] dark:text-[#F8FAFC]">
                        {e.readingTxId}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#374151] dark:text-[#CBD5E1]">{e.articleTitle}</td>
                      <td className="py-3 px-4 font-mono text-xs text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                        {formatNaira(e.grossNaira)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#166534] dark:text-[#34D399] text-right tabular-nums">
                        {formatNaira(e.creatorShareNaira)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-[#4B5563] dark:text-[#94A3B8] text-right tabular-nums">
                        {formatNaira(e.platformShareNaira)}
                      </td>
                      <td className="py-3 px-4 text-xs capitalize">
                        <span
                          className={
                            e.status === 'reversed'
                              ? 'text-[#991B1B] dark:text-[#F87171]'
                              : 'text-[#166534] dark:text-[#34D399]'
                          }
                        >
                          {e.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeTab === 'withdrawals' && data ? (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 p-6 bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl space-y-4">
            <div className="flex items-center gap-2 text-[#0B1933] dark:text-[#F8FAFC]">
              <Banknote className="w-5 h-5 dark:text-[#F5D061]" />
              <h2 className="font-serif text-lg font-semibold">Request Creator Payout</h2>
            </div>
            <p className="text-xs text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
              Minimum threshold is {formatNaira(data.metrics.minWithdrawalNaira)}. Disbursements settle every Thursday ({data.metrics.nextThursdayLabel}).
            </p>

            {withdrawalFeedback && (
              <div
                className={`p-3 rounded-lg text-xs border ${
                  withdrawalFeedback.type === 'success'
                    ? 'bg-[#F0FDF4] dark:bg-[#0D2E23] border-[#BBF7D0] dark:border-[#115E59] text-[#166534] dark:text-[#5EEAD4]'
                    : 'bg-[#FEF2F2] dark:bg-[#2C1015] border-[#FECACA] dark:border-[#7F1D1D] text-[#991B1B] dark:text-[#FCA5A5]'
                }`}
              >
                {withdrawalFeedback.text}
              </div>
            )}

            <form onSubmit={handleWithdrawal} className="space-y-3">
              <div>
                <label
                  htmlFor="wdr-amount"
                  className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Withdrawal Amount (₦)
                </label>
                <input
                  id="wdr-amount"
                  type="number"
                  min={100}
                  step="100"
                  required
                  value={amountNaira}
                  onChange={(e) => setAmountNaira(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                />
              </div>
              <div>
                <label
                  htmlFor="wdr-bank"
                  className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Bank Name
                </label>
                <input
                  id="wdr-bank"
                  type="text"
                  required
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                />
              </div>
              <div>
                <label
                  htmlFor="wdr-acct-num"
                  className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  10-Digit NUBAN Account Number
                </label>
                <input
                  id="wdr-acct-num"
                  type="text"
                  required
                  maxLength={10}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                />
              </div>
              <div>
                <label
                  htmlFor="wdr-acct-name"
                  className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Account Holder Name
                </label>
                <input
                  id="wdr-acct-name"
                  type="text"
                  required
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Submit Withdrawal Request'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
              <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Withdrawal History
              </h2>
            </div>
            {data.withdrawals.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6B7280] dark:text-[#94A3B8]">
                No withdrawal requests submitted yet. Available balance: {formatNaira(data.metrics.withdrawableBalanceNaira)}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4">Destination</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Requested</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                    {data.withdrawals.map((w) => (
                      <tr key={w.id}>
                        <td className="py-3 px-4 font-mono text-xs text-[#0B1933] dark:text-[#F8FAFC]">
                          {w.withdrawalRef}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#374151] dark:text-[#CBD5E1]">
                          {w.bankName} · {w.accountNumber}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-right tabular-nums text-[#0B1933] dark:text-[#F1F5F9]">
                          {formatNaira(w.amountNaira)}
                        </td>
                        <td className="py-3 px-4 text-xs capitalize text-[#9A6B16] dark:text-[#F5D061] font-medium">
                          {w.status.replace('_', ' ')}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                          {formatDate(w.requestedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="p-6 sm:p-8 bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl max-w-3xl space-y-5">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">
              Publish New Paid Story
            </h2>
            <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1">
              You retain full copyright ownership. Credit pricing follows the MMS PLUS category schedule.
            </p>
          </div>

          {publishFeedback && (
            <div className="p-3.5 rounded-lg bg-[#F0FDF4] dark:bg-[#0D2E23] border border-[#BBF7D0] dark:border-[#115E59] text-sm text-[#166534] dark:text-[#5EEAD4] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{publishFeedback}</span>
            </div>
          )}

          <form onSubmit={handlePublish} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="pub-category"
                  className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Content Category
                </label>
                <select
                  id="pub-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ArticleCategory)}
                  className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                >
                  {ARTICLE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="pub-readtime"
                  className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Estimated Read Time (Minutes)
                </label>
                <input
                  id="pub-readtime"
                  type="number"
                  min={2}
                  max={45}
                  value={readTimeMinutes}
                  onChange={(e) => setReadTimeMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="pub-title"
                className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
              >
                Headline
              </label>
              <input
                id="pub-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Bonny Deepwater Terminal Tariff Review 2026"
                className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#94A3B8]"
              />
            </div>

            <div>
              <label
                htmlFor="pub-subtitle"
                className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
              >
                Deck / Subtitle
              </label>
              <input
                id="pub-subtitle"
                type="text"
                required
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Concise analytical summary for catalog listings"
                className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#94A3B8]"
              />
            </div>

            <div>
              <label
                htmlFor="pub-preview"
                className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
              >
                Free Preview Excerpt (Visible Before Unlock)
              </label>
              <textarea
                id="pub-preview"
                rows={3}
                required
                value={previewContent}
                onChange={(e) => setPreviewContent(e.target.value)}
                placeholder="Write the opening 1-2 paragraphs available to all visitors..."
                className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#94A3B8]"
              />
            </div>

            <div>
              <label
                htmlFor="pub-full"
                className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
              >
                Complete Full Article Body (Unlocked Upon Credit Deduction)
              </label>
              <textarea
                id="pub-full"
                rows={6}
                required
                value={fullContent}
                onChange={(e) => setFullContent(e.target.value)}
                placeholder="Separate paragraphs with blank lines..."
                className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#94A3B8]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg cursor-pointer"
            >
              {submitting ? 'Publishing...' : 'Publish to MMS PLUS'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
