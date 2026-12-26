import React, { useMemo, useState } from 'react';
import { BookOpen, Building2, Gift, Lock, PenTool, Search, Shield, UserPlus, Wallet } from 'lucide-react';
import type { ResolvedReferralInfo } from '../lib/api.ts';
import { getCategoryTheme } from '../lib/categoryTheme.ts';
import { formatNaira, getAccountRoleDisplay } from '../lib/walletEngine.ts';
import {
  ARTICLE_CATEGORIES,
  type ArticleCategory,
  type ArticleSummary,
  type UserProfile,
  type WalletSummary,
} from '../types/mms.ts';

interface CatalogViewProps {
  articles: ArticleSummary[];
  creditValueNaira: number;
  user: UserProfile | null;
  wallet: WalletSummary | null;
  pendingInvite: ResolvedReferralInfo | null;
  onSelectArticle: (articleId: string) => void;
  onOpenBuyCredits: () => void;
  onOpenAuth: (
    mode?: 'login' | 'register',
    prefillRefCode?: string,
    role?: 'reader' | 'publisher' | 'creator'
  ) => void;
  onOpenWallet: () => void;
  onOpenStudio: () => void;
  onSignOut: () => void;
  onQuickSwitchDemo: (demoUserId: string) => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  articles,
  creditValueNaira,
  user,
  wallet,
  pendingInvite,
  onSelectArticle,
  onOpenBuyCredits,
  onOpenAuth,
  onOpenWallet,
  onOpenStudio,
  onSignOut,
  onQuickSwitchDemo,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | ArticleCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return articles.filter((a) => {
      const catMatch = selectedCategory === 'All' || a.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        a.authorName.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [articles, selectedCategory, searchQuery]);

  const leadArticle = filtered[0] ?? null;
  const secondaryArticles = filtered.slice(1, 3);
  const archiveArticles = filtered.slice(3);

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-NG', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  return (
    <div className="space-y-8 pb-16">
      {/* Compact Workspace Utility Strip */}
      <section className="bg-white/85 dark:bg-[#0E192E]/90 border-b border-[#E5E0D5] dark:border-[#1E2E4A] transition-colors">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          {user && wallet ? (
            (() => {
              const roleDisplay = getAccountRoleDisplay(user.role);
              const RoleBadgeIcon =
                user.role === 'publisher'
                  ? Building2
                  : user.role === 'creator'
                  ? PenTool
                  : user.role === 'admin'
                  ? Shield
                  : BookOpen;
              const badgeStyles =
                user.role === 'reader'
                  ? 'bg-[#F0FDFA] dark:bg-[#0D9488]/20 text-[#0F766E] dark:text-[#5EEAD4] border-[#99F6E4] dark:border-[#14B8A6]/40'
                  : user.role === 'publisher'
                  ? 'bg-[#EFF6FF] dark:bg-[#2563EB]/20 text-[#1D4ED8] dark:text-[#93C5FD] border-[#BFDBFE] dark:border-[#3B82F6]/40'
                  : user.role === 'creator'
                  ? 'bg-[#FEF9EC] dark:bg-[#D4AF37]/20 text-[#9A6B16] dark:text-[#F5D061] border-[#F5D061]/60 dark:border-[#D4AF37]/40'
                  : 'bg-[#F3F4F6] dark:bg-[#1E293B] text-[#0B1933] dark:text-[#E2E8F0] border-[#D1D5DB] dark:border-[#334155]';

              return (
                <>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <span
                      data-testid="catalog-role-badge"
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold ${badgeStyles}`}
                    >
                      <RoleBadgeIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{roleDisplay.accountLabel}</span>
                    </span>
                    <div>
                      <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] block">
                        {roleDisplay.tagline}
                      </span>
                      <span className="text-sm font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                        {user.name}
                      </span>
                    </div>
                    <div className="h-7 w-px bg-[#D6CEBE] dark:bg-[#1E2E4A] hidden sm:block" aria-hidden="true" />
                    <div>
                      <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] block">
                        {user.role === 'reader' ? 'Reader Wallet Balance' : 'Reading Wallet Balance'}
                      </span>
                      <span
                        data-testid="workspace-credit-balance"
                        className="font-mono text-sm font-bold text-[#0B1933] dark:text-[#F5D061] tabular-nums"
                      >
                        {wallet.totalCredits.toLocaleString()} Credits · {formatNaira(wallet.monetaryEquivalentNaira)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {user.role === 'reader' ? (
                      <button
                        type="button"
                        onClick={onOpenWallet}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#5EEAD4] bg-[#F0FDFA] dark:bg-[#0D9488]/15 border border-[#99F6E4] dark:border-[#14B8A6]/40 hover:border-[#0D9488] rounded-lg transition-colors cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>My Reader Wallet</span>
                      </button>
                    ) : user.role === 'publisher' || user.role === 'creator' ? (
                      <button
                        type="button"
                        onClick={onOpenStudio}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#2563EB]/15 border border-[#BFDBFE] dark:border-[#3B82F6]/40 hover:border-[#2563EB] rounded-lg transition-colors cursor-pointer"
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        <span>Open {roleDisplay.shortLabel} Studio</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onOpenAuth('login')}
                      className="px-3 py-1.5 text-xs font-medium text-[#0B1933] dark:text-[#E2E8F0] bg-white dark:bg-[#13223D] border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg hover:border-[#0B1933] dark:hover:border-[#D4AF37]/60 transition-colors cursor-pointer"
                    >
                      Switch Account
                    </button>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="px-3 py-1.5 text-xs font-medium text-[#4B5563] dark:text-[#94A3B8] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] transition-colors cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </div>
                </>
              );
            })()
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#4B5563] dark:text-[#CBD5E1]">
                <span className="font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                  Pay-Per-Read Editorial Desk
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#0F766E] dark:text-[#2DD4BF] font-medium tabular-nums">
                  1 Credit = {formatNaira(creditValueNaira)}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onQuickSwitchDemo('usr-reader-active')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F766E] dark:text-[#5EEAD4] bg-[#F0FDFA] dark:bg-[#0D9488]/15 border border-[#99F6E4] dark:border-[#14B8A6]/35 hover:border-[#0D9488] rounded-lg transition-colors cursor-pointer"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Reader Account (45 cr)</span>
                </button>
                <button
                  type="button"
                  onClick={() => onQuickSwitchDemo('usr-reader-zero')}
                  className="px-3 py-1.5 text-xs font-medium text-[#92400E] dark:text-[#FCD34D] bg-[#FFFBEB] dark:bg-[#D97706]/15 border border-[#FDE68A] dark:border-[#F59E0B]/35 hover:border-[#D97706] rounded-lg transition-colors cursor-pointer"
                >
                  Reader (0 cr)
                </button>
                <button
                  type="button"
                  onClick={() => onQuickSwitchDemo('usr-publisher-lagos')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] dark:text-[#93C5FD] bg-[#EFF6FF] dark:bg-[#2563EB]/15 border border-[#BFDBFE] dark:border-[#3B82F6]/35 hover:border-[#2563EB] rounded-lg transition-colors cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" />
                  <span>Demo Publisher</span>
                </button>
                <button
                  type="button"
                  onClick={() => onQuickSwitchDemo('usr-creator-chidi')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#9A6B16] dark:text-[#F5D061] bg-[#FEF9EC] dark:bg-[#D4AF37]/15 border border-[#F5D061]/60 dark:border-[#D4AF37]/35 hover:border-[#B8860B] rounded-lg transition-colors cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Demo Creator</span>
                </button>
                <button
                  type="button"
                  onClick={() => onQuickSwitchDemo('usr-admin-ngozi')}
                  className="px-3 py-1.5 text-xs font-medium text-[#0B1933] dark:text-[#E2E8F0] bg-white dark:bg-[#13223D] border border-[#D6CEBE] dark:border-[#253A5E] hover:border-[#0B1933] dark:hover:border-[#D4AF37] rounded-lg transition-colors cursor-pointer"
                >
                  Demo Admin
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register', undefined, 'reader')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0B1933] text-[#F5D061] dark:bg-[#D4AF37] dark:text-[#0B1933] rounded-lg hover:bg-[#13294B] dark:hover:bg-[#E7C452] transition-colors cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Create Account</span>
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Active Referral Invite Welcome Banner (shown strictly when visiting via ?ref=CODE) */}
      {!user && pendingInvite && (
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div
            data-testid="referral-invite-banner"
            className="p-5 sm:p-6 rounded-xl bg-gradient-to-r from-[#0F766E] via-[#0D9488] to-[#1D4ED8] text-white flex flex-wrap items-center justify-between gap-4 shadow-sm"
          >
            <div className="flex items-start gap-3 max-w-2xl">
              <Gift className="w-6 h-6 text-[#F5D061] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-xs font-mono uppercase tracking-wider text-[#FEF08A]">
                  Personal Invitation · Code {pendingInvite.referralCode}
                </div>
                <h2 className="font-serif text-xl font-bold text-white">
                  {pendingInvite.referrerName} invited you to MMS PLUS!
                </h2>
                <p className="text-xs sm:text-sm text-[#ECFEFF]">
                  Register now to claim <strong>+{pendingInvite.referredWelcomeCredits} Welcome Credits</strong> immediately to start reading premium stories.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenAuth('register', pendingInvite.referralCode)}
              className="px-5 py-2.5 text-sm font-semibold bg-[#D4AF37] text-[#0B1933] hover:bg-[#E7C452] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Claim +{pendingInvite.referredWelcomeCredits} Welcome Credits
            </button>
          </div>
        </section>
      )}

      {/* Low Balance / Exhausted Notification Banner */}
      {user && wallet && wallet.isExhausted && (
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6">
          <div
            role="status"
            data-testid="exhausted-banner"
            className="p-5 sm:p-6 rounded-xl bg-gradient-to-r from-[#0B1933] via-[#1E293B] to-[#7C2D12] text-[#FAF8F3] border border-[#D4AF37]/50 flex flex-wrap items-center justify-between gap-6"
          >
            <div className="space-y-1 max-w-2xl">
              <div className="text-xs font-mono tracking-wider text-[#F5D061] uppercase">
                MMS PLUS · Low balance · 0 Credits
              </div>
              <h2 className="font-serif text-xl font-semibold text-white">
                Your reading credits have been exhausted.
              </h2>
              <p className="text-sm text-[#E2E8F0]">
                Purchase credits to continue unlocking paid articles, or keep browsing free previews.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBuyCredits}
              className="px-5 py-2.5 text-sm font-semibold bg-[#D4AF37] text-[#0B1933] hover:bg-[#E5C158] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              BUY MORE CREDITS
            </button>
          </div>
        </section>
      )}

      {/* Editorial Hero + Search & Category Filter */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6">
        <div className="rounded-2xl bg-gradient-to-br from-[#EEF6F5] via-white to-[#EEF3FF] dark:from-[#0E1E36] dark:via-[#0F1B33] dark:to-[#0D2638] border border-[#DCE4EE] dark:border-[#1E3252] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-6 transition-colors">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-semibold tracking-wider uppercase text-[#0F766E] dark:text-[#2DD4BF]">
              MMS PLUS · Maritime, Trade &amp; Business Intelligence
            </div>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#0B1933] dark:text-[#F8FAFC] leading-tight text-balance">
              Prepaid Journalism, Research Reports &amp; Market Intelligence
            </h1>
            <p className="text-sm sm:text-base text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
              Read free previews across every desk and unlock complete investigative dossiers seamlessly with your wallet balance.
            </p>
          </div>

          <div className="w-full lg:w-80">
            <label htmlFor="catalog-search" className="sr-only">
              Search stories, reports, or authors
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="catalog-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search headlines, authors, topics..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-white dark:bg-[#091326] border border-[#CBD5E1] dark:border-[#243B61] rounded-lg text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#6B7280] dark:placeholder:text-[#64748B] focus:border-[#0D9488]"
              />
            </div>
          </div>
        </div>

        {/* Category Filter Segmented Controls */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#EAEFF5] dark:bg-[#0E192E] rounded-xl w-full sm:w-fit border border-[#DCE4EE] dark:border-[#1E2E4A]">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'All'
                ? 'bg-[#0B1933] dark:bg-[#D4AF37] text-[#F5D061] dark:text-[#0B1933] shadow-xs'
                : 'text-[#374151] dark:text-[#CBD5E1] hover:text-[#0B1933] dark:hover:text-white hover:bg-white/60 dark:hover:bg-white/5'
            }`}
          >
            All Desks
          </button>
          {ARTICLE_CATEGORIES.map((cat) => {
            const theme = getCategoryTheme(cat);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#0B1933] dark:bg-[#D4AF37] text-[#F5D061] dark:text-[#0B1933] shadow-xs'
                    : `${theme.text} hover:bg-white/80 dark:hover:bg-white/5`
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Tier 1: Lead Story */}
        {leadArticle ? (
          <article className="grid lg:grid-cols-12 gap-0 rounded-2xl border border-[#D6CEBE] dark:border-[#1E2E4A] bg-white dark:bg-[#0E192E] overflow-hidden shadow-xs transition-colors">
            <div className="lg:col-span-5 bg-gradient-to-br from-[#0B1933] via-[#13325E] to-[#0D7A6F] text-[#FAF8F3] p-8 flex flex-col justify-between min-h-[280px]">
              <div className="flex items-center justify-between gap-4">
                <img
                  src="/assets/aistudio/IMG-20260827-WA0018_50fdf8d8.jpg"
                  alt="MMS PLUS Read Engage Monetize"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-lg object-cover border border-[#D4AF37]/60"
                />
                <span className="font-mono text-xs font-semibold text-[#F5D061] tabular-nums">
                  {leadArticle.isUnlocked
                    ? 'UNLOCKED IN LIBRARY'
                    : `${leadArticle.creditCost} CREDITS · ${formatNaira(leadArticle.nairaEquivalent)}`}
                </span>
              </div>

              <div className="space-y-2 mt-8">
                <div className="text-xs font-medium tracking-wider uppercase text-[#99F6E4]">
                  Lead Investigation · {leadArticle.category}
                </div>
                <div className="font-serif text-2xl font-semibold text-white leading-snug">
                  {leadArticle.authorName}
                </div>
                <div className="text-xs text-[#DCE4F0] tabular-nums">
                  Published {formatDate(leadArticle.publishedAt)} · {leadArticle.readTimeMinutes} min read
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                  <span className={`font-semibold ${getCategoryTheme(leadArticle.category).text}`}>
                    {leadArticle.category}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{leadArticle.readTimeMinutes} min read</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-[#0B1933] dark:text-[#E2E8F0]">
                    {leadArticle.creditCost} Credits ({formatNaira(leadArticle.nairaEquivalent)})
                  </span>
                </div>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#0B1933] dark:text-[#F8FAFC] leading-tight text-balance">
                  {leadArticle.title}
                </h2>
                <p className="text-sm sm:text-base text-[#374151] dark:text-[#CBD5E1] font-medium leading-relaxed">
                  {leadArticle.subtitle}
                </p>
                <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] leading-relaxed line-clamp-3">
                  {leadArticle.previewContent.split('\n\n')[0]}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[#E5E0D5] dark:border-[#1E2E4A]">
                <div className="text-xs text-[#4B5563] dark:text-[#94A3B8]">
                  {leadArticle.isUnlocked
                    ? 'Full access verified in your reader wallet.'
                    : 'Free preview available before unlocking.'}
                </div>
                <button
                  type="button"
                  onClick={() => onSelectArticle(leadArticle.id)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-[#FAF8F3] dark:text-[#0B1933] bg-[#0B1933] dark:bg-[#D4AF37] hover:bg-[#13325E] dark:hover:bg-[#E7C452] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {leadArticle.isUnlocked ? (
                    <>
                      <BookOpen className="w-4 h-4 text-[#F5D061] dark:text-[#0B1933]" />
                      <span>Read Full Dossier</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4 text-[#F5D061] dark:text-[#0B1933]" />
                      <span>Read Preview · {leadArticle.creditCost} Credits</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </article>
        ) : (
          <div className="p-10 text-center bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl space-y-2">
            <p className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
              No publications match this filter
            </p>
            <p className="text-sm text-[#6B7280] dark:text-[#94A3B8]">
              Try clearing the search query or switching to All Desks.
            </p>
          </div>
        )}

        {/* Tier 2: Secondary Features */}
        {secondaryArticles.length > 0 && (
          <div className="grid md:grid-cols-2 gap-6">
            {secondaryArticles.map((article) => {
              const theme = getCategoryTheme(article.category);
              return (
                <article
                  key={article.id}
                  className="rounded-xl border border-[#DCE4EE] dark:border-[#1E2E4A] bg-white dark:bg-[#0E192E] overflow-hidden flex flex-col justify-between transition-colors"
                >
                  <div className={`h-1.5 ${theme.bar}`} />
                  <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                        <span className={`font-semibold ${theme.text}`}>{article.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{article.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{article.readTimeMinutes} min read</span>
                      </div>
                      <h3 className="font-serif text-xl font-bold text-[#0B1933] dark:text-[#F8FAFC] leading-snug text-balance">
                        {article.title}
                      </h3>
                      <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] leading-relaxed line-clamp-3">
                        {article.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-4 pt-4 border-t border-[#E5E0D5] dark:border-[#1E2E4A]">
                      <span className="font-mono text-xs font-semibold text-[#0B1933] dark:text-[#E2E8F0] tabular-nums">
                        {article.isUnlocked
                          ? 'Unlocked'
                          : `${article.creditCost} Credits · ${formatNaira(article.nairaEquivalent)}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectArticle(article.id)}
                        className="px-4 py-2 text-xs font-semibold text-[#0B1933] dark:text-[#F5D061] border border-[#0B1933] dark:border-[#D4AF37]/60 hover:bg-[#0B1933] dark:hover:bg-[#D4AF37] hover:text-[#F5D061] dark:hover:text-[#0B1933] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {article.isUnlocked ? 'Open Article' : 'Preview & Unlock'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Tier 3: Department & Archive List */}
        {archiveArticles.length > 0 && (
          <div className="bg-white dark:bg-[#0E192E] border border-[#DCE4EE] dark:border-[#1E2E4A] rounded-xl overflow-hidden transition-colors">
            <div className="px-6 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A] flex items-center justify-between bg-gradient-to-r from-[#F8FAFC] to-[#FEF9EC] dark:from-[#0B1933] dark:to-[#13223D]">
              <h2 className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                Intelligence Archive &amp; Briefings
              </h2>
              <span className="text-xs font-mono text-[#0F766E] dark:text-[#2DD4BF] font-medium tabular-nums">
                {archiveArticles.length} publications
              </span>
            </div>
            <div className="divide-y divide-[#E5E0D5] dark:divide-[#1E2E4A]">
              {archiveArticles.map((article) => {
                const theme = getCategoryTheme(article.category);
                return (
                  <div
                    key={article.id}
                    className="px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F8FAFC] dark:hover:bg-[#13223D]/70 transition-colors"
                  >
                    <div className="space-y-1.5 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                        <span className={`font-semibold ${theme.text}`}>{article.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{article.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDate(article.publishedAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{article.readTimeMinutes} min read</span>
                      </div>
                      <h3 className="font-serif text-lg font-bold text-[#0B1933] dark:text-[#F8FAFC] leading-snug">
                        {article.title}
                      </h3>
                      <p className="text-sm text-[#4B5563] dark:text-[#94A3B8] line-clamp-2">
                        {article.subtitle}
                      </p>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                      <span className="font-mono text-xs font-semibold text-[#0B1933] dark:text-[#E2E8F0] tabular-nums">
                        {article.isUnlocked
                          ? 'Unlocked'
                          : `${article.creditCost} Credits (${formatNaira(article.nairaEquivalent)})`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectArticle(article.id)}
                        className="px-4 py-2 text-xs font-semibold text-[#0B1933] dark:text-[#E2E8F0] bg-[#F4F7FA] dark:bg-[#13223D] border border-[#CBD5E1] dark:border-[#253A5E] hover:bg-[#0B1933] dark:hover:bg-[#D4AF37] hover:text-[#F5D061] dark:hover:text-[#0B1933] hover:border-[#0B1933] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {article.isUnlocked ? 'Read Story' : 'Open Preview'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
