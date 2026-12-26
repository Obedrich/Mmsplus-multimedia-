import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { ArticleCard } from '../components/ArticleCard.tsx';
import { EmptyState, Page, Spinner } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { date, plural } from '../lib/format.ts';
import { getAccountRoleDisplay } from '../lib/walletEngine.ts';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';
import type { ArticleSummary, AuthorProfile } from '../types/mms.ts';

export function AuthorPage() {
  const { id = '' } = useParams();
  const [data, setData] = useState<{ author: AuthorProfile; articles: ArticleSummary[] } | null>(null);
  const [missing, setMissing] = useState(false);
  useDocumentTitle(data?.author.name);

  useEffect(() => {
    setData(null);
    api.author(id).then(setData).catch(() => setMissing(true));
  }, [id]);

  if (missing) return <Page narrow><EmptyState title="Author not found" /></Page>;
  if (!data) return <Page><Spinner /></Page>;
  const { author, articles } = data;
  const initials = author.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <Page>
      <div className="flex flex-col sm:flex-row gap-5 items-start mb-8">
        {author.avatarUrl ? (
          <img src={author.avatarUrl} alt="" className="w-20 h-20 rounded-full object-cover border-2 border-[#D4AF37]" />
        ) : (
          <div className="w-20 h-20 rounded-full bg-[#0B1933] text-[#F5D061] flex items-center justify-center font-serif text-2xl font-bold border-2 border-[#D4AF37]">
            {initials}
          </div>
        )}
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#2DD4BF]">
            {getAccountRoleDisplay(author.role).accountLabel}
          </div>
          <h1 className="text-3xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">{author.name}</h1>
          {author.bio && <p className="mt-2 text-[#4B5563] dark:text-[#94A3B8] max-w-2xl">{author.bio}</p>}
          <p className="mt-2 text-xs text-[#6B7280] dark:text-[#94A3B8]">
            {plural(author.articleCount, 'story', 'stories')} · writing on MMS PLUS since {date(author.joinedAt)}
          </p>
        </div>
      </div>
      {articles.length === 0 ? (
        <EmptyState title="No published stories yet" />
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
