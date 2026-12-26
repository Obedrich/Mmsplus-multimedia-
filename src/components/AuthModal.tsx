import React, { useEffect, useState } from 'react';
import { BookOpen, Building2, Check, Gift, PenTool, X } from 'lucide-react';
import { api, type ResolvedReferralInfo } from '../lib/api.ts';
import type { UserProfile, WalletSummary } from '../types/mms.ts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (payload: { token: string; user: UserProfile; wallet: WalletSummary }) => void;
  defaultTab?: 'login' | 'register';
  defaultRole?: 'reader' | 'publisher' | 'creator';
  initialReferralCode?: string;
}

const SIGNUP_ROLE_OPTIONS: Array<{
  id: 'reader' | 'publisher' | 'creator';
  title: string;
  badge: string;
  description: string;
  icon: typeof BookOpen;
  activeBorder: string;
  badgeColor: string;
}> = [
  {
    id: 'reader',
    title: 'Reader Account',
    badge: 'Credit Wallet',
    description: 'Buy prepaid reading credits, unlock full articles & track receipts.',
    icon: BookOpen,
    activeBorder:
      'border-[#0D9488] bg-[#F0FDFA] dark:bg-[#0D9488]/15 ring-1 ring-[#0D9488]',
    badgeColor: 'text-[#0F766E] dark:text-[#2DD4BF]',
  },
  {
    id: 'publisher',
    title: 'Publisher Account',
    badge: 'Media / Desk',
    description: 'Publish institutional reports across desks & earn 80% revenue share.',
    icon: Building2,
    activeBorder:
      'border-[#2563EB] bg-[#EFF6FF] dark:bg-[#2563EB]/15 ring-1 ring-[#2563EB]',
    badgeColor: 'text-[#1D4ED8] dark:text-[#60A5FA]',
  },
  {
    id: 'creator',
    title: 'Creator Account',
    badge: 'Independent Author',
    description: 'Publish original stories, retain copyright & withdraw 80% payouts.',
    icon: PenTool,
    activeBorder:
      'border-[#D4AF37] bg-[#FEF9EC] dark:bg-[#D4AF37]/15 ring-1 ring-[#D4AF37]',
    badgeColor: 'text-[#9A6B16] dark:text-[#F5D061]',
  },
];

