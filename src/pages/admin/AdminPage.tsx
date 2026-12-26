import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Alert, Card, errorMessage, Page, PageHeader, Spinner, Stat, Tabs } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { naira } from '../../lib/format.ts';
import { useDocumentTitle } from '../../lib/useDocumentTitle.ts';
import type { AdminOverviewData } from '../../types/mms.ts';
import { CommentsTab, PayoutsTab, RefundsTab, ReviewTab } from './AdminQueues.tsx';
import { FraudTab, PaymentsTab, UsersTab } from './AdminPeople.tsx';
import { AuditTab, ReportsTab } from './AdminReports.tsx';
import { SettingsTab } from './AdminSettings.tsx';

type Tab = 'overview' | 'review' | 'payouts' | 'refunds' | 'users' | 'payments' | 'fraud' | 'comments' | 'settings' | 'reports' | 'audit';

export function AdminPage() {
  useDocumentTitle('Admin');
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'overview';
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await api.admin.overview());
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);

  const k = data?.kpis;
  const openFraud = data?.fraudAlerts.filter((f) => f.status === 'open').length ?? 0;
  const setTab = (t: Tab) => setParams(t === 'overview' ? {} : { tab: t }, { replace: true });

  return (
    <Page>
      <PageHeader title="Admin console" eyebrow="Platform operations">
        Every change here is recorded in the audit log with your name.
      </PageHeader>
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'review', label: 'Review queue', count: k?.pendingReviewCount },
          { id: 'payouts', label: 'Payouts', count: k?.payoutQueueCount },
          { id: 'refunds', label: 'Refund requests', count: k?.openRefundRequests },
          { id: 'users', label: 'Users & wallets' },
          { id: 'payments', label: 'Payments & reads' },
          { id: 'fraud', label: 'Fraud alerts', count: openFraud },
          { id: 'comments', label: 'Comments' },
          { id: 'settings', label: 'Pricing & settings' },
          { id: 'reports', label: 'Reports & exports' },
          { id: 'audit', label: 'Audit log' },
        ]}
      />
      {!data ? (
        !error && <Spinner />
      ) : tab === 'overview' ? (
        <Overview data={data} />
      ) : tab === 'review' ? (
        <ReviewTab onChange={reload} />
      ) : tab === 'payouts' ? (
        <PayoutsTab onChange={reload} />
      ) : tab === 'refunds' ? (
        <RefundsTab onChange={reload} />
      ) : tab === 'users' ? (
        <UsersTab data={data} onChange={reload} />
      ) : tab === 'payments' ? (
        <PaymentsTab data={data} onChange={reload} />
      ) : tab === 'fraud' ? (
        <FraudTab data={data} onChange={reload} />
      ) : tab === 'comments' ? (
        <CommentsTab />
      ) : tab === 'settings' ? (
        <SettingsTab data={data} onChange={reload} />
      ) : tab === 'reports' ? (
        <ReportsTab />
      ) : (
        <AuditTab />
      )}
    </Page>
  );
}

function Overview({ data }: { data: AdminOverviewData }) {
  const k = data.kpis;
  const integrations = [
    { name: 'Paystack payments & payouts', ok: data.integrations.paystack, fix: 'Set PAYSTACK_SECRET_KEY and the webhook URL.' },
    { name: 'Email (Resend)', ok: data.integrations.email, fix: 'Set RESEND_API_KEY; until then emails only go to the server log.' },
    { name: 'Image uploads (Vercel Blob)', ok: data.integrations.uploads, fix: 'Connect a Blob store to the Vercel project.' },
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Read revenue" value={naira(k.totalUnlockedRevenueNaira)} hint={`${naira(k.platformCommissionNaira)} platform · ${naira(k.creatorEarningsNaira)} creators`} />
        <Stat label="Credits sold" value={k.totalCreditsPurchased.toLocaleString('en-NG')} hint={`${k.totalPromoCreditsGranted.toLocaleString('en-NG')} bonus granted`} />
        <Stat label="Credits used" value={k.totalCreditsConsumed.toLocaleString('en-NG')} hint={`${k.totalUnusedCredits.toLocaleString('en-NG')} unused`} />
        <Stat label="Unused credit liability" value={naira(k.totalUnusedCreditValueNaira)} hint="Purchased credits not yet spent" />
        <Stat label="Pending payments" value={k.pendingPaymentsCount} hint={`${k.failedPaymentsCount} failed`} />
        <Stat label="Referrals" value={k.totalReferrals} hint={`${k.rewardedReferrals} rewarded`} />
        <Stat label="Stories to review" value={k.pendingReviewCount} />
        <Stat label="Payouts waiting" value={k.payoutQueueCount} hint={`${k.openRefundRequests} refund requests`} />
      </div>
      <Card className="p-5">
        <h2 className="text-lg font-bold mb-3">Integrations</h2>
        <ul className="space-y-2">
          {integrations.map((i) => (
            <li key={i.name} className="flex items-start gap-2 text-sm">
              {i.ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 text-[#16A34A]" /> : <XCircle className="w-4 h-4 mt-0.5 text-[#DC2626]" />}
              <span>
                <strong>{i.name}</strong>: {i.ok ? 'connected' : <span className="text-[#6B7280] dark:text-[#94A3B8]">not set up. {i.fix}</span>}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
