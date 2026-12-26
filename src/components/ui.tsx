import React, { useEffect, useId, useRef } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';

/** Small set of shared building blocks in the MMS PLUS navy, gold and cream palette. */

type ButtonVariant = 'primary' | 'gold' | 'secondary' | 'ghost' | 'danger';

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  primary: 'bg-[#0B1933] text-[#F5E6B8] hover:bg-[#13274D] dark:bg-[#D4AF37] dark:text-[#0B1933] dark:hover:bg-[#E7C452]',
  gold: 'bg-[#D4AF37] text-[#0B1933] hover:bg-[#E7C452]',
  secondary:
    'bg-white text-[#0B1933] border border-[#D6CEBE] hover:border-[#0B1933] dark:bg-[#0E192E] dark:text-[#E2E8F0] dark:border-[#24365A] dark:hover:border-[#D4AF37]',
  ghost: 'text-[#0B1933] hover:bg-[#F1ECE1] dark:text-[#E2E8F0] dark:hover:bg-[#13223D]',
  danger: 'bg-[#B91C1C] text-white hover:bg-[#991B1B]',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  children,
  disabled,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: 'sm' | 'md'; loading?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-4 py-2 text-sm'
      } ${BUTTON_STYLES[variant]} ${className}`}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Card({ className = '', children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={`rounded-xl border border-[#E5E0D5] bg-white dark:bg-[#0E192E] dark:border-[#1E2E4A] ${className}`}
    >
      {children}
    </div>
  );
}

