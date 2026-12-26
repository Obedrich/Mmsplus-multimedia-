import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ArticleCard, CategoryLabel } from '../components/ArticleCard.tsx';
import { Avatar, buttonClass, EmptyState, Page, SectionTitle, Skeleton } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { date } from '../lib/format.ts';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';
import type { ArticleCategory, ArticleSummary, AuthorProfile } from '../types/mms.ts';

const ROLE_LINE: Record<string, string> = {
  creator: 'Independent writer',
  publisher: 'Publisher',
  admin: 'MMS PLUS editorial',
  reader: 'Contributor',
};

export function AuthorPage() {
  const { id = '' } = useParams();
  const [data, setData] = useState<{ author: AuthorProfile; articles: ArticleSummary[] } | null>(null);
  const [missing, setMissing] = useState(false);
  useDocumentTitle(data?.author.name);

  useEffect(() => {
    setData(null);
    setMissing(false);
    api.author(id).then(setData).catch(() => setMissing(true));
  }, [id]);

  if (missing)
    return (
      <Page narrow>
        <EmptyState
          title="We couldn't find that writer"
          action={
            <Link to="/" className={buttonClass('primary')}>
              Back to stories
            </Link>
          }
        >
          The profile may have moved, or the link is mistyped.
        </EmptyState>
      </Page>
    );

  if (!data)
    return (
      <div className="border-b border-line">
        <div className="max-w-page mx-auto px-5 sm:px-8 py-14 flex gap-6 items-center">
          <Skeleton className="w-28 h-28 rounded-full" />
          <div className="space-y-3 flex-1">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-10 w-72" />
            <Skeleton className="h-4 w-full max-w-lg" />
          </div>
        </div>
      </div>
    );

  const { author, articles } = data;
  const sections = [...new Set(articles.map((a) => a.category))] as ArticleCategory[];
  const firstName = author.name.replace(/^(dr|mr|mrs|ms|engr|prof|capt)\.?\s+/i, '').split(/\s+/)[0];

  return (
    <>
      <header className="relative overflow-hidden border-b border-line bg-surface">
        <div className="absolute inset-y-0 right-0 w-1/2 opacity-60 [mask-image:linear-gradient(to_left,black,transparent)] pointer-events-none" aria-hidden="true">
          <svg className="w-full h-full text-line" preserveAspectRatio="xMaxYMid slice" viewBox="0 0 600 300">
            {Array.from({ length: 9 }, (_, i) => (
              <circle key={i} cx="560" cy="150" r={40 + i * 34} fill="none" stroke="currentColor" strokeDasharray={i % 2 ? '2 6' : undefined} />
            ))}
          </svg>
        </div>
        <div className="relative max-w-page mx-auto px-5 sm:px-8 py-12 sm:py-16 grid md:grid-cols-[auto_minmax(0,1fr)_auto] gap-7 md:gap-10 items-center">
          <div className="rounded-full p-1 ring-1 ring-brass/60 w-fit">
            {author.avatarUrl ? (
              <img src={author.avatarUrl} alt="" className="w-24 h-24 sm:w-28 sm:h-28 rounded-full object-cover" />
            ) : (
              <Avatar name={author.name} size={112} className="font-serif" />
            )}
          </div>
          <div className="min-w-0">
            <div className="eyebrow text-brass-ink">{ROLE_LINE[author.role] ?? 'Writer'}</div>
            <h1 className="mt-2 text-[38px] sm:text-[48px] leading-[1.02] font-medium text-ink text-balance">{author.name}</h1>
            {author.bio && <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-ink-2 text-pretty">{author.bio}</p>}
            {sections.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
                {sections.map((c) => (
                  <CategoryLabel key={c} category={c} />
                ))}
              </div>
            )}
          </div>
          <dl className="flex md:flex-col gap-8 md:gap-5 md:pl-10 md:border-l border-line">
            <div>
              <dt className="eyebrow text-ink-3">Stories</dt>
              <dd className="mt-1 font-serif text-[34px] leading-none text-ink tabular-nums">{author.articleCount}</dd>
            </div>
            <div>
              <dt className="eyebrow text-ink-3">Writing here since</dt>
              <dd className="mt-1.5 text-[15px] font-medium text-ink">{date(author.joinedAt)}</dd>
            </div>
          </dl>
        </div>
      </header>

      <Page>
        <SectionTitle title={`Stories by ${firstName}`} />
        {articles.length === 0 ? (
          <EmptyState title="No published stories yet">When {firstName} publishes, new stories will appear here first.</EmptyState>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-10">
            {articles.map((a, i) => (
              <ArticleCard key={a.id} article={a} index={i} />
            ))}
          </div>
        )}
      </Page>
    </>
  );
}
