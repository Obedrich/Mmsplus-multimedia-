import { useState } from 'react';
import { Button, Card, Field, Input, Table } from '../../components/ui.tsx';
import { api } from '../../lib/api.ts';
import { naira } from '../../lib/format.ts';
import { ARTICLE_CATEGORIES, type AdminOverviewData, type AdminSettings, type ArticleCategory } from '../../types/mms.ts';
import { useAdminAction } from './shared.tsx';

export function SettingsTab({ data, onChange }: { data: AdminOverviewData; onChange: () => unknown }) {
  const [s, setS] = useState<AdminSettings>(data.settings);
  const { run, busyId, feedback } = useAdminAction(onChange);
  const set = <K extends keyof AdminSettings>(k: K, v: AdminSettings[K]) => setS((prev) => ({ ...prev, [k]: v }));
  const num = (v: string) => (v === '' ? 0 : Number(v));

  const save = () =>
    run(
      'settings',
      () =>
        api.admin.updateSettings({
          creditValueNaira: s.creditValueNaira,
          categoryCredits: s.categoryCredits,
          referrerBonusCredits: s.referrerBonusCredits,
          referredWelcomeCredits: s.referredWelcomeCredits,
          minWithdrawalNaira: s.minWithdrawalNaira,
          requireArticleReview: s.requireArticleReview,
          earningsHoldDays: s.earningsHoldDays,
          autoPayoutsEnabled: s.autoPayoutsEnabled,
          refundRequestWindowDays: s.refundRequestWindowDays,
        }),
      'Settings saved.'
    );

  return (
    <div className="space-y-6">
      {feedback}
      <Card className="p-5">
        <h2 className="text-lg font-bold mb-4">Pricing</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field label="Value of one credit (₦)" hint="Changes what new purchases are worth when readers unlock.">
            {(id) => <Input id={id} type="number" min={1} step="0.5" value={s.creditValueNaira} onChange={(e) => set('creditValueNaira', num(e.target.value))} />}
          </Field>
          {ARTICLE_CATEGORIES.map((c) => (
            <Field key={c} label={`${c} (credits)`} hint={naira(s.categoryCredits[c] * s.creditValueNaira)}>
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={1}
                  value={s.categoryCredits[c]}
                  onChange={(e) => set('categoryCredits', { ...s.categoryCredits, [c as ArticleCategory]: num(e.target.value) })}
                />
              )}
            </Field>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-lg font-bold mb-4">Referrals, payouts and content</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field label="Referrer bonus (credits)" hint="Given when the invited reader first buys.">
            {(id) => <Input id={id} type="number" min={0} value={s.referrerBonusCredits} onChange={(e) => set('referrerBonusCredits', num(e.target.value))} />}
          </Field>
          <Field label="Welcome bonus (credits)" hint="Given to the invited reader at sign-up.">
            {(id) => <Input id={id} type="number" min={0} value={s.referredWelcomeCredits} onChange={(e) => set('referredWelcomeCredits', num(e.target.value))} />}
          </Field>
          <Field label="Minimum payout (₦)">
            {(id) => <Input id={id} type="number" min={100} value={s.minWithdrawalNaira} onChange={(e) => set('minWithdrawalNaira', num(e.target.value))} />}
          </Field>
          <Field label="Earnings hold (days)" hint="New earnings wait this long before creators can withdraw them, so refunds can still reverse them.">
            {(id) => <Input id={id} type="number" min={0} max={60} value={s.earningsHoldDays} onChange={(e) => set('earningsHoldDays', num(e.target.value))} />}
          </Field>
          <Field label="Refund request window (days)">
            {(id) => <Input id={id} type="number" min={1} max={90} value={s.refundRequestWindowDays} onChange={(e) => set('refundRequestWindowDays', num(e.target.value))} />}
          </Field>
        </div>
        <div className="mt-5 space-y-3">
          <Toggle
            checked={s.requireArticleReview}
            onChange={(v) => set('requireArticleReview', v)}
            label="Review new stories before they go live"
            hint="When off, creators publish straight away."
          />
          <Toggle
            checked={s.autoPayoutsEnabled}
            onChange={(v) => set('autoPayoutsEnabled', v)}
            label="Pay verified payout requests automatically on Thursdays"
            hint={data.integrations.paystack ? 'Sends Paystack Transfers from your Paystack balance. Turn off transfer OTP in Paystack first.' : 'Needs Paystack to be set up.'}
          />
        </div>
      </Card>
      <Button onClick={save} loading={busyId === 'settings'}>Save settings</Button>

      <Packages data={data} onChange={onChange} />
    </div>
  );
}

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex items-start gap-3 cursor-pointer">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 w-4 h-4 accent-[#0B1933] dark:accent-[#D4AF37]" />
      <span>
        <span className="text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-[#6B7280] dark:text-[#94A3B8]">{hint}</span>}
      </span>
    </label>
  );
}

