import { Link } from 'react-router';
import { Bookmark, CheckCircle2, Clock, Lock, MessageSquare } from 'lucide-react';
import { getCategoryTheme } from '../lib/categoryTheme.ts';
import { date, naira } from '../lib/format.ts';
import type { ArticleSummary } from '../types/mms.ts';
import { stripMarkdown } from '../lib/text.ts';

export function ArticleCard({ article, featured = false }: { article: ArticleSummary; featured?: boolean }) {
  const theme = getCategoryTheme(article.category);
  return (
    <article
      className={`group relative flex flex-col rounded-xl border bg-white dark:bg-[#0E192E] overflow-hidden transition-shadow hover:shadow-lg ${
        featured ? 'border-[#D4AF37]/60' : 'border-[#E5E0D5] dark:border-[#1E2E4A]'
      }`}
    >
      <div className={`h-1 ${theme.bar}`} />
      {article.coverImageUrl && (
        <img src={article.coverImageUrl} alt="" loading="lazy" className="w-full aspect-[16/8] object-cover border-b border-[#E5E0D5] dark:border-[#1E2E4A]" />
      )}
      <div className="flex flex-col flex-1 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className={`font-semibold uppercase tracking-wider ${theme.text}`}>{article.category}</span>
          <span className="inline-flex items-center gap-2 text-[#6B7280] dark:text-[#94A3B8]">
            {article.isBookmarked && <Bookmark className="w-3.5 h-3.5 fill-current text-[#D4AF37]" aria-label="Saved" />}
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" /> {article.readTimeMinutes} min
            </span>
          </span>
        </div>
        <h3 className={`mt-2 font-serif font-bold text-[#0B1933] dark:text-[#F8FAFC] leading-snug ${featured ? 'text-xl sm:text-2xl' : 'text-lg'}`}>
          <Link to={`/articles/${article.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {article.title}
          </Link>
        </h3>
        <p className="mt-1.5 text-sm text-[#4B5563] dark:text-[#94A3B8] line-clamp-3">{article.subtitle || stripMarkdown(article.previewContent)}</p>
        <div className="mt-auto pt-4 flex items-center justify-between gap-2 text-xs">
          <span className="text-[#374151] dark:text-[#CBD5E1] truncate">
            <Link to={`/authors/${article.authorId}`} className="relative z-10 font-semibold hover:underline">
              {article.authorName}
            </Link>
            <span className="text-[#9CA3AF]"> · {date(article.publishedAt)}</span>
          </span>
          <span className="flex items-center gap-2 shrink-0">
            {article.commentCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[#6B7280] dark:text-[#94A3B8]">
                <MessageSquare className="w-3 h-3" /> {article.commentCount}
              </span>
            )}
            {article.isUnlocked ? (
              <span className="inline-flex items-center gap-1 font-semibold text-[#166534] dark:text-[#86EFAC]">
                <CheckCircle2 className="w-3.5 h-3.5" /> Unlocked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#0B1933] dark:text-[#F5D061]" title={`${naira(article.nairaEquivalent)}`}>
                <Lock className="w-3 h-3" /> {article.creditCost} cr
              </span>
            )}
          </span>
        </div>
      </div>
    </article>
  );
}
