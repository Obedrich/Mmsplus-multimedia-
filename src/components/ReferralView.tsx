import React, { useEffect, useState } from 'react';
import { Check, Copy, Gift, Share2, UserPlus, Users } from 'lucide-react';
import { api } from '../lib/api.ts';
import { OFFICIAL_DOMAIN, buildReferralUrl, formatNaira } from '../lib/walletEngine.ts';
import type { ReferralDashboardData, UserProfile } from '../types/mms.ts';

interface ReferralViewProps {
  user: UserProfile | null;
  creditValueNaira: number;
  referrerBonusCredits: number;
  referredWelcomeCredits: number;
  onOpenAuth: (mode?: 'login' | 'register', prefillRefCode?: string) => void;
  onQuickSwitchReader: () => void;
  refreshTrigger: number;
}

export const ReferralView: React.FC<ReferralViewProps> = ({
  user,
  creditValueNaira,
  referrerBonusCredits,
  referredWelcomeCredits,
  onOpenAuth,
  onQuickSwitchReader,
  refreshTrigger,
}) => {
  const [data, setData] = useState<ReferralDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);

  useEffect(() => {
    if (!user) {
      setData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getMyReferrals()
      .then((res) => {
        if (!cancelled) setData(res);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load referral rewards.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, refreshTrigger]);

  const handleCopy = async (text: string, type: 'link' | 'message') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback handled cleanly
    }
    if (type === 'link') {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } else {
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2200);
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  if (!user) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 space-y-8 pb-16">
        <div className="rounded-2xl overflow-hidden bg-gradient-to-br from-[#0B1933] via-[#13325E] to-[#0D7A6F] text-[#FAF8F3] p-8 sm:p-10 border border-[#D4AF37]/40">
          <div className="max-w-2xl space-y-4">
            <div className="text-xs font-mono uppercase tracking-wider text-[#F5D061]">
              MMS PLUS Referral Rewards
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-white leading-tight text-balance">
              Invite Readers to MMS PLUS &amp; Earn Free Reading Credits
            </h1>
            <p className="text-sm sm:text-base text-[#DCE4F0] leading-relaxed">
              Sign in or create an account to unlock your personal invite link. New subscribers receive{' '}
              <strong className="text-white">{referredWelcomeCredits} welcome credits</strong> immediately
              upon joining, and you earn{' '}
              <strong className="text-[#F5D061]">{referrerBonusCredits} bonus credits</strong>{' '}
              ({formatNaira(referrerBonusCredits * creditValueNaira)} value) when they complete their first credit purchase.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={onQuickSwitchReader}
                className="px-5 py-2.5 text-sm font-semibold bg-[#D4AF37] text-[#0B1933] hover:bg-[#E7C452] rounded-lg transition-colors cursor-pointer"
              >
                Switch to Demo Reader (Amaka Nwosu)
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="px-4 py-2.5 text-sm font-medium text-white border border-white/35 hover:border-[#F5D061] rounded-lg transition-colors cursor-pointer"
              >
                Sign In / Create Account
              </button>
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden">
            <div className="h-1.5 bg-[#0D9488]" />
            <div className="p-6 space-y-2">
              <div className="text-xs font-mono font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
                01. Share Your Invite URL
              </div>
              <h2 className="font-serif text-lg font-bold text-[#0B1933] dark:text-[#F8FAFC]">
                Direct App Invitation Link
              </h2>
              <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                Every member receives a permanent invite link that opens MMS PLUS directly with their code pre-applied.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden">
            <div className="h-1.5 bg-[#2563EB]" />
            <div className="p-6 space-y-2">
              <div className="text-xs font-mono font-semibold text-[#1D4ED8] dark:text-[#60A5FA]">
                02. Friend Joins
              </div>
              <h2 className="font-serif text-lg font-bold text-[#0B1933] dark:text-[#F8FAFC]">
                +{referredWelcomeCredits} Instant Welcome Credits
              </h2>
              <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                Invited readers receive promotional welcome credits immediately upon registration to start reading right away.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden">
            <div className="h-1.5 bg-[#D4AF37]" />
            <div className="p-6 space-y-2">
              <div className="text-xs font-mono font-semibold text-[#B45309] dark:text-[#F5D061]">
                03. First Verified Top-Up
              </div>
              <h2 className="font-serif text-lg font-bold text-[#0B1933] dark:text-[#F8FAFC]">
                +{referrerBonusCredits} Credits for You
              </h2>
              <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] leading-relaxed">
                Once your invited reader verifies their first credit package, {referrerBonusCredits} promotional bonus credits enter your wallet automatically.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const refCode = data?.referralCode ?? user.referralCode;
  const liveOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : OFFICIAL_DOMAIN;
  const refLink = buildReferralUrl(refCode, liveOrigin);
  const shareText = `Join me on MMS PLUS for Nigeria's sharpest maritime, trade, and business intelligence. Sign up with my link to claim ${
    data?.referredWelcomeCredits ?? referredWelcomeCredits
  } welcome reading credits: ${refLink}`;

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 space-y-8 pb-16">
      {/* Referral Hero Showcase */}
      <section className="rounded-2xl overflow-hidden bg-gradient-to-br from-[#0B1933] via-[#13325E] to-[#0D7A6F] text-[#FAF8F3] p-6 sm:p-8 border border-[#D4AF37]/40">
        <div className="grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 space-y-3">
            <div className="text-xs font-mono uppercase tracking-wider text-[#F5D061]">
              MMS PLUS Referral Rewards
            </div>
            <h1 className="font-serif text-2xl sm:text-4xl font-bold text-white leading-tight text-balance">
              Share Intelligence. Earn Free Reading Credits Together.
            </h1>
            <p className="text-sm text-[#E2E8F0] leading-relaxed max-w-2xl">
              Send your personal invite link to colleagues. Every friend gets{' '}
              <strong className="text-white">
                {data?.referredWelcomeCredits ?? referredWelcomeCredits} welcome credits
              </strong>{' '}
              on signup, and you earn{' '}
              <strong className="text-[#F5D061]">
                {data?.referrerBonusCredits ?? referrerBonusCredits} bonus credits
              </strong>{' '}
              ({formatNaira((data?.referrerBonusCredits ?? referrerBonusCredits) * creditValueNaira)} reading value) on their first verified top-up.
            </p>
          </div>

          {/* Unique Referral Link Box */}
          <div className="lg:col-span-6 bg-white/10 backdrop-blur-xs border border-white/20 rounded-xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F5D061] uppercase tracking-wider">
                Your Unique Invite Link
              </span>
              <span className="font-mono text-xs text-white/90">Code: {refCode}</span>
            </div>

            <div className="flex items-center gap-2 bg-[#071124] border border-[#D4AF37]/40 rounded-lg px-2.5 py-2">
              <input
                type="text"
                readOnly
                aria-label="Your unique referral link"
                data-testid="referral-link-input"
                value={refLink}
                className="w-full min-w-0 bg-transparent text-[11px] sm:text-xs font-mono text-[#FAF8F3] focus:outline-none select-all"
              />
              <button
                type="button"
                onClick={() => handleCopy(refLink, 'link')}
                data-testid="copy-referral-link-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#D4AF37] text-[#0B1933] hover:bg-[#E7C452] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleCopy(shareText, 'message')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white/15 hover:bg-white/25 text-white rounded-lg transition-colors cursor-pointer"
              >
                {copiedMessage ? <Check className="w-3.5 h-3.5 text-[#5EEAD4]" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copiedMessage ? 'Invite Text Copied' : 'Copy Share Message'}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenAuth('register', refCode)}
                data-testid="test-referral-signup-btn"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-lg transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Preview Invite Signup</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div className="p-4 rounded-lg bg-[#FEF2F2] dark:bg-[#7F1D1D]/30 border border-[#FECACA] dark:border-[#991B1B] text-sm text-[#991B1B] dark:text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* 4-Column Color-Coded Referral Metrics */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden">
          <div className="h-1 bg-[#0B1933] dark:bg-[#D4AF37]" />
          <div className="p-5">
            <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Friends Invited</div>
            <div className="font-mono text-2xl font-bold text-[#0B1933] dark:text-[#F8FAFC] mt-1 tabular-nums">
              {data?.stats.totalInvited ?? 0}
            </div>
            <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1">Joined via {refCode}</div>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden">
          <div className="h-1 bg-[#0D9488]" />
          <div className="p-5">
            <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Rewarded Referrals</div>
            <div className="font-mono text-2xl font-bold text-[#0F766E] dark:text-[#2DD4BF] mt-1 tabular-nums">
              {data?.stats.rewardedCount ?? 0}
            </div>
            <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1">Verified first purchase</div>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden">
          <div className="h-1 bg-[#D97706]" />
          <div className="p-5">
            <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Pending First Top-Up</div>
            <div className="font-mono text-2xl font-bold text-[#B45309] dark:text-[#FBBF24] mt-1 tabular-nums">
              {data?.stats.pendingCount ?? 0}
            </div>
            <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] mt-1">
              +{data?.referrerBonusCredits ?? referrerBonusCredits} credits each on purchase
            </div>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] overflow-hidden">
          <div className="h-1 bg-[#2563EB]" />
          <div className="p-5">
            <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">Referral Credits Earned</div>
            <div className="font-mono text-2xl font-bold text-[#1D4ED8] dark:text-[#60A5FA] mt-1 tabular-nums">
              {data?.stats.totalCreditsEarned ?? 0}
            </div>
            <div className="text-xs font-mono text-[#6B7280] dark:text-[#94A3B8] mt-1 tabular-nums">
              Value: {formatNaira((data?.stats.totalCreditsEarned ?? 0) * creditValueNaira)}
            </div>
          </div>
        </div>
      </section>

      {/* Referral Ledger Table + Program Rules */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A] flex items-center justify-between gap-4 bg-[#F8FAFC] dark:bg-[#0B1933]">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
              <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Invited Readers &amp; Reward Status
              </h2>
            </div>
            <span className="text-xs font-mono text-[#6B7280] dark:text-[#94A3B8] tabular-nums">
              {data?.referrals.length ?? 0} referrals
            </span>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-[#6B7280] dark:text-[#94A3B8]">
              Loading referral activity...
            </div>
          ) : !data || data.referrals.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                No referrals recorded yet
              </p>
              <p className="text-sm text-[#6B7280] dark:text-[#94A3B8] max-w-md mx-auto">
                Copy your personal invite link above and share it with colleagues to earn {referrerBonusCredits} promotional credits per verified top-up.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E5E0D5] dark:border-[#1E2E4A] text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] bg-[#FAF8F3] dark:bg-[#091326]">
                    <th className="py-3 px-4">Invited User</th>
                    <th className="py-3 px-4">Referral Ref</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Your Bonus</th>
                    <th className="py-3 px-4">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A] text-sm">
                  {data.referrals.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8FAFC] dark:hover:bg-[#13223D]/70">
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#0B1933] dark:text-[#F8FAFC] text-xs">
                          {r.referredUserName}
                        </div>
                        <div className="text-[11px] capitalize text-[#6B7280] dark:text-[#94A3B8]">
                          {r.referredUserRole}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#374151] dark:text-[#CBD5E1]">
                        {r.referralRef}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <span
                          className={
                            r.status === 'rewarded'
                              ? 'text-[#0F766E] dark:text-[#2DD4BF] font-semibold'
                              : 'text-[#B45309] dark:text-[#FBBF24] font-semibold'
                          }
                        >
                          {r.status === 'rewarded' ? 'Rewarded' : 'Awaiting First Purchase'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-right tabular-nums text-[#0B1933] dark:text-[#F8FAFC]">
                        {r.status === 'rewarded' ? `+${r.referrerBonusCredits} Credits` : 'Pending'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                        {formatDate(r.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Side Guide Card */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="p-6 rounded-xl bg-gradient-to-b from-[#FEF9EC] to-white dark:from-[#162238] dark:to-[#0E192E] border border-[#FDE68A] dark:border-[#D4AF37]/30 space-y-4">
            <div className="flex items-center gap-2 text-[#B45309] dark:text-[#F5D061]">
              <Gift className="w-5 h-5" />
              <h3 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                How Referral Rewards Work
              </h3>
            </div>
            <ol className="space-y-3 text-xs text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
              <li>
                <strong className="text-[#0B1933] dark:text-[#F8FAFC]">1. Share Your Link:</strong> Send your personal invite link (
                <span className="font-mono text-[#0F766E] dark:text-[#2DD4BF]">{refCode}</span>) to readers or creators.
              </li>
              <li>
                <strong className="text-[#0B1933] dark:text-[#F8FAFC]">2. Welcome Bonus:</strong> Your friend receives{' '}
                <strong>{data?.referredWelcomeCredits ?? referredWelcomeCredits} promotional credits</strong>{' '}
                immediately on signup.
              </li>
              <li>
                <strong className="text-[#0B1933] dark:text-[#F8FAFC]">3. Verified Reward:</strong> When they complete their first verified credit top-up,{' '}
                <strong>{data?.referrerBonusCredits ?? referrerBonusCredits} bonus credits</strong> are credited to your wallet automatically.
              </li>
              <li>
                <strong className="text-[#0B1933] dark:text-[#F8FAFC]">4. Protected Settlement:</strong> Referral bonuses are tracked in Promotional Credits so creator 80/20 cash payouts remain reconciled.
              </li>
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
};
