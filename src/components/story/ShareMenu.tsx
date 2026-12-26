import { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Facebook, Linkedin, Mail, MessageCircle, Share2, type LucideIcon } from 'lucide-react';

/** The X wordmark, drawn to sit alongside the line icons. */
const XLogo = (({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.36 5.77L17.75 3Zm-1.08 16.2h1.7L7.4 4.7H5.58l11.09 14.5Z" />
  </svg>
)) as unknown as LucideIcon;
import { Button } from '../ui.tsx';

/** Copies text, falling back to a hidden textarea where the Clipboard API is missing or blocked. */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

/**
 * Share button that always opens a menu: copy the link, or send it to WhatsApp,
 * LinkedIn, X, Facebook or email. The device's own share sheet is offered as an
 * extra option where it exists, because desktop browsers often report it but do nothing.
 */
export function ShareMenu({ title, text, url, onShare }: { title: string; text?: string; url: string; onShare?: (channel: string) => void }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'failed' | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const menuId = useId();
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && window.matchMedia?.('(pointer: coarse)').matches;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        wrap.current?.querySelector<HTMLButtonElement>('button[aria-haspopup]')?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => wrap.current?.querySelector<HTMLElement>('[data-first]')?.focus());
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    const ok = await copyText(url);
    setCopied(ok ? 'ok' : 'failed');
    if (ok) {
      onShare?.('copy');
      setOpen(false);
    } else {
      input.current?.select();
    }
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title, text, url });
      onShare?.('native');
      setOpen(false);
    } catch (err) {
      // Cancelling the sheet is fine; anything else falls back to copying the link.
      if ((err as DOMException)?.name !== 'AbortError') await copy();
    }
  };

  const enc = encodeURIComponent;
  const targets: Array<{ id: string; label: string; icon: LucideIcon; href: string }> = [
    { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle, href: `https://wa.me/?text=${enc(`${title}\n${url}`)}` },
    { id: 'linkedin', label: 'LinkedIn', icon: Linkedin, href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
    { id: 'x', label: 'X', icon: XLogo, href: `https://x.com/intent/post?text=${enc(title)}&url=${enc(url)}` },
    { id: 'facebook', label: 'Facebook', icon: Facebook, href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}` },
    { id: 'email', label: 'Email', icon: Mail, href: `mailto:?subject=${enc(title)}&body=${enc(`${text ? `${text}\n\n` : ''}${url}`)}` },
  ];

  return (
    <div ref={wrap} className="relative">
      <Button variant="ghost" size="sm" aria-haspopup="true" aria-expanded={open} aria-controls={menuId} onClick={() => setOpen((v) => !v)}>
        {copied === 'ok' ? <Check className="w-4 h-4 text-positive" /> : <Share2 className="w-4 h-4" />}
        {copied === 'ok' ? 'Link copied' : 'Share'}
      </Button>
      {open && (
        <div
          id={menuId}
          role="dialog"
          aria-label="Share this story"
          className="absolute right-0 top-full z-40 mt-2 w-[min(320px,calc(100vw-2.5rem))] rounded-xl border border-line bg-surface p-3 shadow-[0_18px_40px_-12px_rgb(11_25_51/0.28)] animate-fade-up"
        >
          <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-3 px-1">Share this story</div>
          <div className="mt-2 flex items-center gap-1.5">
            <input
              ref={input}
              readOnly
              value={url}
              aria-label="Link to this story"
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 h-9 rounded-md border border-line bg-surface-2/60 px-2.5 text-[12.5px] text-ink-2 font-mono"
            />
            <Button size="sm" onClick={copy} data-first="">
              <Copy className="w-3.5 h-3.5" /> Copy
            </Button>
          </div>
          {copied === 'failed' && <p className="mt-1.5 px-1 text-xs text-caution">Your browser blocked copying. The link is selected: press Ctrl+C or ⌘C.</p>}
          <ul className="mt-3 grid grid-cols-2 gap-1">
            {targets.map((t) => (
              <li key={t.id}>
                <a
                  href={t.href}
                  target={t.id === 'email' ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  onClick={() => {
                    onShare?.(t.id);
                    setOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13.5px] text-ink-2 hover:bg-surface-2 hover:text-ink"
                >
                  <t.icon className="w-4 h-4 text-ink-3" aria-hidden="true" />
                  {t.label}
                </a>
              </li>
            ))}
            {canNativeShare && (
              <li>
                <button type="button" onClick={nativeShare} className="w-full flex items-center gap-2 rounded-md px-2.5 py-2 text-[13.5px] text-ink-2 hover:bg-surface-2 hover:text-ink cursor-pointer">
                  <Share2 className="w-4 h-4 text-ink-3" aria-hidden="true" />
                  More options
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