function Packages({ data, onChange }: { data: AdminOverviewData; onChange: () => unknown }) {
  const { run, busyId, feedback } = useAdminAction(onChange);
  const [edits, setEdits] = useState<Record<string, { priceNaira: number; credits: number; bonusCredits: number }>>({});
  const [draft, setDraft] = useState({ name: '', priceNaira: 1000, credits: 100, bonusCredits: 0, description: '' });

  return (
    <Card className="p-5">
      <h2 className="text-lg font-bold mb-4">Credit packages</h2>
      {feedback}
      <Table>
        <thead>
          <tr><th>Package</th><th>Price (₦)</th><th>Credits</th><th>Bonus</th><th>Status</th><th className="text-right">Actions</th></tr>
        </thead>
        <tbody>
          {data.packages.map((p) => {
            const e = edits[p.id] ?? { priceNaira: p.priceNaira, credits: p.credits, bonusCredits: p.bonusCredits };
            const change = (k: keyof typeof e, v: string) => setEdits({ ...edits, [p.id]: { ...e, [k]: Number(v) } });
            return (
              <tr key={p.id}>
                <td className="font-semibold">{p.name}</td>
                <td><Input type="number" className="!py-1 w-28" value={e.priceNaira} onChange={(ev) => change('priceNaira', ev.target.value)} aria-label={`${p.name} price`} /></td>
                <td><Input type="number" className="!py-1 w-24" value={e.credits} onChange={(ev) => change('credits', ev.target.value)} aria-label={`${p.name} credits`} /></td>
                <td><Input type="number" className="!py-1 w-20" value={e.bonusCredits} onChange={(ev) => change('bonusCredits', ev.target.value)} aria-label={`${p.name} bonus`} /></td>
                <td className="text-xs">{p.isActive ? 'On sale' : 'Hidden'}</td>
                <td>
                  <div className="flex justify-end gap-1.5">
                    {edits[p.id] && (
                      <Button size="sm" loading={busyId === p.id} onClick={() => run(p.id, () => api.admin.updatePackage(p.id, e), `${p.name} updated.`).then(() => setEdits(({ [p.id]: _, ...rest }) => rest))}>
                        Save
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => run(p.id, () => api.admin.updatePackage(p.id, { isActive: !p.isActive }), p.isActive ? `${p.name} hidden.` : `${p.name} back on sale.`)}>
                      {p.isActive ? 'Hide' : 'Show'}
                    </Button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
      <div className="mt-5 grid sm:grid-cols-5 gap-2 items-end">
        <Field label="New package">{(id) => <Input id={id} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Name" />}</Field>
        <Field label="Price (₦)">{(id) => <Input id={id} type="number" value={draft.priceNaira} onChange={(e) => setDraft({ ...draft, priceNaira: Number(e.target.value) })} />}</Field>
        <Field label="Credits">{(id) => <Input id={id} type="number" value={draft.credits} onChange={(e) => setDraft({ ...draft, credits: Number(e.target.value) })} />}</Field>
        <Field label="Bonus">{(id) => <Input id={id} type="number" value={draft.bonusCredits} onChange={(e) => setDraft({ ...draft, bonusCredits: Number(e.target.value) })} />}</Field>
        <Button
          loading={busyId === 'new'}
          disabled={draft.name.trim().length < 2}
          onClick={() => run('new', () => api.admin.createPackage(draft), `${draft.name} added.`).then(() => setDraft({ name: '', priceNaira: 1000, credits: 100, bonusCredits: 0, description: '' }))}
        >
          Add package
        </Button>
      </div>
    </Card>
  );
}
