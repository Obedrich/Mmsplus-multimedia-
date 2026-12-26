import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Alert, Badge, Button, Card, EmptyState, errorMessage, Page, PageHeader, Spinner, Stat, statusTone, Table, Tabs } from '../components/ui.tsx';
import { api, type ReaderDashboardData } from '../lib/api.ts';
import { dateTime, naira } from '../lib/format.ts';
import { useSession } from '../lib/session.tsx';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';

type Tab = 'library' | 'payments' | 'ledger';

export function WalletPage() {
  useDocumentTitle('Wallet');
  const { wallet, setWallet, openBuyCredits } = useSession();
  const [data, setData] = useState<ReaderDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('library');

  useEffect(() => {
    api
      .readerDashboard()
      .then((d) => {
        setData(d);
        setWallet(d.wallet);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [setWallet]);

  const w = data?.wallet ?? wallet;

  return (
    <Page>
      <PageHeader title="Reader wallet" eyebrow="Credits & library" actions={<Button variant="gold" onClick={openBuyCredits}>Buy credits</Button>}>
        Credits never expire. Purchased credits are used before bonus credits.
      </PageHeader>

      {w && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <Stat label="Total credits" value={w.totalCredits} hint={w.isLowBalance ? 'Running low' : undefined} />
          <Stat label="Purchased" value={w.purchasedCredits} hint={`Worth ${naira(w.monetaryEquivalentNaira)}`} />
          <Stat label="Bonus" value={w.promoCredits} hint="Referral and promo credits" />
          <Stat label="Credit value" value={naira(w.creditValueNaira)} hint="Per credit" />
        </div>
      )}

      {error && <Alert tone="error">{error}</Alert>}
      {!data ? (
        !error && <Spinner />
      ) : (
        <Card className="p-4 sm:p-5">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { id: 'library', label: `Library (${data.unlocks.length})` },
              { id: 'payments', label: 'Payments' },
              { id: 'ledger', label: 'Credit history' },
            ]}
          />
          {tab === 'library' &&
            (data.unlocks.length === 0 ? (
              <EmptyState title="Nothing unlocked yet" action={<Link to="/" className="text-sm font-semibold underline">Browse stories</Link>} />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th>Story</th>
                    <th>Credits</th>
                    <th>Unlocked</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.unlocks.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <Link to={`/articles/${u.articleSlug}`} className="font-semibold hover:underline">
                          {u.articleTitle}
                        </Link>
                        <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">{u.authorName} · {u.category}</div>
                      </td>
                      <td className="font-mono">{u.creditsCharged}</td>
                      <td className="text-xs whitespace-nowrap">{dateTime(u.unlockedAt)}</td>
                      <td><Badge tone={statusTone(u.status)}>{u.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ))}
          {tab === 'payments' &&
            (data.paymentHistory.length === 0 ? (
              <EmptyState title="No payments yet" action={<Button size="sm" variant="gold" onClick={openBuyCredits}>Buy credits</Button>} />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Package</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.paymentHistory.map((p) => (
                    <tr key={p.id}>
                      <td className="font-mono text-xs">{p.transactionRef}</td>
                      <td>
                        {p.packageName}
                        <div className="text-xs text-[#6B7280] dark:text-[#94A3B8]">{p.creditsToGrant} credits · {p.paymentMethod}</div>
                      </td>
                      <td className="font-mono">{naira(p.amountNaira)}</td>
                      <td>
                        <Badge tone={statusTone(p.status)}>{p.status}</Badge>
                        {p.status === 'pending' && (
                          <Link to={`/payments/callback?reference=${encodeURIComponent(p.transactionRef)}`} className="block mt-1 text-xs underline">
                            Check again
                          </Link>
                        )}
                        {p.failureReason && <div className="mt-1 text-xs text-[#6B7280] dark:text-[#94A3B8]">{p.failureReason}</div>}
                      </td>
                      <td className="text-xs whitespace-nowrap">{dateTime(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ))}
          {tab === 'ledger' && (
            <Table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>What</th>
                  <th>Change</th>
                  <th>Balance after</th>
                </tr>
              </thead>
              <tbody>
                {data.ledger.map((l) => {
                  const delta = l.deltaPurchased + l.deltaPromo;
                  return (
                    <tr key={l.id}>
                      <td className="text-xs whitespace-nowrap">{dateTime(l.createdAt)}</td>
                      <td>{l.description}</td>
                      <td className={`font-mono ${delta < 0 ? 'text-[#B91C1C] dark:text-[#FCA5A5]' : 'text-[#166534] dark:text-[#86EFAC]'}`}>
                        {delta > 0 ? '+' : ''}
                        {delta}
                      </td>
                      <td className="font-mono">{l.balancePurchasedAfter + l.balancePromoAfter}</td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Card>
      )}
    </Page>
  );
}
