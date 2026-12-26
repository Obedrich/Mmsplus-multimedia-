import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Bookmark, CheckCircle2, Clock, Lock, Pencil, Share2, Trash2 } from 'lucide-react';
import { Markdown } from '../components/Markdown.tsx';
import { Alert, Badge, Button, Card, EmptyState, errorMessage, Page, Spinner, statusTone, Textarea } from '../components/ui.tsx';
import { api, ApiError } from '../lib/api.ts';
import { getCategoryTheme } from '../lib/categoryTheme.ts';
import { ARTICLE_STATUS_LABEL, date, naira, timeAgo } from '../lib/format.ts';
import { useSession } from '../lib/session.tsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';
import type { ArticleComment, ArticleDetail } from '../types/mms.ts';

export function ArticlePage() {
  const { slug = '' } = useParams();
  const { user, wallet, setWallet, openAuth, openBuyCredits } = useSession();
  const [article, setArticle] = useState<ArticleDetail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [copied, setCopied] = useState(false);
  useDocumentTitle(article?.title);

  const load = useCallback(async () => {
    try {
      setArticle((await api.article(slug)).article);
      setNotFound(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) setNotFound(true);
      else setError(errorMessage(err));
    }
  }, [slug]);

  useEffect(() => {
    setArticle(null);
    load();
  }, [load, user?.id]);

  const unlock = async () => {
    if (!article) return;
    setUnlocking(true);
    setError(null);
    try {
      const r = await api.unlock(article.id);
      setArticle(r.article);
      setWallet(r.wallet);
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) openBuyCredits();
      setError(errorMessage(err));
    } finally {
      setUnlocking(false);
    }
  };

  const toggleBookmark = async () => {
    if (!article) return;
    if (!user) return openAuth('login');
    const next = !article.isBookmarked;
    setArticle({ ...article, isBookmarked: next });
    try {
      await (next ? api.addBookmark(article.id) : api.removeBookmark(article.id));
    } catch (err) {
      setArticle({ ...article, isBookmarked: !next });
      setError(errorMessage(err));
    }
  };

  const share = async () => {
    if (!article) return;
    const url = `${window.location.origin}/articles/${article.slug}`;
    if (navigator.share) {
      await navigator.share({ title: article.title, text: article.subtitle, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (notFound) {
    return (
      <Page narrow>
        <EmptyState title="This story isn’t available" action={<Link to="/" className="text-sm font-semibold underline">Back to publications</Link>}>
          It may have been archived or the link is wrong.
        </EmptyState>
      </Page>
    );
  }
  if (!article) return <Page narrow>{error ? <Alert tone="error">{error}</Alert> : <Spinner label="Loading story…" />}</Page>;

  const theme = getCategoryTheme(article.category);
  const isOwner = user?.id === article.authorId;
  const canRead = article.access !== 'locked';

  return (
    <Page narrow>
      <Link to="/" className="text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8] hover:underline">
        ← All publications
      </Link>

      {article.status !== 'published' && (
        <Alert tone="info" className="mt-4">
          This story is <strong>{ARTICLE_STATUS_LABEL[article.status]}</strong>. {article.status === 'archived' ? 'You can still read it because you unlocked it.' : 'Only you and the editors can see it.'}
        </Alert>
      )}

      <header className="mt-5">
        <div className={`text-xs font-semibold uppercase tracking-wider ${theme.text}`}>{article.category}</div>
        <h1 className="mt-2 text-3xl sm:text-4xl font-bold leading-tight text-[#0B1933] dark:text-[#F8FAFC]">{article.title}</h1>
        <p className="mt-3 text-lg text-[#4B5563] dark:text-[#94A3B8]">{article.subtitle}</p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-y border-[#E5E0D5] dark:border-[#1E2E4A] py-3">
          <div className="text-sm">
            <Link to={`/authors/${article.authorId}`} className="font-semibold text-[#0B1933] dark:text-[#F1F5F9] hover:underline">
              {article.authorName}
            </Link>
            <span className="text-[#6B7280] dark:text-[#94A3B8]">
              {' '}· {date(article.publishedAt)} · <Clock className="inline w-3.5 h-3.5 -mt-0.5" /> {article.readTimeMinutes} min read
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {isOwner && (
              <Link to={`/studio/articles/${article.id}/edit`} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold border border-[#D6CEBE] dark:border-[#24365A]">
                <Pencil className="w-3.5 h-3.5" /> Edit
              </Link>
            )}
            <Button variant="ghost" size="sm" onClick={toggleBookmark} aria-pressed={article.isBookmarked}>
              <Bookmark className={`w-4 h-4 ${article.isBookmarked ? 'fill-current text-[#D4AF37]' : ''}`} />
              {article.isBookmarked ? 'Saved' : 'Save'}
            </Button>
            <Button variant="ghost" size="sm" onClick={share}>
              <Share2 className="w-4 h-4" />
              {copied ? 'Link copied' : 'Share'}
            </Button>
          </div>
        </div>
      </header>

      {article.coverImageUrl && <img src={article.coverImageUrl} alt="" className="mt-6 w-full rounded-xl border border-[#E5E0D5] dark:border-[#1E2E4A]" />}

      {error && <Alert tone="error" className="mt-5">{error}</Alert>}

      <div className="mt-6">
        {canRead ? (
          <>
            {article.access === 'unlocked' && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#166534] dark:text-[#86EFAC]">
                <CheckCircle2 className="w-4 h-4" /> Unlocked: this story stays in your library.
              </div>
            )}
            <Markdown className="paywalled-content">{article.fullContent ?? ''}</Markdown>
          </>
        ) : (
          <>
            <div className="relative">
              <Markdown>{article.previewContent}</Markdown>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#FAF8F3] dark:from-[#070E1D]" />
            </div>
            <Card className="mt-2 p-5 sm:p-6 text-center border-[#D4AF37]/60">
              <Lock className="mx-auto w-5 h-5 text-[#9A6B16] dark:text-[#F5D061]" />
              <div className="mt-2 font-serif text-xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">Unlock the full story</div>
              <p className="mt-1 text-sm text-[#4B5563] dark:text-[#94A3B8]">
                <span className="font-mono font-semibold">{article.creditCost} credits</span> ({naira(article.nairaEquivalent)}). You pay once and keep access.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {!user ? (
                  <>
                    <Button onClick={() => openAuth('login')}>Sign in to unlock</Button>
                    <Button variant="secondary" onClick={() => openAuth('register', 'reader')}>
                      Create a free account
                    </Button>
                  </>
                ) : article.lockedReason === 'insufficient_credits' ? (
                  <>
                    <p className="w-full text-sm text-[#92400E] dark:text-[#FCD34D]">
                      You have {wallet?.totalCredits ?? 0} credits: {article.shortfallCredits} more needed.
                    </p>
                    <Button variant="gold" onClick={openBuyCredits}>
                      Buy credits
                    </Button>
                  </>
                ) : (
                  <Button variant="gold" onClick={unlock} loading={unlocking}>
                    Unlock for {article.creditCost} credits
                  </Button>
                )}
              </div>
            </Card>
          </>
        )}
      </div>

      {article.access === 'unlocked' && <RefundRequestBox article={article} onSent={load} />}

      <Comments article={article} canComment={canRead} />
    </Page>
  );
}

function RefundRequestBox({ article, onSent }: { article: ArticleDetail; onSent: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  if (article.refundRequest) {
    return (
      <div className="mt-8 text-sm text-[#4B5563] dark:text-[#94A3B8]">
        Refund request: <Badge tone={statusTone(article.refundRequest.status)}>{article.refundRequest.status}</Badge>{' '}
        <span className="text-xs">sent {timeAgo(article.refundRequest.createdAt)}</span>
      </div>
    );
  }
  if (!article.canRequestRefund) return null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.requestRefund(article.id, reason);
      setSent(r.message);
      onSent();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-8">
      {sent ? (
        <Alert tone="success">{sent}</Alert>
      ) : !open ? (
        <button type="button" onClick={() => setOpen(true)} className="text-xs text-[#6B7280] dark:text-[#94A3B8] underline cursor-pointer">
          Problem with this story? Ask for your credits back
        </button>
      ) : (
        <Card className="p-4 space-y-3">
          <div className="text-sm font-semibold">What went wrong?</div>
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: the full text didn’t load, or the story is not what the preview described." />
          {error && <Alert tone="error">{error}</Alert>}
          <div className="flex gap-2">
            <Button size="sm" onClick={submit} loading={busy} disabled={reason.trim().length < 10}>
              Send to the MMS PLUS team
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
          <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">An editor reviews every request and emails you the outcome.</p>
        </Card>
      )}
    </div>
  );
}

function Comments({ article, canComment }: { article: ArticleDetail; canComment: boolean }) {
  const { user } = useSession();
  const [comments, setComments] = useState<ArticleComment[] | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .comments(article.id)
      .then((r) => setComments(r.comments))
      .catch(() => setComments([]));
  }, [article.id, user?.id]);

  const post = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.addComment(article.id, body);
      setComments([...(comments ?? []), r.comment]);
      setBody('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    await api.deleteComment(id).catch(() => undefined);
    setComments((c) => c?.filter((x) => x.id !== id) ?? null);
  };

  return (
    <section className="mt-12 pt-6 border-t border-[#E5E0D5] dark:border-[#1E2E4A]" aria-label="Discussion">
      <h2 className="text-xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">Discussion {comments?.length ? `(${comments.length})` : ''}</h2>
      {canComment && user ? (
        <div className="mt-4 space-y-2">
          <Textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add to the discussion…" maxLength={2000} />
          {error && <Alert tone="error">{error}</Alert>}
          <Button size="sm" onClick={post} loading={busy} disabled={body.trim().length < 2}>
            Post comment
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-sm text-[#6B7280] dark:text-[#94A3B8]">Readers who unlock this story can join the discussion.</p>
      )}
      <ul className="mt-6 space-y-4">
        {comments === null ? (
          <Spinner />
        ) : comments.length === 0 ? (
          <li className="text-sm text-[#6B7280] dark:text-[#94A3B8]">No comments yet.</li>
        ) : (
          comments.map((c) => (
            <li key={c.id} className="rounded-lg bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] p-3.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span>
                  <strong className="text-[#0B1933] dark:text-[#F1F5F9]">{c.userName}</strong>
                  {c.userId === article.authorId && <Badge tone="gold">Author</Badge>}
                  <span className="text-[#9CA3AF]"> · {timeAgo(c.createdAt)}</span>
                </span>
                {c.isOwn && (
                  <button type="button" onClick={() => remove(c.id)} aria-label="Delete comment" className="p-1 text-[#9CA3AF] hover:text-[#B91C1C] cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-sm whitespace-pre-line text-[#1F2937] dark:text-[#E2E8F0]">{c.body}</p>
            </li>
          ))
        )}
      </ul>
    </section>
  );
}