const DEMO_PERSONAS = [
  {
    id: 'usr-reader-active',
    name: 'Amaka Nwosu',
    roleLabel: 'Reader Account · 45 Credits',
    badgeClass: 'text-[#0F766E] dark:text-[#2DD4BF]',
    detail: 'Active prepaid reader wallet with referral code MMS-AMAKA45',
  },
  {
    id: 'usr-reader-zero',
    name: 'Tunde Bakare',
    roleLabel: 'Reader Account · 0 Credits',
    badgeClass: 'text-[#B45309] dark:text-[#FBBF24]',
    detail: 'Exhausted reader wallet to test low-balance & top-up flow',
  },
  {
    id: 'usr-publisher-lagos',
    name: 'Lagos Maritime Press',
    roleLabel: 'Publisher Account · 80% Share',
    badgeClass: 'text-[#1D4ED8] dark:text-[#60A5FA]',
    detail: 'Editorial publishing house with 80/20 syndicate settlement',
  },
  {
    id: 'usr-creator-chidi',
    name: 'Chidi Okafor',
    roleLabel: 'Creator Account · 80% Share',
    badgeClass: 'text-[#9A6B16] dark:text-[#F5D061]',
    detail: 'Independent journalist with ₦12,080+ withdrawable balance',
  },
  {
    id: 'usr-admin-ngozi',
    name: 'Dr. Ngozi Adeyemi',
    roleLabel: 'Administrator',
    badgeClass: 'text-[#4B5563] dark:text-[#CBD5E1]',
    detail: 'Full pricing, packages, refunds, referrals & fraud controls',
  },
];

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthenticated,
  defaultTab = 'login',
  defaultRole = 'reader',
  initialReferralCode = '',
}) => {
  const [tab, setTab] = useState<'login' | 'register'>(defaultTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'reader' | 'publisher' | 'creator'>(defaultRole);
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [resolvedRef, setResolvedRef] = useState<ResolvedReferralInfo | null>(null);
  const [refLookupError, setRefLookupError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setTab(defaultTab);
    setRole(defaultRole);
    if (initialReferralCode) {
      setReferralCode(initialReferralCode);
      setTab('register');
    }
    setError(null);
  }, [isOpen, defaultTab, defaultRole, initialReferralCode]);

  useEffect(() => {
    const code = referralCode.trim();
    if (!isOpen || tab !== 'register' || !code) {
      setResolvedRef(null);
      setRefLookupError(null);
      return;
    }

    const timer = setTimeout(() => {
      api
        .resolveReferralCode(code)
        .then((res) => {
          setResolvedRef(res);
          setRefLookupError(null);
        })
        .catch(() => {
          setResolvedRef(null);
          setRefLookupError('Referral code not recognized.');
        });
    }, 200);

    return () => clearTimeout(timer);
  }, [referralCode, isOpen, tab]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        tab === 'login'
          ? await api.login({ email, password })
          : await api.register({
              name,
              email,
              password,
              role,
              referralCode: referralCode.trim() || undefined,
            });
      onAuthenticated(res);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = async (demoUserId: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await api.demoLogin(demoUserId);
      onAuthenticated(res);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to switch demo account.');
    } finally {
      setLoading(false);
    }
  };

  const submitLabel =
    role === 'publisher'
      ? 'Register Publisher Account'
      : role === 'creator'
      ? 'Register Creator Account'
      : 'Register Reader Account';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1933]/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="bg-white dark:bg-[#0E192E] border border-[#D6CEBE] dark:border-[#1E2E4A] rounded-xl max-w-3xl w-full shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-r from-[#0B1933] via-[#13315C] to-[#0D6E66] text-[#FAF8F3] shrink-0">
          <div>
            <h2 id="auth-modal-title" className="font-serif text-xl font-semibold">
              MMS PLUS Account Access
            </h2>
            <p className="text-xs text-[#DCE4F0] mt-0.5">
              Choose Reader, Publisher, or Creator — distinct wallets, publishing &amp; 80/20 earnings
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="p-2 text-[#DCE4F0] hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 grid md:grid-cols-12 gap-6 overflow-y-auto">
          {/* Standard Login / Register Form */}
          <div className="md:col-span-7">
            <div className="flex items-center gap-1 p-1 bg-[#EFF3F8] dark:bg-[#091326] rounded-lg mb-4 border border-transparent dark:border-[#1E2E4A]">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  tab === 'login'
                    ? 'bg-[#0B1933] text-[#F5D061] dark:bg-[#D4AF37] dark:text-[#0B1933] shadow-xs'
                    : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#0B1933] dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError(null);
                }}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  tab === 'register'
                    ? 'bg-[#0B1933] text-[#F5D061] dark:bg-[#D4AF37] dark:text-[#0B1933] shadow-xs'
                    : 'text-[#4B5563] dark:text-[#94A3B8] hover:text-[#0B1933] dark:hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {tab === 'register' && (
                <div>
                  <span
                    id="auth-role-label"
                    className="block text-xs font-semibold text-[#0B1933] dark:text-[#F8FAFC] mb-2"
                  >
                    1. Choose Your Account Type
                  </span>
                  <div
                    role="radiogroup"
                    aria-labelledby="auth-role-label"
                    className="grid sm:grid-cols-3 gap-2"
                  >
                    {SIGNUP_ROLE_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const selected = role === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          data-testid={`role-option-${opt.id}`}
                          onClick={() => setRole(opt.id)}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer relative ${
                            selected
                              ? opt.activeBorder
                              : 'border-[#E5E0D5] dark:border-[#1E2E4A] bg-white dark:bg-[#091326] hover:border-[#94A3B8]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <Icon className={`w-4 h-4 shrink-0 ${opt.badgeColor}`} />
                            {selected && <Check className={`w-3.5 h-3.5 shrink-0 ${opt.badgeColor}`} />}
                          </div>
                          <div className="text-xs font-bold text-[#0B1933] dark:text-[#F8FAFC] mt-1.5 leading-tight">
                            {opt.title}
                          </div>
                          <div className={`text-[10px] font-medium mt-0.5 ${opt.badgeColor}`}>
                            {opt.badge}
                          </div>
                          <p className="text-[11px] text-[#4B5563] dark:text-[#94A3B8] mt-1 leading-snug">
                            {opt.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {tab === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    {role === 'publisher' ? 'Organization / Full Name' : 'Full Name'}
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      role === 'publisher' ? 'e.g. Lagos Maritime Press' : 'e.g. Folake Adeleke'
                    }
                    className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#94A3B8]"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.ng"
                  className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#94A3B8]"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                >
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 text-sm border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#94A3B8]"
                />
              </div>

              {tab === 'register' && (
                <div>
                  <label
                    htmlFor="auth-referral"
                    className="block text-xs font-medium text-[#374151] dark:text-[#CBD5E1] mb-1"
                  >
                    Referral Code (Optional)
                  </label>
                  <input
                    id="auth-referral"
                    type="text"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="e.g. MMS-AMAKA45"
                    className="w-full px-3 py-2 text-sm font-mono border border-[#D6CEBE] dark:border-[#253A5E] rounded-lg bg-white dark:bg-[#091326] text-[#111827] dark:text-[#F8FAFC] placeholder:text-[#94A3B8]"
                  />
                  {resolvedRef && (
                    <div className="mt-1.5 p-2 rounded-lg bg-[#ECFDF5] dark:bg-[#0D2E23] border border-[#A7F3D0] dark:border-[#115E59] text-xs text-[#065F46] dark:text-[#5EEAD4] flex items-start gap-1.5">
                      <Gift className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#0D9488] dark:text-[#2DD4BF]" />
                      <span>
                        Invited by <strong>{resolvedRef.referrerName}</strong> · +{resolvedRef.referredWelcomeCredits} Welcome Credits on registration.
                      </span>
                    </div>
                  )}
                  {refLookupError && !resolvedRef && referralCode.trim() && (
                    <div className="mt-1 text-xs text-[#B45309] dark:text-[#FBBF24]">{refLookupError}</div>
                  )}
                </div>
              )}

              {error && (
                <div className="p-2.5 text-xs text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#2C1015] border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 text-sm font-semibold text-[#FAF8F3] bg-[#0B1933] hover:bg-[#13294B] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E5C158] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Processing...' : tab === 'login' ? 'Sign In to MMS PLUS' : submitLabel}
              </button>
            </form>
          </div>

          {/* Instant Demo Persona Switcher */}
          <div className="md:col-span-5 border-t md:border-t-0 md:border-l border-[#E5E0D5] dark:border-[#1E2E4A] pt-4 md:pt-0 md:pl-6">
            <h3 className="font-serif text-base font-semibold text-[#0B1933] dark:text-[#F8FAFC] mb-1">
              Instant Evaluation Personas
            </h3>
            <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] mb-3">
              Compare Reader, Publisher, and Creator experiences immediately:
            </p>
            <div className="space-y-2">
              {DEMO_PERSONAS.map((persona) => (
                <button
                  key={persona.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleDemo(persona.id)}
                  className="w-full text-left p-2.5 rounded-lg border border-[#E5E0D5] dark:border-[#1E2E4A] bg-white dark:bg-[#091326] hover:border-[#0D9488] dark:hover:border-[#2DD4BF] hover:bg-[#F0FDFA]/50 dark:hover:bg-[#13223C] transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                      {persona.name}
                    </span>
                    <span className={`text-[11px] font-mono font-semibold tabular-nums ${persona.badgeClass}`}>
                      {persona.roleLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] mt-0.5">{persona.detail}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
