import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Gift, Search, X } from 'lucide-react';
import { ArticleCard } from '../components/ArticleCard.tsx';
import { Alert, Button, EmptyState, errorMessage, Page, Spinner } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { getCategoryTheme } from '../lib/categoryTheme.ts';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';
import { useSession } from '../lib/session.tsx';
import { ARTICLE_CATEGORIES, type ArticleSummary } from '../types/mms.ts';

const PAGE_SIZE = 12;

export function CatalogPage() {
  useDocumentTitle(null);
  const { user, wallet, pendingInvite, openAuth, openBuyCredits, settings } = useSession();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const category = params.get('category') ?? '';
  const [draft, setDraft] = useState(q);
  const [articles, setArticles] = useState<ArticleSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  useEffect(() => setDraft(q), [q]);

  useEffect(() => {
    const id = ++requestId.current;
    setArticles(null);
    setError(null);
    api
      .articles({ q, category, limit: PAGE_SIZE, offset: 0 })
      .then((r) => {
        if (id !== requestId.current) return;
        setArticles(r.articles);
        setTotal(r.total);
      })
      .catch((err) => id === requestId.current && setError(errorMessage(err)));
  }, [q, category, user?.id]);

  // Search as you type, with a short pause.
  useEffect(() => {
    if (draft === q) return;
    const t = setTimeout(() => update({ q: draft.trim() }), 350);
    return () => clearTimeout(t);
  }, [draft]);

  const update = (next: { q?: string; category?: string }) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) (v ? p.set(k, v) : p.delete(k));
    setParams(p, { replace: true });
  };

  const loadMore = async () => {
    if (!articles) return;
    setLoadingMore(true);
    try {
      const r = await api.articles({ q, category, limit: PAGE_SIZE, offset: articles.length });
      setArticles([...articles, ...r.articles]);
      setTotal(r.total);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const browsing = !q && !category;
  const featured = browsing ? (articles ?? []).filter((a) => a.isFeatured).slice(0, 2) : [];
  const rest = (articles ?? []).filter((a) => !featured.includes(a));

  return (
    <>
      <section className="bg-[#0B1933] dark:bg-[#050B16] text-[#FAF8F3] border-b border-[#D4AF37]/40">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 sm:py-14">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#F5D061]">Maritime · Trade · Business intelligence</div>
          <h1 className="mt-3 text-3xl sm:text-5xl font-bold leading-tight max-w-3xl">Read. Engage. Monetize.</h1>
          <p className="mt-3 text-sm sm:text-base text-[#D6CEBE] max-w-2xl">
            Pay only for the stories you read. Top up a prepaid credit wallet, unlock articles one at a time, and 80% of every read goes to the
            writer.
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {user ? (
              <Button variant="gold" onClick={openBuyCredits}>
                {wallet ? `Top up · ${wallet.totalCredits} credits now` : 'Buy credits'}
              </Button>
            ) : (
              <>
                <Button variant="gold" onClick={() => openAuth('register', 'reader')}>
                  Start reading
                </Button>
                <Button variant="secondary" onClick={() => openAuth('register', 'creator')}>
                  Write for MMS PLUS
                </Button>
              </>
            )}
          </div>
          {settings && (
            <p className="mt-4 text-xs text-[#9FB0C8]">
              1 credit = ₦{settings.creditValueNaira} · stories from {Math.min(...Object.values(settings.categoryCredits))} credits · free preview on
              every story
            </p>
          )}
        </div>
      </section>

      <Page>
        {!user && pendingInvite && (
          <Alert tone="success" className="mb-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                <Gift className="inline w-4 h-4 mr-1" />
                <strong>{pendingInvite.referrerName}</strong> invited you. Sign up to get {pendingInvite.referredWelcomeCredits} welcome credits.
              </span>
              <Button size="sm" onClick={() => openAuth('register', 'reader')}>
                Claim credits
              </Button>
            </div>
          </Alert>
        )}
        {user && wallet?.isExhausted && (
          <Alert tone="warning" className="mb-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Your reading credits have run out. Top up to keep unlocking stories; previews stay free.</span>
              <Button size="sm" variant="gold" onClick={openBuyCredits}>
                Buy credits
              </Button>
            </div>
          </Alert>
        )}

        <div className="flex flex-col sm:flex-row gap-3 sm:items-center mb-4">
          <label className="relative flex-1">
            <span className="sr-only">Search stories</span>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#9CA3AF]" />
            <input
              type="search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Search stories, topics or writers"
              className="w-full rounded-lg border border-[#D6CEBE] bg-white pl-9 pr-9 py-2.5 text-sm dark:bg-[#091326] dark:border-[#24365A] focus:outline-none focus:border-[#0B1933] dark:focus:border-[#D4AF37]"
            />
            {draft && (
              <button type="button" aria-label="Clear search" onClick={() => setDraft('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </label>
        </div>
        <div className="flex flex-wrap gap-2 mb-6" role="group" aria-label="Filter by category">
          <CategoryChip active={!category} onClick={() => update({ category: '' })} label="All" />
          {ARTICLE_CATEGORIES.map((c) => (
            <CategoryChip key={c} active={category === c} onClick={() => update({ category: c })} label={c} color={getCategoryTheme(c).text} />
          ))}
        </div>

        {error && <Alert tone="error" className="mb-4">{error}</Alert>}
        {!articles ? (
          <Spinner label="Loading stories…" />
        ) : articles.length === 0 ? (
          <EmptyState title="No stories match">Try a different search or category.</EmptyState>
        ) : (
          <>
            {!browsing && (
              <p className="text-sm text-[#6B7280] dark:text-[#94A3B8] mb-3">
                {total} {total === 1 ? 'story' : 'stories'}
                {q ? ` for “${q}”` : ''}
                {category ? ` in ${category}` : ''}
              </p>
            )}
            {featured.length > 0 && (
              <div className="grid md:grid-cols-2 gap-4 mb-4">
                {featured.map((a) => (
                  <ArticleCard key={a.id} article={a} featured />
                ))}
              </div>
            )}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {rest.map((a) => (
                <ArticleCard key={a.id} article={a} />
              ))}
            </div>
            {articles.length < total && (
              <div className="mt-8 text-center">
                <Button variant="secondary" onClick={loadMore} loading={loadingMore}>
                  Load more stories
                </Button>
              </div>
            )}
          </>
        )}
      </Page>
    </>
  );
}

function CategoryChip({ active, onClick, label, color }: { active: boolean; onClick: () => void; label: string; color?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer ${
        active
          ? 'bg-[#0B1933] text-[#F5E6B8] border-[#0B1933] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:border-[#D4AF37]'
          : `bg-white dark:bg-[#0E192E] border-[#E5E0D5] dark:border-[#1E2E4A] ${color ?? ''}`
      }`}
    >
      {label}
    </button>
  );
}
