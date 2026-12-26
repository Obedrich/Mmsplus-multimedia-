import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ArticleCard } from '../components/ArticleCard.tsx';
import { Alert, EmptyState, errorMessage, Page, PageHeader, Spinner } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';
import type { ArticleSummary } from '../types/mms.ts';

export function BookmarksPage() {
  useDocumentTitle('Saved stories');
  const [articles, setArticles] = useState<ArticleSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api.bookmarks().then((r) => setArticles(r.articles)).catch((err) => setError(errorMessage(err)));
  }, []);
  return (
    <Page>
      <PageHeader title="Saved stories" eyebrow="Reading list">Stories you bookmarked to read later.</PageHeader>
      {error && <Alert tone="error">{error}</Alert>}
      {!articles ? (
        !error && <Spinner />
      ) : articles.length === 0 ? (
        <EmptyState title="Nothing saved yet" action={<Link to="/" className="text-sm font-semibold underline">Browse stories</Link>}>
          Use the Save button on any story to add it here.
        </EmptyState>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {articles.map((a) => (
            <ArticleCard key={a.id} article={a} />
          ))}
        </div>
      )}
    </Page>
  );
}
