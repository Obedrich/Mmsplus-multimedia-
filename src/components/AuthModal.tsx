import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { BookOpen, Building2, Gift, PenTool } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/session.tsx';
import { Alert, Button, errorMessage, Field, Input, Modal } from './ui.tsx';

const ROLES = [
  { id: 'reader', label: 'Reader', icon: BookOpen, blurb: 'Buy credits, unlock stories' },
  { id: 'creator', label: 'Creator', icon: PenTool, blurb: 'Write and earn 80% of reads' },
  { id: 'publisher', label: 'Publisher', icon: Building2, blurb: 'Publish as an organisation' },
] as const;

const DEMO_PERSONAS = [
  { id: 'usr-reader-active', label: 'Reader with credits' },
  { id: 'usr-reader-zero', label: 'Reader, no credits' },
  { id: 'usr-creator-chidi', label: 'Creator' },
  { id: 'usr-publisher-lagos', label: 'Publisher' },
];

export function AuthModal() {
  const { auth, closeAuth, applySession, settings, pendingInvite } = useSession();
  const [mode, setMode] = useState(auth.mode);
  const [role, setRole] = useState<(typeof ROLES)[number]['id']>(auth.role);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth.open) return;
    setMode(auth.mode);
    setRole(auth.role);
    setError(null);
    setReferralCode(pendingInvite?.referralCode ?? window.sessionStorage.getItem('mms_ref') ?? '');
  }, [auth.open, auth.mode, auth.role, pendingInvite]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const session =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register({ name, email, password, role, referralCode: referralCode || undefined });
      applySession(session);
      if (mode === 'register') window.sessionStorage.removeItem('mms_ref');
      setPassword('');
      closeAuth();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const demo = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      applySession(await api.demoLogin(id));
      closeAuth();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={auth.open} onClose={closeAuth} title={mode === 'login' ? 'Sign in to MMS PLUS' : 'Create your account'}>
      <form onSubmit={submit} className="space-y-4">
        {mode === 'register' && (
          <>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Account type">
              {ROLES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={role === r.id}
                  onClick={() => setRole(r.id)}
                  className={`rounded-lg border p-2.5 text-left cursor-pointer ${
                    role === r.id
                      ? 'border-[#D4AF37] bg-[#FEF9EC] dark:bg-[#D4AF37]/15'
                      : 'border-[#E5E0D5] dark:border-[#1E2E4A] bg-white dark:bg-[#0E192E]'
                  }`}
                >
                  <r.icon className="w-4 h-4 text-[#0B1933] dark:text-[#F5D061]" />
                  <div className="mt-1 text-xs font-bold">{r.label}</div>
                  <div className="text-[10px] leading-tight text-[#6B7280] dark:text-[#94A3B8]">{r.blurb}</div>
                </button>
              ))}
            </div>
            <Field label={role === 'publisher' ? 'Organisation name' : 'Full name'}>
              {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required minLength={2} />}
            </Field>
          </>
        )}
        <Field label="Email">
          {(id) => <Input id={id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />}
        </Field>
        <Field label="Password" hint={mode === 'register' ? 'At least 8 characters.' : undefined}>
          {(id) => (
            <Input
              id={id}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              minLength={mode === 'register' ? 8 : 1}
            />
          )}
        </Field>
        {mode === 'register' && (
          <Field
            label="Referral code (optional)"
            hint={
              pendingInvite
                ? `Invited by ${pendingInvite.referrerName}: you get ${pendingInvite.referredWelcomeCredits} welcome credits.`
                : 'Have a friend’s code? You both get bonus credits.'
            }
          >
            {(id) => <Input id={id} value={referralCode} onChange={(e) => setReferralCode(e.target.value.toUpperCase())} placeholder="MMS-XXXX00" />}
          </Field>
        )}

        {error && <Alert tone="error">{error}</Alert>}

        <Button type="submit" className="w-full" loading={busy}>
          {mode === 'login' ? 'Sign in' : 'Create account'}
        </Button>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {mode === 'login' ? (
            <>
              <button type="button" className="font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer" onClick={() => setMode('register')}>
                New here? Create an account
              </button>
              <Link to="/forgot-password" onClick={closeAuth} className="text-[#6B7280] dark:text-[#94A3B8] underline">
                Forgot password?
              </Link>
            </>
          ) : (
            <button type="button" className="font-semibold text-[#0F766E] dark:text-[#2DD4BF] cursor-pointer" onClick={() => setMode('login')}>
              Already have an account? Sign in
            </button>
          )}
        </div>
        {mode === 'register' && (
          <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
            We’ll email you a link to confirm your address. Creators must confirm before submitting stories or requesting payouts.
          </p>
        )}
      </form>

      {settings?.demoLoginEnabled && mode === 'login' && (
        <div className="mt-5 pt-4 border-t border-dashed border-[#D6CEBE] dark:border-[#24365A]">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9A6B16] dark:text-[#F5D061] mb-2">
            <Gift className="w-3.5 h-3.5" /> Preview only: demo accounts
          </div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_PERSONAS.map((p) => (
              <Button key={p.id} variant="secondary" size="sm" disabled={busy} onClick={() => demo(p.id)}>
                {p.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}
