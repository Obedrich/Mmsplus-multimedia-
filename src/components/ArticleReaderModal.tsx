import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Lock, RotateCcw, Wallet, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatNaira } from '../lib/walletEngine.ts';
import type { ArticleDetail, UserProfile, WalletSummary } from '../types/mms.ts';

interface ArticleReaderModalProps {
  articleId: string | null;
  onClose: () => void;
  user: UserProfile | null;
  wallet: WalletSummary | null;
  onWalletUpdated: (wallet: WalletSummary) => void;
  onArticleUnlocked: () => void;
  onOpenBuyCredits: () => void;
  onOpenAuth: () => void;
}

export const ArticleReaderModal: React.FC<ArticleReaderModalProps> = ({
  articleId,
  onClose,
  user,
  wallet,
  onWalletUpdated,
  onArticleUnlocked,
  onOpenBuyCredits,
  onOpenAuth,
}) => {
  const [article, setArticle] = useState<ArticleDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoreMessage, setRestoreMessage] = useState<string | null>(null);
  const [exhaustedInfo, setExhaustedInfo] = useState<{
    exhausted: boolean;
    requiredCredits: number;
    shortfallCredits: number;
  } | null>(null);

  useEffect(() => {
    if (!articleId) {
      setArticle(null);
      setError(null);
      setRestoreMessage(null);
      setExhaustedInfo(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    setRestoreMessage(null);
    setExhaustedInfo(null);

    api
      .getArticle(articleId)
      .then((res) => {
        if (!cancelled) {
          setArticle(res.article);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load article.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [articleId, user?.id, wallet?.totalCredits]);

  if (!articleId) return null;

  const handleUnlock = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!article) return;

    setUnlocking(true);
    setError(null);
    setExhaustedInfo(null);

    try {
      const res = await api.unlockArticle(article.id);
      setArticle(res.article);
      onWalletUpdated(res.wallet);
      onArticleUnlocked();
    } catch (err: unknown) {
      const typed = err as {
        status?: number;
        data?: {
          exhausted?: boolean;
          requiredCredits?: number;
          shortfallCredits?: number;
          wallet?: WalletSummary;
        };
        message?: string;
      };
      if (typed.data?.wallet) {
        onWalletUpdated(typed.data.wallet);
      }
      if (typed.status === 402 && typed.data) {
        setExhaustedInfo({
          exhausted: Boolean(typed.data.exhausted),
          requiredCredits: Number(typed.data.requiredCredits ?? article.creditCost),
          shortfallCredits: Number(typed.data.shortfallCredits ?? article.creditCost),
        });
      } else {
        setError(err instanceof Error ? err.message : 'Failed to unlock article.');
      }
    } finally {
      setUnlocking(false);
    }
  };

  const handleRestoreOnLoadError = async () => {
    if (!article?.readingTxId) return;
    setUnlocking(true);
    setError(null);
    try {
      const res = await api.restoreArticleOnError(article.id, article.readingTxId);
      onWalletUpdated(res.wallet);
      setRestoreMessage(res.message);
      const refreshed = await api.getArticle(article.id);
      setArticle(refreshed.article);
      onArticleUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restore credits.');
    } finally {
      setUnlocking(false);
    }
  };

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-NG', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0B1933]/65 backdrop-blur-xs p-2 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reader-article-title"
    >
      <div className="bg-[#FAF8F3] dark:bg-[#091326] border border-[#E5E0D5] dark:border-[#1E2E4A] rounded-xl max-w-5xl w-full max-h-[94vh] shadow-2xl flex flex-col overflow-hidden">
        {/* Compact Reader Header with Live Credit Balance */}
        <div className="px-5 sm:px-8 py-3.5 bg-[#0B1933] dark:bg-[#050B16] text-[#FAF8F3] flex items-center justify-between gap-4 shrink-0 border-b border-transparent dark:border-[#1E2E4A]">
          <div className="flex items-center gap-4 min-w-0">
            <span className="font-serif text-sm sm:text-base font-semibold whitespace-nowrap">
              MMS PLUS Reader
            </span>
            {wallet && (
              <div
                data-testid="reader-modal-balance"
                className="flex items-center gap-2 text-xs font-mono text-[#F5D061] tabular-nums truncate"
              >
                <Wallet className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Balance: {wallet.totalCredits.toLocaleString()} Credits · {formatNaira(wallet.monetaryEquivalentNaira)}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {wallet && wallet.totalCredits <= 15 && (
              <button
                type="button"
                onClick={onOpenBuyCredits}
                className="px-3 py-1.5 text-xs font-semibold bg-[#D4AF37] text-[#0B1933] hover:bg-[#E5C158] rounded-md whitespace-nowrap cursor-pointer"
              >
                Buy Credits
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close article reader"
              className="p-1.5 text-[#D6CEBE] hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Reading Body */}
        <div className="overflow-y-auto flex-1 px-5 sm:px-10 py-8">
          {loading ? (
            <div className="max-w-3xl mx-auto py-16 text-center text-sm text-[#6B7280] dark:text-[#94A3B8]">
              Loading publication dossier...
            </div>
          ) : error && !article ? (
            <div className="max-w-xl mx-auto p-6 bg-white dark:bg-[#0E192E] border border-[#FECACA] dark:border-[#7F1D1D] rounded-xl text-sm text-[#991B1B] dark:text-[#FCA5A5]">
              {error}
            </div>
          ) : article ? (
            <div className="grid lg:grid-cols-12 gap-8 max-w-4xl mx-auto">
              {/* Main Reading Column (70%) */}
              <div className="lg:col-span-8 space-y-6">
                <div className="space-y-3 pb-6 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                    <span className="font-semibold text-[#9A6B16] dark:text-[#F5D061] uppercase tracking-wider">
                      {article.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(article.publishedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{article.readTimeMinutes} min read</span>
                  </div>
                  <h1
                    id="reader-article-title"
                    className="font-serif text-2xl sm:text-3xl font-bold text-[#0B1933] dark:text-[#F8FAFC] leading-tight text-balance"
                  >
                    {article.title}
                  </h1>
                  <p className="text-base text-[#374151] dark:text-[#CBD5E1] leading-relaxed">
                    {article.subtitle}
                  </p>
                  <div className="text-xs text-[#4B5563] dark:text-[#94A3B8]">By {article.authorName}</div>
                </div>

                {restoreMessage && (
                  <div className="p-4 rounded-lg bg-[#F0FDF4] dark:bg-[#0D2E23] border border-[#BBF7D0] dark:border-[#115E59] text-sm text-[#166534] dark:text-[#5EEAD4] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{restoreMessage}</span>
                  </div>
                )}

                {error && (
                  <div className="p-4 rounded-lg bg-[#FEF2F2] dark:bg-[#2C1015] border border-[#FECACA] dark:border-[#7F1D1D] text-sm text-[#991B1B] dark:text-[#FCA5A5]">
                    {error}
                  </div>
                )}

                {/* Prose Section */}
                <div className="max-w-prose space-y-4 text-[#1F2937] dark:text-[#E2E8F0] text-base leading-[1.78]">
                  {(article.isUnlocked && article.fullContent
                    ? article.fullContent
                    : article.previewContent
                  )
                    .split('\n\n')
                    .map((para, index) => (
                      <p
                        key={index}
                        className={
                          index === 0
                            ? 'first-letter:text-4xl first-letter:font-serif first-letter:font-bold first-letter:float-left first-letter:mr-2.5 first-letter:leading-none first-letter:text-[#0B1933] dark:first-letter:text-[#F5D061]'
                            : ''
                        }
                      >
                        {para}
                      </p>
                    ))}
                </div>

                {/* Pay-Per-Read Unlock Gate */}
                {!article.isUnlocked && (
                  <div className="mt-8 p-6 sm:p-8 rounded-xl bg-white dark:bg-[#0E192E] border border-[#D6CEBE] dark:border-[#253A5E] space-y-5">
                    {exhaustedInfo || (wallet && wallet.totalCredits < article.creditCost) ? (
                      <div className="space-y-4" data-testid="insufficient-credits-gate">
                        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#991B1B] dark:text-[#FCA5A5]">
                          <AlertTriangle className="w-4 h-4" />
                          <span>
                            MMS PLUS · Low balance · {wallet?.totalCredits ?? 0} Credits
                          </span>
                        </div>
                        <h3 className="font-serif text-2xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">
                          {wallet?.totalCredits === 0
                            ? 'Your reading credits have been exhausted.'
                            : `You need ${article.creditCost} credits to unlock this ${article.category.toLowerCase()}.`}
                        </h3>
                        <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1] leading-relaxed">
                          {wallet?.totalCredits === 0
                            ? 'You need to purchase more credits to continue unlocking premium articles. You can continue browsing free previews.'
                            : `Your current balance is ${wallet?.totalCredits ?? 0} credits (shortfall: ${
                                article.creditCost - (wallet?.totalCredits ?? 0)
                              } credits). Top up to continue reading immediately.`}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={onOpenBuyCredits}
                            className="px-5 py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg transition-colors cursor-pointer"
                          >
                            BUY MORE CREDITS
                          </button>
                          <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2.5 text-xs font-medium text-[#4B5563] dark:text-[#94A3B8] hover:text-[#0B1933] dark:hover:text-white cursor-pointer"
                          >
                            Browse Free Previews
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-medium text-[#9A6B16] dark:text-[#F5D061]">
                            <Lock className="w-4 h-4" />
                            <span>Free Preview Ended · Continue Full Publication</span>
                          </div>
                          <span className="font-mono text-sm font-bold text-[#0B1933] dark:text-[#F8FAFC] tabular-nums">
                            {article.creditCost} Credits · {formatNaira(article.nairaEquivalent)}
                          </span>
                        </div>
                        <p className="text-sm text-[#4B5563] dark:text-[#CBD5E1]">
                          {user
                            ? `Unlocking deducts ${article.creditCost} credits from your prepaid wallet once. Re-reading this story later is always free.`
                            : 'Sign in with your reader wallet or switch to a demo reader account to unlock this story.'}
                        </p>
                        <button
                          type="button"
                          disabled={unlocking}
                          onClick={handleUnlock}
                          className="px-5 py-2.5 text-sm font-semibold bg-[#0B1933] text-[#FAF8F3] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          {unlocking
                            ? 'Unlocking...'
                            : user
                            ? `Unlock Full Article (${article.creditCost} Credits)`
                            : 'Sign In to Unlock'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Right Margin Metadata & Ledger Rail (30%) */}
              <aside className="lg:col-span-4 space-y-5">
                <div className="p-5 rounded-xl bg-white dark:bg-[#0E192E] border border-[#E5E0D5] dark:border-[#1E2E4A] space-y-4">
                  <h3 className="font-serif text-base font-semibold text-[#0B1933] dark:text-[#F8FAFC] pb-2 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
                    Publication Telemetry
                  </h3>
                  <dl className="space-y-3 text-xs">
                    <div>
                      <dt className="text-[#6B7280] dark:text-[#94A3B8]">Category</dt>
                      <dd className="font-medium text-[#0B1933] dark:text-[#F8FAFC] mt-0.5">
                        {article.category}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280] dark:text-[#94A3B8]">Unlock Fee</dt>
                      <dd className="font-mono font-semibold text-[#0B1933] dark:text-[#F5D061] mt-0.5 tabular-nums">
                        {article.creditCost} Credits ({formatNaira(article.nairaEquivalent)})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280] dark:text-[#94A3B8]">Revenue Allocation</dt>
                      <dd className="text-[#374151] dark:text-[#CBD5E1] mt-0.5">
                        80% Creator ({formatNaira(article.nairaEquivalent * 0.8)}) · 20% MMS PLUS
                      </dd>
                    </div>
                    {article.readingTxId && (
                      <div>
                        <dt className="text-[#6B7280] dark:text-[#94A3B8]">Reading Transaction ID</dt>
                        <dd className="font-mono font-semibold text-[#166534] dark:text-[#34D399] mt-0.5 break-all">
                          {article.readingTxId}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {article.isUnlocked && article.readingTxId && (
                    <div className="pt-3 border-t border-[#E5E0D5] dark:border-[#1E2E4A] space-y-2">
                      <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] leading-relaxed">
                        Safeguard: if an article fails to render after deduction, credits restore automatically.
                      </p>
                      <button
                        type="button"
                        disabled={unlocking}
                        onClick={handleRestoreOnLoadError}
                        className="w-full px-3 py-2 text-xs font-medium text-[#4B5563] dark:text-[#CBD5E1] border border-[#D6CEBE] dark:border-[#253A5E] hover:border-[#0B1933] dark:hover:border-[#D4AF37] hover:text-[#0B1933] dark:hover:text-white rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Report Load Failure &amp; Restore</span>
                      </button>
                    </div>
                  )}
                </div>
              </aside>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
