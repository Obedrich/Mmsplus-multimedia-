import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Bell, CheckCheck, History, LifeBuoy, MessageSquarePlus, Trash2, Users } from 'lucide-react';
import { ArticleCard } from '../components/ArticleCard.tsx';
import { FollowButton } from '../components/story/Engagement.tsx';
import { Alert, Avatar, Badge, Button, buttonClass, Card, EmptyState, errorMessage, Field, Input, Page, PageHeader, Select, Skeleton, statusTone, Tabs, Textarea } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { dateTime, plural, TICKET_STATUS_LABEL, timeAgo } from '../lib/format.ts';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';
import { TICKET_CATEGORY_LABELS, type FollowedCreator, type NotificationItem, type ReadingHistoryItem, type SupportTicket, type SupportTicketDetail, type TicketCategory } from '../types/mms.ts';

// ---------------------------------------------------------------- notifications

export function NotificationsPage() {
  useDocumentTitle('Notifications');
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      .notifications()
      .then((r) => {
        setItems(r.items);
        setUnread(r.unread);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(load, [load]);

  const markAll = async () => {
    await api.markRead().catch(() => undefined);
    setItems((x) => x?.map((n) => ({ ...n, read: true })) ?? null);
    setUnread(0);
  };
  const open = async (n: NotificationItem) => {
    if (!n.read) {
      api.markRead([n.id]).catch(() => undefined);
      setItems((x) => x?.map((m) => (m.id === n.id ? { ...m, read: true } : m)) ?? null);
      setUnread((u) => Math.max(0, u - 1));
    }
    if (n.link) navigate(n.link);
  };

  return (
    <Page narrow>
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        actions={
          unread > 0 && (
            <Button variant="secondary" size="sm" onClick={markAll}>
              <CheckCheck className="w-4 h-4" /> Mark all as read
            </Button>
          )
        }
      >
        Payments, unlocks, new stories from writers you follow, and updates on anything you sent us.{' '}
        <Link to="/account#notifications" className="underline underline-offset-2">
          Choose what you get
        </Link>
        .
      </PageHeader>
      {error && <Alert tone="error">{error}</Alert>}
      {!items ? (
        !error && (
          <div className="space-y-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 rounded-lg" />
            ))}
          </div>
        )
      ) : items.length === 0 ? (
        <EmptyState title="Nothing yet" art={<Bell className="w-10 h-10 mx-auto mb-3 text-ink-4" />}>
          We will let you know here when something needs your attention.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line bg-surface overflow-hidden">
          {items.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => open(n)} className={`w-full text-left flex gap-3 px-5 py-4 hover:bg-surface-2/60 cursor-pointer ${n.read ? '' : 'bg-brass-soft/25'}`}>
                <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${n.read ? 'bg-transparent' : 'bg-brass'}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className={`block text-[15px] ${n.read ? 'text-ink-2' : 'font-semibold text-ink'}`}>{n.title}</span>
                  {n.body && <span className="block mt-0.5 text-[13.5px] leading-relaxed text-ink-3">{n.body}</span>}
                </span>
                <span className="text-xs text-ink-4 whitespace-nowrap">{timeAgo(n.createdAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}

// ---------------------------------------------------------------- history and following

export function HistoryPage() {
  useDocumentTitle('History and following');
  const [tab, setTab] = useState<'history' | 'following'>('history');
  const [history, setHistory] = useState<ReadingHistoryItem[] | null>(null);
  const [creators, setCreators] = useState<FollowedCreator[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.history().then((r) => setHistory(r.items)).catch((err) => setError(errorMessage(err)));
    api.following().then((r) => setCreators(r.creators)).catch((err) => setError(errorMessage(err)));
  }, []);

  const clear = async () => {
    if (!window.confirm('Clear your reading history? Your unlocked stories stay in your library.')) return;
    await api.clearHistory();
    setHistory([]);
  };

  return (
    <Page>
      <PageHeader
        eyebrow="Your reading"
        title="History and following"
        actions={
          tab === 'history' && history && history.length > 0 ? (
            <Button variant="ghost" size="sm" onClick={clear}>
              <Trash2 className="w-4 h-4" /> Clear history
            </Button>
          ) : (
            <Link to="/?following=1" className={buttonClass('secondary', 'sm')}>
              New from writers you follow
            </Link>
          )
        }
      >
        Stories you opened recently, and the writers whose new work you want to hear about.
      </PageHeader>
      <Tabs
        tabs={[
          { id: 'history', label: 'Recently read', count: history?.length },
          { id: 'following', label: 'Following', count: creators?.length },
        ]}
        value={tab}
        onChange={setTab}
      />
      {error && <Alert tone="error" className="mt-6">{error}</Alert>}
      <div className="pt-8">
        {tab === 'history' ? (
          !history ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : history.length === 0 ? (
            <EmptyState title="No reading history" art={<History className="w-10 h-10 mx-auto mb-3 text-ink-4" />}>
              Stories you open appear here so you can find them again.
            </EmptyState>
          ) : (
            <div className="max-w-3xl">
              {history.map((h) => (
                <div key={h.article.id}>
                  <div className="text-xs text-ink-4 pt-4">Read {timeAgo(h.lastReadAt)}</div>
                  <ArticleCard article={h.article} variant="row" />
                </div>
              ))}
            </div>
          )
        ) : !creators ? (
          <Skeleton className="h-40 rounded-xl" />
        ) : creators.length === 0 ? (
          <EmptyState title="You are not following anyone yet" art={<Users className="w-10 h-10 mx-auto mb-3 text-ink-4" />}>
            Follow a writer from any of their stories to get their new work in your feed and notifications.
          </EmptyState>
        ) : (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {creators.map((c) => (
              <li key={c.id}>
                <Card className="p-5 h-full flex flex-col">
                  <div className="flex items-center gap-3">
                    <Avatar name={c.name} size={44} />
                    <div className="min-w-0">
                      <Link to={`/authors/${c.id}`} className="font-semibold text-ink hover:underline underline-offset-2">
                        {c.name}
                      </Link>
                      <div className="text-xs text-ink-3">
                        {plural(c.stories, 'story', 'stories')}
                        {c.latestAt ? ` · latest ${timeAgo(c.latestAt)}` : ''}
                      </div>
                    </div>
                  </div>
                  {c.bio && <p className="mt-3 text-[13.5px] leading-relaxed text-ink-2 line-clamp-2">{c.bio}</p>}
                  <div className="mt-auto pt-4">
                    <FollowButton creatorId={c.id} following onChange={(f) => !f && setCreators((x) => x?.filter((y) => y.id !== c.id) ?? null)} />
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}

// ---------------------------------------------------------------- support

const CATEGORIES = Object.keys(TICKET_CATEGORY_LABELS) as TicketCategory[];

export function SupportPage() {
  useDocumentTitle('Help and support');
  const navigate = useNavigate();
  const [tickets, setTickets] = useState<SupportTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ category: 'missing_credits' as TicketCategory, subject: '', reference: '', message: '' });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.tickets().then((r) => setTickets(r.tickets)).catch((err) => setError(errorMessage(err)));
  }, []);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await api.openTicket({ ...form, reference: form.reference || undefined });
      navigate(`/support/${r.ticketId}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHeader eyebrow="Help" title="Help and support">
        Tell us what happened and include a payment or reading reference if you have one. Most questions about payments and credits are answered within one
        working day.
      </PageHeader>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_380px] gap-8 items-start">
        <Card className="p-6 sm:p-7">
          <h2 className="font-sans text-[17px] font-semibold text-ink flex items-center gap-2">
            <MessageSquarePlus className="w-5 h-5 text-brass-ink" /> Ask for help
          </h2>
          <div className="mt-5 space-y-4">
            <Field label="What is it about?">
              {(id) => (
                <Select id={id} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as TicketCategory })}>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {TICKET_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Subject">{(id) => <Input id={id} value={form.subject} maxLength={160} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="For example: paid for 200 credits, got none" />}</Field>
            <Field label="Reference (optional)" hint="A payment reference (MMS-PAY-…), reading reference or the story link. Find them in your wallet.">
              {(id) => <Input id={id} value={form.reference} maxLength={80} onChange={(e) => setForm({ ...form, reference: e.target.value })} />}
            </Field>
            <Field label="What happened?">{(id) => <Textarea id={id} rows={6} value={form.message} maxLength={5000} onChange={(e) => setForm({ ...form, message: e.target.value })} />}</Field>
            {error && <Alert tone="error">{error}</Alert>}
            <Button onClick={submit} loading={busy} disabled={form.subject.trim().length < 5 || form.message.trim().length < 15}>
              Send to support
            </Button>
          </div>
        </Card>
        <aside>
          <h2 className="font-sans text-[15px] font-semibold text-ink mb-3">Your requests</h2>
          {!tickets ? (
            <Skeleton className="h-32 rounded-xl" />
          ) : tickets.length === 0 ? (
            <p className="text-sm text-ink-3">You have not contacted support yet.</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line bg-surface overflow-hidden">
              {tickets.map((t) => (
                <li key={t.id}>
                  <Link to={`/support/${t.id}`} className="block px-4 py-3.5 hover:bg-surface-2/60">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[14px] text-ink truncate">{t.subject}</span>
                      <Badge tone={statusTone(t.status)}>{TICKET_STATUS_LABEL[t.status]}</Badge>
                    </div>
                    <div className="mt-0.5 text-xs text-ink-3">
                      {t.ref} · updated {timeAgo(t.updatedAt)}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-6 rounded-xl bg-surface-2/60 p-4 text-[13px] leading-relaxed text-ink-2">
            <LifeBuoy className="w-4 h-4 inline -mt-0.5 mr-1.5 text-ink-3" />
            Problem with one story you unlocked? Use <strong>Ask for your credits back</strong> under the story instead: it goes straight to an editor.
          </div>
        </aside>
      </div>
    </Page>
  );
}

export function SupportTicketPage() {
  const { id = '' } = useParams();
  const [ticket, setTicket] = useState<SupportTicketDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  useDocumentTitle(ticket?.subject ?? 'Support request');

  useEffect(() => {
    api.ticket(id).then((r) => setTicket(r.ticket)).catch((err) => setError(errorMessage(err)));
  }, [id]);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      setTicket((await api.replyTicket(id, reply)).ticket);
      setReply('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page narrow>
      <Link to="/support" className="inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink">
        <ArrowLeft className="w-4 h-4" /> All requests
      </Link>
      {error && <Alert tone="error" className="mt-6">{error}</Alert>}
      {!ticket ? (
        !error && <Skeleton className="mt-6 h-64 rounded-xl" />
      ) : (
        <>
          <div className="mt-6 flex flex-wrap items-start justify-between gap-3 border-b border-line pb-5">
            <div>
              <div className="eyebrow text-ink-3">
                {ticket.ref} · {TICKET_CATEGORY_LABELS[ticket.category]}
              </div>
              <h1 className="mt-2 text-[30px] leading-tight font-medium">{ticket.subject}</h1>
              {ticket.reference && <div className="mt-1 text-sm text-ink-3 font-mono">{ticket.reference}</div>}
            </div>
            <Badge tone={statusTone(ticket.status)} dot>
              {TICKET_STATUS_LABEL[ticket.status]}
            </Badge>
          </div>
          <ol className="mt-6 space-y-4">
            {ticket.messages.map((m) => (
              <li key={m.id} className={`rounded-xl border p-4 ${m.fromStaff ? 'border-brass/30 bg-brass-soft/30 ml-0 sm:ml-10' : 'border-line bg-surface mr-0 sm:mr-10'}`}>
                <div className="flex items-center justify-between gap-2 text-[13px]">
                  <strong className="text-ink">{m.authorName}</strong>
                  <span className="text-ink-4">{dateTime(m.createdAt)}</span>
                </div>
                <p className="mt-2 text-[15px] leading-relaxed text-ink whitespace-pre-line">{m.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-6 space-y-3">
            <Textarea rows={4} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={ticket.status === 'resolved' ? 'Still a problem? Reply to reopen this request.' : 'Add more detail'} maxLength={5000} />
            <Button onClick={send} loading={busy} disabled={reply.trim().length < 2}>
              {ticket.status === 'resolved' ? 'Reply and reopen' : 'Send reply'}
            </Button>
          </div>
        </>
      )}
    </Page>
  );
}