export function PageHeader({ title, eyebrow, actions, children }: { title: string; eyebrow?: string; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
      <div className="min-w-0">
        {eyebrow && <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#2DD4BF] mb-1">{eyebrow}</div>}
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0B1933] dark:text-[#F8FAFC]">{title}</h1>
        {children && <div className="mt-1.5 text-sm text-[#4B5563] dark:text-[#94A3B8] max-w-2xl">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Page({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  return <div className={`${narrow ? 'max-w-[760px]' : 'max-w-[1200px]'} mx-auto px-4 sm:px-6 py-8`}>{children}</div>;
}

const ALERT_STYLES = {
  info: { box: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A] dark:bg-[#1E3A8A]/20 dark:border-[#3B82F6]/40 dark:text-[#BFDBFE]', Icon: Info },
  success: { box: 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534] dark:bg-[#166534]/20 dark:border-[#22C55E]/40 dark:text-[#BBF7D0]', Icon: CheckCircle2 },
  warning: { box: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E] dark:bg-[#92400E]/20 dark:border-[#F59E0B]/40 dark:text-[#FDE68A]', Icon: AlertTriangle },
  error: { box: 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B] dark:bg-[#991B1B]/20 dark:border-[#EF4444]/40 dark:text-[#FECACA]', Icon: XCircle },
};

export function Alert({ tone = 'info', children, className = '' }: { tone?: keyof typeof ALERT_STYLES; children: React.ReactNode; className?: string }) {
  const { box, Icon } = ALERT_STYLES[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm ${box} ${className}`}>
      <Icon className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const inputClass =
  'w-full rounded-lg border border-[#D6CEBE] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#0B1933] focus:outline-none dark:bg-[#091326] dark:border-[#24365A] dark:text-[#F1F5F9] dark:focus:border-[#D4AF37]';

export function Field({ label, hint, error, children }: { label: string; hint?: React.ReactNode; error?: string | null; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-semibold text-[#374151] dark:text-[#CBD5E1]">
        {label}
      </label>
      {children(id)}
      {error ? (
        <p className="text-xs text-[#B91C1C] dark:text-[#FCA5A5]">{error}</p>
      ) : hint ? (
        <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className = '', ...rest }, ref) => (
  <input ref={ref} {...rest} className={`${inputClass} ${className}`} />
));

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className = '', ...rest }, ref) => <textarea ref={ref} {...rest} className={`${inputClass} ${className}`} />
);

export function Select({ className = '', children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={`${inputClass} ${className}`}>
      {children}
    </select>
  );
}

const BADGE_TONES = {
  neutral: 'bg-[#F3F4F6] text-[#374151] dark:bg-[#1E293B] dark:text-[#CBD5E1]',
  gold: 'bg-[#FEF9EC] text-[#9A6B16] dark:bg-[#D4AF37]/15 dark:text-[#F5D061]',
  green: 'bg-[#DCFCE7] text-[#166534] dark:bg-[#166534]/30 dark:text-[#86EFAC]',
  blue: 'bg-[#DBEAFE] text-[#1E40AF] dark:bg-[#1E40AF]/30 dark:text-[#93C5FD]',
  amber: 'bg-[#FEF3C7] text-[#92400E] dark:bg-[#92400E]/30 dark:text-[#FCD34D]',
  red: 'bg-[#FEE2E2] text-[#991B1B] dark:bg-[#991B1B]/30 dark:text-[#FCA5A5]',
};
export type BadgeTone = keyof typeof BADGE_TONES;

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: React.ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${BADGE_TONES[tone]}`}>{children}</span>;
}

export function statusTone(status: string): BadgeTone {
  if (['published', 'paid', 'verified', 'approved', 'rewarded', 'unlocked', 'resolved', 'visible', 'active', 'completed'].includes(status)) return 'green';
  if (['pending_review', 'pending', 'processing', 'scheduled_thursday', 'open', 'pending_purchase'].includes(status)) return 'amber';
  if (['rejected', 'failed', 'suspended', 'hidden', 'refunded', 'reversed', 'abandoned'].includes(status)) return 'red';
  if (status === 'draft' || status === 'archived') return 'neutral';
  return 'blue';
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-sm text-[#6B7280] dark:text-[#94A3B8]" role="status">
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="text-center py-10 px-4">
      <div className="font-serif text-lg font-semibold text-[#0B1933] dark:text-[#F8FAFC]">{title}</div>
      {children && <div className="mt-1 text-sm text-[#6B7280] dark:text-[#94A3B8] max-w-md mx-auto">{children}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <Card className="p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">{label}</div>
      <div className="mt-1 font-mono text-xl font-bold text-[#0B1933] dark:text-[#F5D061] tabular-nums">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-[#6B7280] dark:text-[#94A3B8]">{hint}</div>}
    </Card>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  width = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  width?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-6 bg-[#050B16]/70 overflow-y-auto" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative w-full ${width} rounded-2xl bg-[#FAF8F3] dark:bg-[#0A1425] border border-[#D6CEBE] dark:border-[#1E2E4A] shadow-2xl focus:outline-none`}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
          <h2 className="text-lg font-bold text-[#0B1933] dark:text-[#F8FAFC]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-md hover:bg-[#F1ECE1] dark:hover:bg-[#13223D] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: Array<{ id: T; label: string; count?: number }>; value: T; onChange: (v: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto lg:overflow-visible lg:flex-wrap border-b border-[#E5E0D5] dark:border-[#1E2E4A] mb-5 -mx-1 px-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={`px-3 py-2 text-sm font-medium whitespace-nowrap border-b-2 -mb-px cursor-pointer ${
            value === t.id
              ? 'border-[#D4AF37] text-[#0B1933] dark:text-[#F5D061]'
              : 'border-transparent text-[#6B7280] hover:text-[#0B1933] dark:text-[#94A3B8] dark:hover:text-[#F1F5F9]'
          }`}
        >
          {t.label}
          {t.count ? <span className="ml-1.5 rounded-full bg-[#D4AF37] text-[#0B1933] px-1.5 text-[10px] font-bold">{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Simple responsive table wrapper. */
export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm text-left [&_th]:px-3 [&_th]:py-2 [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-[#6B7280] dark:[&_th]:text-[#94A3B8] [&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top [&_tbody_tr]:border-t [&_tbody_tr]:border-[#F1ECE1] dark:[&_tbody_tr]:border-[#1E2E4A]">
        {children}
      </table>
    </div>
  );
}

/** Runs an async action and turns any thrown error into a message. */
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}
