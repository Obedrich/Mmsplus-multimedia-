import { useEffect, useState } from 'react';
import { Copy, Share2 } from 'lucide-react';
import { Alert, Badge, Button, Card, EmptyState, errorMessage, Page, PageHeader, Spinner, Stat, statusTone, Table } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { date } from '../lib/format.ts';
import { useDocumentTitle } from '../lib/useDocumentTitle.ts';
import type { ReferralDashboardData } from '../types/mms.ts';

export function ReferralsPage() {
  useDocumentTitle('Refer & Earn');
  const [data, setData] = useState<ReferralDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    api.referrals().then(setData).catch((err) => setError(errorMessage(err)));
  }, []);

  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(null), 2000);
  };

  const share = async () => {
    if (!data) return;
    const text = `Join me on MMS PLUS and get ${data.referredWelcomeCredits} free reading credits.`;
    if (navigator.share) await navigator.share({ title: 'MMS PLUS', text, url: data.referralLink }).catch(() => undefined);
    else await copy(`${text} ${data.referralLink}`, 'message');
  };

  return (
    <Page>
      <PageHeader title="Refer & Earn" eyebrow="Invite readers">
        Friends who join with your link get bonus credits straight away. You earn bonus credits when they make their first purchase.
      </PageHeader>
      {error && <Alert tone="error">{error}</Alert>}
      {!data ? (
        !error && <Spinner />
      ) : (
        <>
          <Card className="p-5 mb-6">
            <div className="grid md:grid-cols-[1fr_auto] gap-4 items-end">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8]">Your link</div>
                <div className="mt-1 font-mono text-sm break-all text-[#0B1933] dark:text-[#F5D061]">{data.referralLink}</div>
                <div className="mt-2 text-xs text-[#6B7280] dark:text-[#94A3B8]">
                  Code <span className="font-mono font-semibold">{data.referralCode}</span> · they get {data.referredWelcomeCredits} credits · you get{' '}
                  {data.referrerBonusCredits} credits when they first buy
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => copy(data.referralLink, 'link')}>
                  <Copy className="w-3.5 h-3.5" /> {copied === 'link' ? 'Copied' : 'Copy link'}
                </Button>
                <Button variant="gold" size="sm" onClick={share}>
                  <Share2 className="w-3.5 h-3.5" /> {copied === 'message' ? 'Copied' : 'Share'}
                </Button>
              </div>
            </div>
          </Card>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            <Stat label="Invited" value={data.stats.totalInvited} />
            <Stat label="Rewarded" value={data.stats.rewardedCount} />
            <Stat label="Waiting for purchase" value={data.stats.pendingCount} />
            <Stat label="Credits earned" value={data.stats.totalCreditsEarned} />
          </div>
          <Card className="p-4">
            {data.referrals.length === 0 ? (
              <EmptyState title="No one has joined with your link yet" />
            ) : (
              <Table>
                <thead>
                  <tr>
                    <th>Friend</th>
                    <th>Joined</th>
                    <th>Status</th>
                    <th>Your bonus</th>
                  </tr>
                </thead>
                <tbody>
                  {data.referrals.map((r) => (
                    <tr key={r.id}>
                      <td>{r.referredUserName}</td>
                      <td className="text-xs">{date(r.createdAt)}</td>
                      <td>
                        <Badge tone={statusTone(r.status)}>{r.status === 'rewarded' ? 'Rewarded' : 'Waiting for first purchase'}</Badge>
                      </td>
                      <td className="font-mono">{r.referrerBonusCredits ? `+${r.referrerBonusCredits}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
        </>
      )}
    </Page>
  );
}
