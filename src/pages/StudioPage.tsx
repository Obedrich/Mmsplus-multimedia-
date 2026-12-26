import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Archive, ArchiveRestore, Pencil, PenTool, Trash2 } from 'lucide-react';
import { Alert, Badge, Button, Card, EmptyState, errorMessage, Field, Input, Page, PageHeader, Select, Spinner, Stat, statusTone, Table, Tabs } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { ARTICLE_STATUS_LABEL, dateTime, naira, WITHDRAWAL_STATUS_LABEL } from '../lib/format.ts';
import { useSession } from '../lib/session.tsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';
import type { Bank, CreatorDashboardData } from '../types/mms.ts';

type Tab = 'stories' | 'earnings' | 'payouts';

export function StudioPage() {
  useDocumentTitle('Creator Studio');
  const location = useLocation();
  const [data, setData] = useState<CreatorDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>((location.state as { notice?: string } | null)?.notice ?? null);
  const [tab, setTab] = useState<Tab>('stories');

  const load = useCallback(() => api.creatorDashboard().then(setData).catch((err) => setError(errorMessage(err))), []);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setError(null);
    try {
      await fn();
      setNotice(done);
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const m = data?.metrics;
  return (
    <Page>
      <PageHeader
        title="Creator Studio"
        eyebrow="Write · Publish · Earn 80%"
        actions={
          <Link to="/studio/articles/new" className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold bg-[#D4AF37] text-[#0B1933] hover:bg-[#E7C452]">
            <PenTool className="w-4 h-4" /> Write a story
          </Link>
        }
      />
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      {!data || !m ? (
        !error && <Spinner />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            <Stat label="Paid reads" value={m.totalReads.toLocaleString('en-NG')} hint={`${m.totalCreditsConsumed.toLocaleString('en-NG')} credits`} />
            <Stat label="Your 80%" value={naira(m.creatorShareNaira)} hint={`of ${naira(m.grossMonetaryNaira)} gross`} />
            <Stat label="Ready to withdraw" value={naira(m.withdrawableBalanceNaira)} hint={`${naira(m.pendingEarningsNaira)} clearing (${m.earningsHoldDays}-day hold)`} />
            <Stat label="Paid out" value={naira(m.totalWithdrawnNaira)} />
          </div>
          <Card className="p-4 sm:p-5">
            <Tabs<Tab>
              value={tab}
              onChange={setTab}
              tabs={[
                { id: 'stories', label: `Stories (${data.articles.length})` },
                { id: 'earnings', label: 'Earnings' },
                { id: 'payouts', label: 'Payouts' },
              ]}
            />
            {tab === 'stories' &&
              (data.articles.length === 0 ? (
                <EmptyState title="You haven’t written anything yet" action={<Link to="/studio/articles/new" className="font-semibold underline text-sm">Write your first story</Link>} />
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <th>Story</th>
                      <th>Status</th>
                      <th>Reads</th>
                      <th>Your share</th>
                      <th>Updated</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.articles.map((a) => (
                      <tr key={a.id}>
                        <td className="max-w-xs">
                          {a.status === 'published' ? (
                            <Link to={`/articles/${a.slug}`} className="font-semibold hover:underline">{a.title}</Link>
                          ) : (
                            <span className="font-semibold">{a.title}</span>
                          )}
                          <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">{a.category} · {a.creditCost} credits</div>
                          {a.status === 'rejected' && a.reviewNote && <div className="mt-1 text-xs text-[#92400E] dark:text-[#FCD34D]">Editor: {a.reviewNote}</div>}
                        </td>
                        <td><Badge tone={statusTone(a.status)}>{ARTICLE_STATUS_LABEL[a.status]}</Badge></td>
                        <td className="font-mono">{a.readsCount}</td>
                        <td className="font-mono">{naira(a.creatorShareNaira)}</td>
                        <td className="text-xs whitespace-nowrap">{dateTime(a.updatedAt)}</td>
                        <td>
                          <div className="flex justify-end gap-1">
                            {a.status !== 'archived' && (
                              <Link to={`/studio/articles/${a.id}/edit`} title="Edit" aria-label={`Edit ${a.title}`} className="p-1.5 rounded hover:bg-[#F1ECE1] dark:hover:bg-[#13223D]">
                                <Pencil className="w-4 h-4" />
                              </Link>
                            )}
                            {a.status === 'archived' ? (
                              <button type="button" title="Restore" aria-label={`Restore ${a.title}`} className="p-1.5 rounded hover:bg-[#F1ECE1] dark:hover:bg-[#13223D] cursor-pointer" onClick={() => act(() => api.restoreArticle(a.id), 'Story restored.')}>
                                <ArchiveRestore className="w-4 h-4" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                title="Archive"
                                aria-label={`Archive ${a.title}`}
                                className="p-1.5 rounded hover:bg-[#F1ECE1] dark:hover:bg-[#13223D] cursor-pointer"
                                onClick={() => window.confirm('Archive this story? It leaves the catalog, but readers who paid keep access.') && act(() => api.archiveArticle(a.id), 'Story archived.')}
                              >
                                <Archive className="w-4 h-4" />
                              </button>
                            )}
                            {a.readsCount === 0 && (
                              <button
                                type="button"
                                title="Delete"
                                aria-label={`Delete ${a.title}`}
                                className="p-1.5 rounded text-[#B91C1C] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1015] cursor-pointer"
                                onClick={() => window.confirm('Delete this story for good?') && act(() => api.deleteArticle(a.id), 'Story deleted.')}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ))}
            {tab === 'earnings' &&
              (data.earningsHistory.length === 0 ? (
                <EmptyState title="No paid reads yet">Each time a reader unlocks one of your stories, 80% of the price appears here.</EmptyState>
              ) : (
                <Table>
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Story</th>
                      <th>Gross</th>
                      <th>Your 80%</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.earningsHistory.map((e) => (
                      <tr key={e.id}>
                        <td className="text-xs whitespace-nowrap">{dateTime(e.createdAt)}</td>
                        <td>{e.articleTitle}</td>
                        <td className="font-mono">{naira(e.grossNaira)}</td>
                        <td className="font-mono">{naira(e.creatorShareNaira)}</td>
                        <td>
                          <Badge tone={e.status === 'pending' ? 'amber' : statusTone(e.status)}>
                            {e.status === 'pending' ? 'Clearing' : e.status === 'reversed' ? 'Refunded' : 'Available'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ))}
            {tab === 'payouts' && <Payouts data={data} onRequested={async (msg) => { setNotice(msg); await load(); }} />}
          </Card>
        </>
      )}
    </Page>
  );
}

function Payouts({ data, onRequested }: { data: CreatorDashboardData; onRequested: (msg: string) => Promise<void> }) {
  const { user } = useSession();
  const m = data.metrics;
  const [banks, setBanks] = useState<Bank[] | null>(null);
  const [verifyAvailable, setVerifyAvailable] = useState(false);
  const [amount, setAmount] = useState(String(Math.floor(m.withdrawableBalanceNaira)));
  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .banks()
      .then((r) => {
        setBanks(r.banks);
        setVerifyAvailable(r.verificationAvailable);
      })
      .catch(() => setBanks([]));
  }, []);

  // Look up the account holder's name as soon as we have a bank and 10 digits.
  useEffect(() => {
    if (!verifyAvailable || !bankCode || !/^\d{10}$/.test(accountNumber)) {
      if (verifyAvailable) setAccountName('');
      return;
    }
    let cancelled = false;
    setResolving(true);
    setResolveError(null);
    api
      .resolveAccount(accountNumber, bankCode)
      .then((r) => !cancelled && setAccountName(r.accountName))
      .catch((err) => !cancelled && (setAccountName(''), setResolveError(errorMessage(err))))
      .finally(() => !cancelled && setResolving(false));
    return () => {
      cancelled = true;
    };
  }, [verifyAvailable, bankCode, accountNumber]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.requestWithdrawal({
        amountNaira: Number(amount),
        bankCode: bankCode || null,
        bankName: bankName || banks?.find((b) => b.code === bankCode)?.name || '',
        accountNumber,
        accountName,
      });
      await onRequested(`Payout ${r.withdrawalRef} requested. ${r.message}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const canRequest = m.withdrawableBalanceNaira >= m.minWithdrawalNaira;

  return (
    <div className="grid lg:grid-cols-[360px_1fr] gap-6 items-start">
      <form onSubmit={submit} className="space-y-4">
        <Alert tone="info">
          Payouts go out on <strong>{m.withdrawalDay}s</strong> (Lagos time). {m.isWithdrawalDay ? 'Today is payout day.' : `Requests made now are paid on ${m.nextThursdayLabel}.`} Minimum{' '}
          {naira(m.minWithdrawalNaira)}. New earnings clear after {m.earningsHoldDays} days.
        </Alert>
        {user && !user.emailVerified && <Alert tone="warning">Confirm your email address before requesting a payout.</Alert>}
        <Field label="Amount (₦)" hint={`Available: ${naira(m.withdrawableBalanceNaira)}`}>
          {(id) => <Input id={id} type="number" min={m.minWithdrawalNaira} max={m.withdrawableBalanceNaira} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />}
        </Field>
        {banks === null ? (
          <Spinner label="Loading banks…" />
        ) : banks.length > 0 ? (
          <Field label="Bank">
            {(id) => (
              <Select id={id} value={bankCode} onChange={(e) => setBankCode(e.target.value)} required>
                <option value="">Choose your bank</option>
                {banks.map((b) => (
                  <option key={b.code} value={b.code}>{b.name}</option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <Field label="Bank name">{(id) => <Input id={id} value={bankName} onChange={(e) => setBankName(e.target.value)} required />}</Field>
        )}
        <Field label="Account number (NUBAN)">
          {(id) => <Input id={id} inputMode="numeric" maxLength={10} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))} required />}
        </Field>
        {verifyAvailable ? (
          <div className="text-sm">
            {resolving ? (
              <span className="text-[#6B7280]">Checking account name…</span>
            ) : accountName ? (
              <span>Account name: <strong>{accountName}</strong></span>
            ) : resolveError ? (
              <span className="text-[#B91C1C] dark:text-[#FCA5A5]">{resolveError}</span>
            ) : (
              <span className="text-[#6B7280] dark:text-[#94A3B8]">We confirm the account name with your bank.</span>
            )}
          </div>
        ) : (
          <Field label="Account name">{(id) => <Input id={id} value={accountName} onChange={(e) => setAccountName(e.target.value)} required />}</Field>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" loading={busy} disabled={!canRequest || !user?.emailVerified || (verifyAvailable && !accountName)} className="w-full">
          Request payout
        </Button>
        {!canRequest && <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">You can request a payout once {naira(m.minWithdrawalNaira)} has cleared.</p>}
      </form>

      <div>
        <h3 className="text-sm font-bold mb-2">Payout history</h3>
        {data.withdrawals.length === 0 ? (
          <EmptyState title="No payouts yet" />
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Requested</th>
                <th>Amount</th>
                <th>Account</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.withdrawals.map((w) => (
                <tr key={w.id}>
                  <td className="text-xs whitespace-nowrap">
                    {dateTime(w.requestedAt)}
                    <div className="font-mono text-[10px] text-[#9CA3AF]">{w.withdrawalRef}</div>
                  </td>
                  <td className="font-mono">{naira(w.amountNaira)}</td>
                  <td className="text-xs">
                    {w.bankName} ••••{w.accountNumber.slice(-4)}
                    <div>{w.accountName}</div>
                  </td>
                  <td>
                    <Badge tone={statusTone(w.status)}>{WITHDRAWAL_STATUS_LABEL[w.status]}</Badge>
                    {(w.failureReason || (w.status === 'rejected' && w.adminNote)) && (
                      <div className="mt-1 text-xs text-[#6B7280] dark:text-[#94A3B8]">{w.failureReason ?? w.adminNote}</div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </div>
    </div>
  );
}
