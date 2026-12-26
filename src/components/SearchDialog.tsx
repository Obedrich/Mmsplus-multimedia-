import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowRight, CornerDownLeft, Loader2, Search } from 'lucide-react';
import { CategoryLabel, PriceTag } from './ArticleCard.tsx';
import { useBackdropClose } from './ui.tsx';
import { api } from '../lib/api.ts';
import { getCategoryTheme } from '../lib/categoryTheme.ts';
import { ARTICLE_CATEGORIES, type ArticleSummary } from '../types/mms.ts';

/** Quick search over published stories, opened from the top bar or with "/" and ⌘K. */
export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<ArticleSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const backdrop = useBackdropClose(onClose);

  useEffect(() => {
    if (!open) return;
    setQ('');
    setResults(null);
    setActive(0);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    setTimeout(() => inputRef.current?.focus(), 10);
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (!term) {
      setResults(null);
      return;
    }
    setBusy(true);
    const t = setTimeout(() => {
      api
        .articles({ q: term, limit: 6, offset: 0 })
        .then((r) => {
          setResults(r.articles);
          setTotal(r.total);
          setActive(0);
        })
        .catch(() => setResults([]))
        .finally(() => setBusy(false));
    }, 220);
    return () => clearTimeout(t);
  }, [q]);

  if (!open) return null;

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') onClose();
    if (!results?.length) {
      if (e.key === 'Enter' && q.trim()) go(`/?q=${encodeURIComponent(q.trim())}`);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (active < results.length) go(`/articles/${results[active].slug}`);
      else go(`/?q=${encodeURIComponent(q.trim())}`);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#050b16]/60 backdrop-blur-[3px] px-3 pt-[10vh]" {...backdrop}>
      <div role="dialog" aria-modal="true" aria-label="Search stories" className="mx-auto max-w-2xl rounded-2xl bg-surface border border-line shadow-[0_30px_80px_-20px_rgb(5_11_22/0.6)] overflow-hidden animate-fade-up">
        <div className="flex items-center gap-3 px-5 border-b border-line">
          {busy ? <Loader2 className="w-5 h-5 text-ink-3 animate-spin" /> : <Search className="w-5 h-5 text-ink-3" />}
          <input
            ref={inputRef}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search stories, ports, topics or writers"
            aria-label="Search stories"
            className="flex-1 h-16 bg-transparent text-[17px] text-ink placeholder:text-ink-4 focus:outline-none"
          />
          <kbd className="hidden sm:inline font-mono text-[11px] text-ink-3 border border-line-2 rounded px-1.5 py-0.5">Esc</kbd>
        </div>

        {results === null ? (
          <div className="p-5">
            <div className="eyebrow text-ink-3 mb-3">Browse sections</div>
            <div className="flex flex-wrap gap-2">
              {ARTICLE_CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => go(`/?category=${encodeURIComponent(c)}`)}
                  className="inline-flex items-center gap-2 rounded-full border border-line-2 px-3 py-1.5 text-[13px] text-ink-2 hover:border-ink-3 hover:text-ink cursor-pointer"
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${getCategoryTheme(c).dot}`} />
                  {getCategoryTheme(c).short}
                </button>
              ))}
            </div>
          </div>
        ) : results.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-ink-3">No stories match “{q.trim()}”. Try a port, a company or a writer’s name.</div>
        ) : (
          <ul className="max-h-[60vh] overflow-y-auto p-2" role="listbox" aria-label="Results">
            {results.map((a, i) => (
              <li key={a.id} role="option" aria-selected={active === i}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(`/articles/${a.slug}`)}
                  className={`w-full text-left rounded-lg px-3 py-3 flex items-start gap-3 cursor-pointer ${active === i ? 'bg-surface-2' : ''}`}
                >
                  <div className="min-w-0 flex-1">
                    <CategoryLabel category={a.category} className="!text-[10px]" />
                    <div className="mt-1 font-serif text-[17px] leading-snug text-ink">{a.title}</div>
                    <div className="mt-1 text-xs text-ink-3">
                      {a.authorName} · {a.readTimeMinutes} min read
                    </div>
                  </div>
                  <PriceTag article={a} />
                </button>
              </li>
            ))}
            <li role="option" aria-selected={active === results.length}>
              <button
                type="button"
                onMouseEnter={() => setActive(results.length)}
                onClick={() => go(`/?q=${encodeURIComponent(q.trim())}`)}
                className={`w-full rounded-lg px-3 py-3 flex items-center justify-between text-sm font-medium text-ink-2 cursor-pointer ${active === results.length ? 'bg-surface-2 text-ink' : ''}`}
              >
                <span>
                  See all {total} {total === 1 ? 'result' : 'results'} for “{q.trim()}”
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </li>
          </ul>
        )}
        <div className="hidden sm:flex items-center gap-4 px-5 py-2.5 border-t border-line bg-surface-2/50 text-[11px] text-ink-3">
          <span className="inline-flex items-center gap-1">
            <CornerDownLeft className="w-3 h-3" /> to open
          </span>
          <span>↑ ↓ to move</span>
        </div>
      </div>
    </div>
  );
}
