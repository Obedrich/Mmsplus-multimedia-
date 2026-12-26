import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArticleCard } from '../components/ArticleCard.tsx';
import { Alert, buttonClass, EmptyState, errorMessage, Page, PageHeader, Skeleton } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { plural } from '../lib/format.ts';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';
import type { ArticleSummary } from '../types/mms.ts';

/** A bookmark ribbon over a stack of pages, for the empty reading list. */
function SavedArt() {
  return (
    <svg viewBox="0 0 140 96" className="w-32 mx-auto mb-4 text-ink-3" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <rect x="30" y="18" width="62" height="70" rx="4" strokeOpacity=".35" transform="rotate(-6 61 53)" />
        <rect x="40" y="12" width="62" height="70" rx="4" fill="var(--surface)" />
        <path d="M50 30 H86 M50 38 H92 M50 46 H80" />
        <path d="M50 58 H74 M50 66 H82" strokeOpacity=".35" strokeDasharray="2 4" />
      </g>
      <path d="M88 4 H104 V34 L96 28 L88 34 Z" fill="var(--brass)" />
    </svg>
  );
}

export function BookmarksPage() {
  useDocumentTitle('Saved stories');
  const [articles, setArticles] = useState<ArticleSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.bookmarks().then((r) => setArticles(r.articles)).catch((err) => setError(errorMessage(err)));
  }, []);

  const locked = articles?.filter((a) => !a.isUnlocked).length ?? 0;

  return (
    <Page>
      <PageHeader eyebrow="Reading list" title="Saved stories">
        {articles && articles.length > 0
          ? `${plural(articles.length, 'story', 'stories')} saved${locked ? `, ${locked} still to unlock` : ''}. Save any story to read it later.`
          : 'Stories you bookmark to read later.'}
      </PageHeader>
      {error && <Alert tone="error">{error}</Alert>}
      {!articles ? (
        !error && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
            {[0, 1, 2].map((i) => (
              <div key={i} className="space-y-3">
                <Skeleton className="aspect-[16/10]" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-6 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </div>
            ))}
          </div>
        )
      ) : articles.length === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          art={<SavedArt />}
          action={
            <Link to="/" className={buttonClass('primary')}>
              Browse stories
            </Link>
          }
        >
          Tap Save on any story and it will wait for you here, whether or not you have unlocked it.
        </EmptyState>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
          {articles.map((a, i) => (
            <ArticleCard key={a.id} article={a} index={i} />
          ))}
        </div>
      )}
    </Page>
  );
}
