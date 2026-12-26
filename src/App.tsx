import React, { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { ArticleReaderModal } from './components/ArticleReaderModal.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { BuyCreditsModal } from './components/BuyCreditsModal.tsx';
import { CatalogView } from './components/CatalogView.tsx';
import { CreatorDashboard } from './components/CreatorDashboard.tsx';
import { ReaderDashboard } from './components/ReaderDashboard.tsx';
import { ReferralView } from './components/ReferralView.tsx';
import { type ActiveView, TopBar } from './components/TopBar.tsx';
import { api, type ResolvedReferralInfo, setAuthToken } from './lib/api.ts';
import { OFFICIAL_DOMAIN } from './lib/walletEngine.ts';
import type { ArticleSummary, CreditPackage, UserProfile, WalletSummary } from './types/mms.ts';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('mmsplus_theme') === 'dark' ? 'dark' : 'light';
    }
    return 'light';
  });
  const [activeView, setActiveView] = useState<ActiveView>('publications');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [articles, setArticles] = useState<ArticleSummary[]>([]);
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [creditValueNaira, setCreditValueNaira] = useState<number>(10);
  const [referrerBonusCredits, setReferrerBonusCredits] = useState<number>(15);
  const [referredWelcomeCredits, setReferredWelcomeCredits] = useState<number>(10);
  const [pendingInvite, setPendingInvite] = useState<ResolvedReferralInfo | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(true);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);

  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register'>('login');
  const [authDefaultRole, setAuthDefaultRole] = useState<'reader' | 'publisher' | 'creator'>('reader');
  const [authPrefillRef, setAuthPrefillRef] = useState<string>('');
  const [buyCreditsOpen, setBuyCreditsOpen] = useState<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('mmsplus_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const openAuthModal = useCallback(
    (
      mode: 'login' | 'register' = 'login',
      prefillRefCode?: string,
      role?: 'reader' | 'publisher' | 'creator'
    ) => {
      setAuthModalTab(mode);
      setAuthPrefillRef(prefillRefCode ?? '');
      setAuthDefaultRole(role ?? 'reader');
      setAuthModalOpen(true);
    },
    []
  );

  const refreshPublicData = useCallback(async () => {
    try {
      const [artRes, pkgRes] = await Promise.all([api.getArticles(), api.getPackages()]);
      setArticles(artRes.articles);
      setCreditValueNaira(artRes.settings.creditValueNaira);
      setReferrerBonusCredits(artRes.settings.referrerBonusCredits ?? 15);
      setReferredWelcomeCredits(artRes.settings.referredWelcomeCredits ?? 10);
      setPackages(pkgRes.packages);
    } catch {
      // Handled gracefully
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    refreshPublicData();
  }, [refreshPublicData, user?.id, refreshTrigger]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const refParam = params.get('ref')?.trim();
    if (!refParam) return;
    let cancelled = false;
    api
      .resolveReferralCode(refParam)
      .then((info) => {
        if (!cancelled) {
          setPendingInvite(info);
          setAuthPrefillRef(info.referralCode);
        }
      })
      .catch(() => {
        // Ignore unknown referral codes
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthenticated = (payload: {
    token: string;
    user: UserProfile;
    wallet: WalletSummary;
  }) => {
    setAuthToken(payload.token);
    setUser(payload.user);
    setWallet(payload.wallet);
    setPendingInvite(null);
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleQuickDemoLogin = async (demoUserId: string, targetView?: ActiveView) => {
    try {
      const res = await api.demoLogin(demoUserId);
      handleAuthenticated(res);
      if (targetView) setActiveView(targetView);
    } catch {
      openAuthModal('login');
    }
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    setWallet(null);
    setActiveView('publications');
    setRefreshTrigger((prev) => prev + 1);
  };

  const handleWalletUpdated = (nextWallet: WalletSummary) => {
    setWallet(nextWallet);
    setRefreshTrigger((prev) => prev + 1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F3] dark:bg-[#070E1D] text-[#111827] dark:text-[#F1F5F9] transition-colors">
      <TopBar
        activeView={activeView}
        onNavigate={setActiveView}
        user={user}
        wallet={wallet}
        theme={theme}
        onToggleTheme={toggleTheme}
        onOpenBuyCredits={() => {
          if (!user) {
            openAuthModal('login');
          } else {
            setBuyCreditsOpen(true);
          }
        }}
        onOpenAuth={() => openAuthModal('login')}
        onOpenRegister={(role) => openAuthModal('register', undefined, role ?? 'reader')}
        onSignOut={handleSignOut}
      />

      {/* Mobile Navigation Bar */}
      <nav
        aria-label="Mobile workspace navigation"
        className="md:hidden bg-white dark:bg-[#0E192E] border-b border-[#E5E0D5] dark:border-[#1E2E4A] px-3 py-2 flex flex-wrap items-center gap-1.5 transition-colors"
      >
        {(
          [
            { id: 'publications', label: 'Publications' },
            { id: 'wallet', label: 'Wallet' },
            { id: 'referrals', label: 'Refer & Earn' },
            { id: 'creator', label: 'Creator' },
            { id: 'admin', label: 'Admin' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveView(item.id)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap cursor-pointer ${
              activeView === item.id
                ? 'bg-[#0B1933] dark:bg-[#D4AF37] text-[#D4AF37] dark:text-[#0B1933]'
                : 'text-[#4B5563] dark:text-[#CBD5E1] bg-[#FAF8F3] dark:bg-[#13223D]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <main className="flex-1">
        {loadingCatalog && articles.length === 0 ? (
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-16 text-center text-sm text-[#6B7280] dark:text-[#94A3B8]">
            Loading MMS PLUS publications...
          </div>
        ) : activeView === 'publications' ? (
          <CatalogView
            articles={articles}
            creditValueNaira={creditValueNaira}
            user={user}
            wallet={wallet}
            pendingInvite={pendingInvite}
            onSelectArticle={(id) => setSelectedArticleId(id)}
            onOpenBuyCredits={() => {
              if (!user) {
                openAuthModal('login');
              } else {
                setBuyCreditsOpen(true);
              }
            }}
            onOpenAuth={openAuthModal}
            onOpenWallet={() => setActiveView('wallet')}
            onOpenStudio={() => setActiveView('creator')}
            onSignOut={handleSignOut}
            onQuickSwitchDemo={(id) => handleQuickDemoLogin(id)}
          />
        ) : activeView === 'wallet' ? (
          <ReaderDashboard
            user={user}
            wallet={wallet}
            onWalletUpdated={handleWalletUpdated}
            onOpenBuyCredits={() => setBuyCreditsOpen(true)}
            onOpenAuth={() => openAuthModal('register', undefined, 'reader')}
            onSelectArticle={(id) => setSelectedArticleId(id)}
            refreshTrigger={refreshTrigger}
          />
        ) : activeView === 'referrals' ? (
          <ReferralView
            user={user}
            creditValueNaira={creditValueNaira}
            referrerBonusCredits={referrerBonusCredits}
            referredWelcomeCredits={referredWelcomeCredits}
            onOpenAuth={openAuthModal}
            onQuickSwitchReader={() => handleQuickDemoLogin('usr-reader-active', 'referrals')}
            refreshTrigger={refreshTrigger}
          />
        ) : activeView === 'creator' ? (
          <CreatorDashboard
            user={user}
            onOpenAuth={() => openAuthModal('register', undefined, 'publisher')}
            onQuickSwitchCreator={() => handleQuickDemoLogin('usr-creator-chidi', 'creator')}
            onQuickSwitchPublisher={() => handleQuickDemoLogin('usr-publisher-lagos', 'creator')}
            onArticlePublished={() => setRefreshTrigger((prev) => prev + 1)}
          />
        ) : (
          <AdminDashboard
            user={user}
            onOpenAuth={() => openAuthModal('login')}
            onQuickSwitchAdmin={() => handleQuickDemoLogin('usr-admin-ngozi', 'admin')}
            onSettingsChanged={() => setRefreshTrigger((prev) => prev + 1)}
          />
        )}
      </main>

      <footer className="bg-[#0B1933] dark:bg-[#050B16] text-[#D6CEBE] border-t border-[#D4AF37]/30 py-6 transition-colors">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-serif font-bold text-[#F5D061]">MMS PLUS</span>
            <span aria-hidden="true">·</span>
            <span>Read. Engage. Monetize</span>
            <span aria-hidden="true">·</span>
            <a
              href={OFFICIAL_DOMAIN}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[#99F6E4] hover:text-white underline underline-offset-2"
            >
              {OFFICIAL_DOMAIN}
            </a>
          </div>
          <div>80% Creator Share · 20% Platform Commission</div>
        </div>
      </footer>

      <ArticleReaderModal
        articleId={selectedArticleId}
        onClose={() => setSelectedArticleId(null)}
        user={user}
        wallet={wallet}
        onWalletUpdated={handleWalletUpdated}
        onArticleUnlocked={() => setRefreshTrigger((prev) => prev + 1)}
        onOpenBuyCredits={() => {
          if (!user) {
            openAuthModal('login');
          } else {
            setBuyCreditsOpen(true);
          }
        }}
        onOpenAuth={() => openAuthModal('login')}
      />

      <BuyCreditsModal
        isOpen={buyCreditsOpen}
        onClose={() => setBuyCreditsOpen(false)}
        packages={packages}
        creditValueNaira={creditValueNaira}
        wallet={wallet}
        onWalletUpdated={handleWalletUpdated}
        onNeedAuth={() => openAuthModal('login')}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
        defaultTab={authModalTab}
        defaultRole={authDefaultRole}
        initialReferralCode={authPrefillRef}
      />
    </div>
  );
}
