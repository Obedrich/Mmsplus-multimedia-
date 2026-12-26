import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ImageUploadButton } from '../components/ImageUpload.tsx';
import { MarkdownEditor } from '../components/MarkdownEditor.tsx';
import { Alert, Badge, Button, Card, errorMessage, Field, Input, Page, PageHeader, Select, Spinner, statusTone } from '../components/ui.tsx';
import { api, type ArticleInput } from '../lib/api.ts';
import { ARTICLE_STATUS_LABEL } from '../lib/format.ts';
import { useSession } from '../lib/session.tsx';
import { estimateReadTimeMinutes } from '../lib/walletEngine.ts';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';
import { ARTICLE_CATEGORIES, type ArticleCategory, type EditableArticle } from '../types/mms.ts';

const EMPTY: Omit<ArticleInput, 'action'> = {
  title: '',
  subtitle: '',
  category: 'Single story',
  readTimeMinutes: 5,
  previewContent: '',
  fullContent: '',
  coverImageUrl: null,
};

export function ArticleEditorPage() {
  const { id } = useParams();
  const isNew = !id;
  useDocumentTitle(isNew ? 'New story' : 'Edit story');
  const navigate = useNavigate();
  const { user, settings } = useSession();
  const [form, setForm] = useState(EMPTY);
  const [existing, setExisting] = useState<EditableArticle | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState<'draft' | 'submit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api
      .creatorArticle(id)
      .then(({ article }) => {
        setExisting(article);
        setForm({
          title: article.title,
          subtitle: article.subtitle,
          category: article.category,
          readTimeMinutes: article.readTimeMinutes,
          previewContent: article.previewContent,
          fullContent: article.fullContent,
          coverImageUrl: article.coverImageUrl,
        });
      })
      .catch((err) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  }, [id]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));

  const save = async (action: 'draft' | 'submit') => {
    setSaving(action);
    setError(null);
    setNotice(null);
    try {
      const input = { ...form, action };
      const r = isNew ? await api.createArticle(input) : await api.updateArticle(id!, input);
      if (isNew) {
        if (r.status === 'draft') navigate(`/studio/articles/${r.articleId}/edit`, { replace: true });
        else navigate('/studio', { state: { notice: r.status === 'published' ? 'Your story is live.' : 'Story sent for review.' } });
        return;
      }
      setExisting((e) => (e ? { ...e, status: r.status, reviewNote: r.status === 'pending_review' ? null : e.reviewNote } : e));
      setNotice(
        r.status === 'published'
          ? 'Saved. Your story is live.'
          : r.status === 'pending_review'
            ? 'Sent for review. We’ll email you when an editor has looked at it.'
            : 'Draft saved.'
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(null);
    }
  };

  if (loading) return <Page><Spinner /></Page>;

  const status = existing?.status ?? 'draft';
  const cost = settings?.categoryCredits[form.category as ArticleCategory];
  const submitLabel =
    status === 'published' ? 'Save changes' : status === 'pending_review' ? 'Update submission' : 'Submit for review';

  return (
    <Page>
      <PageHeader
        title={isNew ? 'Write a story' : 'Edit story'}
        eyebrow="Creator Studio"
        actions={
          <>
            <Link to="/studio" className="inline-flex items-center rounded-lg px-3 py-2 text-sm font-semibold border border-[#D6CEBE] dark:border-[#24365A]">
              Back to studio
            </Link>
            {existing?.status === 'published' && (
              <Link to={`/articles/${existing.slug}`} className="inline-flex items-center rounded-lg px-3 py-2 text-sm font-semibold border border-[#D6CEBE] dark:border-[#24365A]">
                View live
              </Link>
            )}
          </>
        }
      >
        {existing && (
          <span className="inline-flex items-center gap-2">
            Status: <Badge tone={statusTone(status)}>{ARTICLE_STATUS_LABEL[status]}</Badge>
          </span>
        )}
      </PageHeader>

      {user && !user.emailVerified && (
        <Alert tone="warning" className="mb-4">You can save drafts now. Confirm your email address before submitting a story for review.</Alert>
      )}
      {existing?.status === 'rejected' && existing.reviewNote && (
        <Alert tone="warning" className="mb-4">
          <strong>Editor’s note:</strong> {existing.reviewNote}
        </Alert>
      )}
      {existing?.status === 'archived' && <Alert tone="info" className="mb-4">This story is archived. Restore it from the studio to edit it.</Alert>}

      <div className="grid lg:grid-cols-[1fr_300px] gap-6 items-start">
        <div className="space-y-5">
          <Field label="Headline">{(fid) => <Input id={fid} value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={200} className="text-lg font-semibold" />}</Field>
          <Field label="Subtitle" hint="One or two sentences that make readers want more.">
            {(fid) => <Input id={fid} value={form.subtitle} onChange={(e) => set('subtitle', e.target.value)} maxLength={400} />}
          </Field>
          <Field label="Free preview" hint="Everyone can read this part. Make it count: at least 20 characters.">
            {(fid) => <MarkdownEditor id={fid} value={form.previewContent} onChange={(v) => set('previewContent', v)} rows={6} allowImages={false} />}
          </Field>
          <Field label="Full story" hint="Only readers who unlock the story see this.">
            {(fid) => <MarkdownEditor id={fid} value={form.fullContent} onChange={(v) => set('fullContent', v)} rows={20} />}
          </Field>
        </div>

        <div className="space-y-4 lg:sticky lg:top-20">
          <Card className="p-4 space-y-4">
            <Field label="Category" hint={cost ? `Readers pay ${cost} credits to unlock.` : undefined}>
              {(fid) => (
                <Select id={fid} value={form.category} onChange={(e) => set('category', e.target.value as ArticleCategory)}>
                  {ARTICLE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Read time (minutes)">
              {(fid) => (
                <div className="flex gap-2">
                  <Input id={fid} type="number" min={1} max={120} value={form.readTimeMinutes} onChange={(e) => set('readTimeMinutes', Number(e.target.value))} />
                  <Button variant="secondary" size="sm" onClick={() => set('readTimeMinutes', estimateReadTimeMinutes(`${form.previewContent}\n${form.fullContent}`))}>
                    Estimate
                  </Button>
                </div>
              )}
            </Field>
            <Field label="Cover image" hint="Optional. Shown on cards and when the link is shared.">
              {(fid) => (
                <div className="space-y-2">
                  {form.coverImageUrl && <img src={form.coverImageUrl} alt="" className="w-full rounded-md border border-[#E5E0D5] dark:border-[#1E2E4A]" />}
                  <Input id={fid} value={form.coverImageUrl ?? ''} onChange={(e) => set('coverImageUrl', e.target.value || null)} placeholder="https://…" />
                  <ImageUploadButton kind="article" label="Upload cover" onUploaded={(url) => set('coverImageUrl', url)} />
                </div>
              )}
            </Field>
          </Card>
          {error && <Alert tone="error">{error}</Alert>}
          {notice && <Alert tone="success">{notice}</Alert>}
          <div className="flex flex-col gap-2">
            <Button onClick={() => save('submit')} loading={saving === 'submit'} disabled={Boolean(saving) || status === 'archived'}>
              {submitLabel}
            </Button>
            {status !== 'published' && (
              <Button variant="secondary" onClick={() => save('draft')} loading={saving === 'draft'} disabled={Boolean(saving) || status === 'archived'}>
                Save draft
              </Button>
            )}
          </div>
          <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
            You earn 80% of every unlock. An editor reviews new stories before they go live; edits to live stories publish straight away.
          </p>
        </div>
      </div>
    </Page>
  );
}
