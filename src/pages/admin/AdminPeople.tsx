import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Badge, Button, EmptyState, Input, Select, statusTone, Table, Tabs } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { dateTime, naira, timeAgo } from '../../lib/format.ts';
import type { AdminOverviewData } from '../../types/mms.ts';
import { NoteDialog, type NoteRequest, useAdminAction } from './shared.tsx';

export function UsersTab({ data, onChange }: { data: AdminOverviewData; onChange: () => unknown }) {
  const [q, setQ] = useState('');
  const { run, busyId, feedback } = useAdminAction(onChange);
  const [grantFor, setGrantFor] = useState<{ userId: string; name: string } | null>(null);
  const [credits, setCredits] = useState('10');
  const [note, setNote] = useState<NoteRequest | null>(null);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle ? data.wallets.filter((w) => `${w.name} ${w.email} ${w.referralCode}`.toLowerCase().includes(needle)) : data.wallets;
  }, [data.wallets, q]);

  return (
    <div>
      {feedback}
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email or referral code" className="max-w-sm mb-3" />
      {grantFor && (
        <div className="mb-4 flex flex-wrap items-end gap-2 rounded-lg border border-[#D4AF37]/60 p-3 bg-[#FEF9EC] dark:bg-[#D4AF37]/10">
          <div className="text-sm font-semibold w-full">Grant bonus credits to {grantFor.name}</div>
          <Input type="number" min={1} max={5000} value={credits} onChange={(e) => setCredits(e.target.value)} className="w-28" aria-label="Credits" />
          <Button
            size="sm"
            onClick={() =>
              setNote({
                title: `Grant ${credits} credits to ${grantFor.name}`,
                label: 'Reason (kept in the ledger and audit log)',
                confirmLabel: 'Grant credits',
                minLength: 3,
                onSubmit: (n) =>
                  run(grantFor.userId, () => api.admin.grantCredits(grantFor.userId, Number(credits), n), `${credits} bonus credits granted.`).then(() => setGrantFor(null)),
              })
            }
          >
            Continue
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setGrantFor(null)}>Cancel</Button>
        </div>
      )}
      {rows.length === 0 ? (
        <EmptyState title="No matching users" />
      ) : (
        <Table>
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Credits</th>
              <th>Status</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((w) => (
              <tr key={w.userId}>
                <td>
                  <div className="font-semibold">{w.name}</div>
                  <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">{w.email} · {w.referralCode}</div>
                </td>
                <td>
                  {w.role === 'admin' ? (
                    <Badge tone="gold">admin</Badge>
                  ) : (
                    <Select
                      value={w.role}
                      aria-label={`Role for ${w.name}`}
                      className="!py-1 !text-xs w-28"
                      onChange={(e) => run(w.userId, () => api.admin.setUserRole(w.userId, e.target.value as 'reader' | 'creator' | 'publisher'), `${w.name} is now a ${e.target.value}.`)}
                    >
                      <option value="reader">reader</option>
                      <option value="creator">creator</option>
                      <option value="publisher">publisher</option>
                    </Select>
                  )}
                </td>
                <td className="font-mono text-xs">
                  {w.totalCredits}
                  <div className="text-[#6B7280]">{w.purchasedCredits} paid · {w.promoCredits} bonus</div>
                </td>
                <td><Badge tone={statusTone(w.status)}>{w.status}</Badge></td>
                <td>
                  <div className="flex justify-end gap-1.5">
                    <Button size="sm" variant="secondary" onClick={() => setGrantFor({ userId: w.userId, name: w.name })}>Bonus</Button>
                    {w.role !== 'admin' && (
                      <Button
                        size="sm"
                        variant={w.status === 'active' ? 'ghost' : 'secondary'}
                        loading={busyId === w.userId}
                        onClick={() =>
                          (w.status === 'suspended' || window.confirm(`Suspend ${w.name}? They will be signed out everywhere.`)) &&
                          run(w.userId, () => api.admin.setUserStatus(w.userId, w.status === 'active' ? 'suspended' : 'active'), w.status === 'active' ? `${w.name} suspended.` : `${w.name} restored.`)
                        }
                      >
                        {w.status === 'active' ? 'Suspend' : 'Restore'}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <NoteDialog request={note} onClose={() => setNote(null)} />
    </div>
  );
}

export function PaymentsTab({ data, onChange }: { data: AdminOverviewData; onChange: () => unknown }) {
  const [view, setView] = useState<'payments' | 'unlocks' | 'ledger'>('payments');
  const { run, feedback } = useAdminAction(onChange);
  const [note, setNote] = useState<NoteRequest | null>(null);
  return (
    <div>
      {feedback}
      <Tabs
        value={view}
        onChange={setView}
        tabs={[
          { id: 'payments', label: 'Payments' },
          { id: 'unlocks', label: 'Paid reads' },
          { id: 'ledger', label: 'Credit ledger' },
        ]}
      />
      {view === 'payments' && (
        <Table>
          <thead>
            <tr><th>Reference</th><th>Reader</th><th>Package</th><th>Amount</th><th>Status</th><th>Created</th></tr>
          </thead>
          <tbody>
            {data.payments.map((p) => (
              <tr key={p.id}>
                <td className="font-mono text-xs">{p.transactionRef}<div className="text-[#9CA3AF]">{p.gatewayReference}</div></td>
                <td>{p.userName}</td>
                <td>{p.packageName}<div className="text-xs text-[#6B7280]">{p.paymentMethod}{p.gatewayChannel ? ` · ${p.gatewayChannel}` : ''}</div></td>
                <td className="font-mono">{naira(p.amountNaira)}</td>
                <td><Badge tone={statusTone(p.status)}>{p.status}</Badge>{p.failureReason && <div className="text-xs text-[#6B7280] mt-1">{p.failureReason}</div>}</td>
                <td className="text-xs whitespace-nowrap">{dateTime(p.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {view === 'unlocks' && (
        <Table>
          <thead>
            <tr><th>Reader</th><th>Story</th><th>Credits</th><th>Value</th><th>Status</th><th className="text-right">Action</th></tr>
          </thead>
          <tbody>
            {data.unlocks.map((u) => (
              <tr key={u.id}>
                <td>{u.readerName}<div className="text-xs text-[#6B7280]">{timeAgo(u.unlockedAt)}</div></td>
                <td><Link to={`/articles/${u.articleSlug}`} className="hover:underline">{u.articleTitle}</Link><div className="text-xs text-[#6B7280]">{u.authorName}</div></td>
                <td className="font-mono text-xs">{u.creditsCharged}<div className="text-[#6B7280]">{u.purchasedCreditsUsed} paid · {u.promoCreditsUsed} bonus</div></td>
                <td className="font-mono">{naira(u.monetaryValueNaira)}</td>
                <td><Badge tone={statusTone(u.status)}>{u.status}</Badge></td>
                <td className="text-right">
                  {u.status === 'unlocked' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setNote({
                          title: `Refund ${u.creditsCharged} credits to ${u.readerName}`,
                          label: 'Reason',
                          confirmLabel: 'Refund',
                          danger: true,
                          minLength: 3,
                          onSubmit: (n) => run(u.id, () => api.admin.refundUnlock(u.readingTxId, n), 'Credits returned and creator share reversed.'),
                        })
                      }
                    >
                      Refund
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {view === 'ledger' && (
        <Table>
          <thead>
            <tr><th>When</th><th>User</th><th>Entry</th><th>Paid Δ</th><th>Bonus Δ</th><th>Balance after</th></tr>
          </thead>
          <tbody>
            {data.ledger.map((l) => (
              <tr key={l.id}>
                <td className="text-xs whitespace-nowrap">{dateTime(l.createdAt)}</td>
                <td>{l.userName}</td>
                <td className="text-xs">{l.description}<div className="font-mono text-[#9CA3AF]">{l.referenceId}</div></td>
                <td className="font-mono">{l.deltaPurchased}</td>
                <td className="font-mono">{l.deltaPromo}</td>
                <td className="font-mono text-xs">{l.balancePurchasedAfter} / {l.balancePromoAfter}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <NoteDialog request={note} onClose={() => setNote(null)} />
    </div>
  );
}

export function FraudTab({ data, onChange }: { data: AdminOverviewData; onChange: () => unknown }) {
  const { run, busyId, feedback } = useAdminAction(onChange);
  if (data.fraudAlerts.length === 0) return <EmptyState title="No fraud alerts" />;
  return (
    <div>
      {feedback}
      <Table>
        <thead>
          <tr><th>Alert</th><th>User</th><th>Details</th><th>Status</th><th className="text-right">Action</th></tr>
        </thead>
        <tbody>
          {data.fraudAlerts.map((f) => (
            <tr key={f.id}>
              <td>
                <Badge tone={f.severity === 'high' ? 'red' : f.severity === 'medium' ? 'amber' : 'neutral'}>{f.severity}</Badge>
                <div className="mt-1 font-mono text-xs">{f.alertType}</div>
                <div className="text-xs text-[#6B7280]">{timeAgo(f.createdAt)}</div>
              </td>
              <td>{f.userName}</td>
              <td className="text-xs max-w-md">{f.details}<div className="font-mono text-[#9CA3AF]">{f.referenceId}</div></td>
              <td><Badge tone={statusTone(f.status)}>{f.status}</Badge></td>
              <td className="text-right">
                <Button size="sm" variant="secondary" loading={busyId === f.id} onClick={() => run(f.id, () => api.admin.setFraudAlert(f.id, f.status === 'open' ? 'resolved' : 'open'), f.status === 'open' ? 'Alert resolved.' : 'Alert reopened.')}>
                  {f.status === 'open' ? 'Resolve' : 'Reopen'}
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
