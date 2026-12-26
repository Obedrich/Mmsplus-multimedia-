import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Link, Outlet, Route, Routes, useLocation } from 'react-router';
import { AuthModal } from './components/AuthModal.tsx';
import { BuyCreditsModal } from './components/BuyCreditsModal.tsx';
import { TopBar } from './components/TopBar.tsx';
import { Button, EmptyState, Page, Spinner } from './components/ui.tsx';
import { api } from './lib/api.ts';
import { isPublisherRole, SessionProvider, useSession } from './lib/session.tsx';
import { OFFICIAL_DOMAIN } from './lib/walletEngine.ts';
import { AccountPage, ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from './pages/AccountPages.tsx';
import { AuthorPage } from './pages/AuthorPage.tsx';
import { BookmarksPage } from './pages/BookmarksPage.tsx';
import { CatalogPage } from './pages/CatalogPage.tsx';
import { PaymentCallbackPage } from './pages/PaymentCallbackPage.tsx';
import { ReferralsPage } from './pages/ReferralsPage.tsx';
import { WalletPage } from './pages/WalletPage.tsx';
import type { UserRole } from './types/mms.ts';

// Loaded on demand: the article reader (Markdown renderer) and the writer and admin screens.
const ArticlePage = lazy(() => import('./pages/ArticlePage.tsx').then((m) => ({ default: m.ArticlePage })));
const AdminPage = lazy(() => import('./pages/admin/AdminPage.tsx').then((m) => ({ default: m.AdminPage })));
const StudioPage = lazy(() => import('./pages/StudioPage.tsx').then((m) => ({ default: m.StudioPage })));
const ArticleEditorPage = lazy(() => import('./pages/ArticleEditorPage.tsx').then((m) => ({ default: m.ArticleEditorPage })));

export default function App() {
  return (
    <BrowserRouter>
      <SessionProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<CatalogPage />} />
            <Route path="articles/:slug" element={<ArticlePage />} />
            <Route path="authors/:id" element={<AuthorPage />} />
            <Route path="payments/callback" element={<PaymentCallbackPage />} />
            <Route path="verify-email" element={<VerifyEmailPage />} />
            <Route path="forgot-password" element={<ForgotPasswordPage />} />
            <Route path="reset-password" element={<ResetPasswordPage />} />
            <Route element={<RequireAuth />}>
              <Route path="wallet" element={<WalletPage />} />
              <Route path="bookmarks" element={<BookmarksPage />} />
              <Route path="referrals" element={<ReferralsPage />} />
              <Route path="account" element={<AccountPage />} />
            </Route>
            <Route element={<RequireAuth roles={['creator', 'publisher', 'admin']} />}>
              <Route path="studio" element={<StudioPage />} />
              <Route path="studio/articles/new" element={<ArticleEditorPage />} />
              <Route path="studio/articles/:id/edit" element={<ArticleEditorPage />} />
            </Route>
            <Route element={<RequireAuth roles={['admin']} />}>
              <Route path="admin" element={<AdminPage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </SessionProvider>
    </BrowserRouter>
  );
}

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    window.localStorage.getItem('mmsplus_theme') === 'dark' ||
    (!window.localStorage.getItem('mmsplus_theme') && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
      ? 'dark'
      : 'light'
  );
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('mmsplus_theme', theme);
  }, [theme]);
  return { theme, toggle: useCallback(() => setTheme((t) => (t === 'light' ? 'dark' : 'light')), []) };
}

function Layout() {
  const { theme, toggle } = useTheme();
  const { pathname } = useLocation();
  useEffect(() => window.scrollTo(0, 0), [pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F3] dark:bg-[#070E1D] text-[#111827] dark:text-[#F1F5F9] transition-colors">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>
      <TopBar theme={theme} onToggleTheme={toggle} />
      <VerifyEmailBanner />
      <main id="main" className="flex-1">
        <Suspense fallback={<Page><Spinner /></Page>}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
      <AuthModal />
      <BuyCreditsModal />
    </div>
  );
}

function RequireAuth({ roles }: { roles?: UserRole[] }) {
  const { user, loading, openAuth } = useSession();
  if (loading) return <Page><Spinner /></Page>;
  if (!user) {
    return (
      <Page narrow>
        <EmptyState title="Please sign in" action={<Button onClick={() => openAuth('login')}>Sign in</Button>}>
          You need an MMS PLUS account to see this page.
        </EmptyState>
      </Page>
    );
  }
  if (roles && !roles.includes(user.role)) {
    return (
      <Page narrow>
        <EmptyState
          title={roles.includes('admin') && roles.length === 1 ? 'Admins only' : 'For creators and publishers'}
          action={!isPublisherRole(user.role) && roles.includes('creator') ? <Link to="/account" className="text-sm font-semibold underline">Account settings</Link> : undefined}
        >
          {roles.length === 1 ? 'This area is for the MMS PLUS team.' : 'Sign up as a creator or publisher to write for MMS PLUS. Ask the team to switch an existing reader account.'}
        </EmptyState>
      </Page>
    );
  }
  return <Outlet />;
}

function VerifyEmailBanner() {
  const { user } = useSession();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  if (!user || user.emailVerified) return null;
  const resend = async () => {
    setState('sending');
    try {
      await api.resendVerification();
      setState('sent');
    } catch {
      setState('error');
    }
  };
  return (
    <div className="bg-[#FFFBEB] dark:bg-[#422006] border-b border-[#FDE68A] dark:border-[#92400E] text-[#92400E] dark:text-[#FDE68A] text-xs sm:text-sm">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2">
        <span>Please confirm your email address ({user.email}). We sent you a link.</span>
        {state === 'sent' ? (
          <span className="font-semibold">New link sent. Check your inbox.</span>
        ) : (
          <button type="button" onClick={resend} disabled={state === 'sending'} className="font-semibold underline cursor-pointer disabled:opacity-60">
            {state === 'error' ? 'Couldn’t send. Try again' : state === 'sending' ? 'Sending…' : 'Resend email'}
          </button>
        )}
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer className="bg-[#0B1933] dark:bg-[#050B16] text-[#D6CEBE] border-t border-[#D4AF37]/30 py-6">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-serif font-bold text-[#F5D061]">MMS PLUS</span>
          <span aria-hidden="true">·</span>
          <span>Read. Engage. Monetize</span>
          <span aria-hidden="true">·</span>
          <a href={OFFICIAL_DOMAIN} className="font-mono text-[#99F6E4] hover:text-white underline underline-offset-2">
            {OFFICIAL_DOMAIN.replace(/^https?:\/\//, '')}
          </a>
        </div>
        <div>80% to creators · 20% platform · Payments by Paystack</div>
      </div>
    </footer>
  );
}

function NotFound() {
  return (
    <Page narrow>
      <EmptyState title="Page not found" action={<Link to="/" className="text-sm font-semibold underline">Back to publications</Link>}>
        The link may be broken or the page may have moved.
      </EmptyState>
    </Page>
  );
}
