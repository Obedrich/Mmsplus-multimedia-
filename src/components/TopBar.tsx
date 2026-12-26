import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import { Bookmark, ChevronDown, Coins, Gift, LogOut, Menu, Moon, Newspaper, PenTool, Shield, Sun, UserCog, Wallet } from 'lucide-react';
import { getAccountRoleDisplay } from '../lib/walletEngine.ts';
import { isPublisherRole, useSession } from '../lib/session.tsx';

export const LOGO_URL = '/assets/aistudio/IMG-20260827-WA0018_50fdf8d8.jpg';

export function TopBar({ theme, onToggleTheme }: { theme: 'light' | 'dark'; onToggleTheme: () => void }) {
  const { user, wallet, loading, openAuth, openBuyCredits, signOut } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const outside = (e: MouseEvent) => menuRef.current && !menuRef.current.contains(e.target as Node) && setMenuOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', esc);
    };
  }, [menuOpen]);

  const links = [
    { to: '/', label: 'Publications', icon: Newspaper, show: true },
    { to: '/wallet', label: 'Wallet', icon: Wallet, show: Boolean(user) },
    { to: '/bookmarks', label: 'Saved', icon: Bookmark, show: Boolean(user) },
    { to: '/referrals', label: 'Refer & Earn', icon: Gift, show: Boolean(user) },
    { to: '/studio', label: 'Creator Studio', icon: PenTool, show: isPublisherRole(user?.role) },
    { to: '/admin', label: 'Admin', icon: Shield, show: user?.role === 'admin' },
  ].filter((l) => l.show);

  const role = user ? getAccountRoleDisplay(user.role) : null;

  return (
    <header className="sticky top-0 z-30 bg-[#0B1933]/95 dark:bg-[#050B16]/95 backdrop-blur-sm border-b border-[#D4AF37]/50">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0">
          <img src={LOGO_URL} alt="" className="w-8 h-8 rounded object-cover border border-[#D4AF37]/60" />
          <span className="font-serif text-lg sm:text-xl font-bold tracking-tight text-[#FAF8F3]">
            MMS <span className="text-[#F5D061]">PLUS</span>
          </span>
        </Link>

        <nav aria-label="Primary" className="hidden lg:flex items-center gap-5">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === '/'}
              className={({ isActive }) =>
                `text-sm font-medium pb-0.5 border-b-2 whitespace-nowrap ${
                  isActive ? 'text-[#F5D061] border-[#D4AF37]' : 'text-[#DCE4F0] border-transparent hover:text-white hover:border-[#D4AF37]/45'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {user && wallet && (
            <Link
              to="/wallet"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#2DD4BF]/45 bg-[#0D9488]/20 text-[#99F6E4] text-xs font-semibold"
              title={role ? `${role.accountLabel} · ${role.tagline}` : undefined}
            >
              <Coins className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">{wallet.totalCredits} cr</span>
            </Link>
          )}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Open menu"
              onClick={() => setMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-white/20 bg-white/5 text-[#E2E8F0] hover:border-[#D4AF37]/50 text-sm cursor-pointer"
            >
              <Menu className="w-4 h-4" />
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="fixed left-3 right-3 top-[60px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-72 rounded-xl bg-white dark:bg-[#0E192E] border border-[#D6CEBE] dark:border-[#1E2E4A] shadow-2xl z-50 text-[#111827] dark:text-[#F1F5F9] overflow-hidden"
              >
                {user && role && (
                  <div className="px-4 py-3 bg-[#FAF8F3] dark:bg-[#091326] border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#2DD4BF]">{role.accountLabel}</div>
                    <div className="text-sm font-semibold truncate">{user.name}</div>
                    <div className="text-xs text-[#6B7280] dark:text-[#94A3B8] truncate">{user.email}</div>
                  </div>
                )}
                <div className="p-2">
                  {links.map((l) => (
                    <MenuItem key={l.to} icon={l.icon} label={l.label} onClick={() => navigate(l.to)} />
                  ))}
                </div>
                <div className="p-2 border-t border-[#E5E0D5] dark:border-[#1E2E4A]">
                  {user ? (
                    <>
                      <MenuItem icon={Coins} label="Buy reading credits" onClick={() => { setMenuOpen(false); openBuyCredits(); }} />
                      <MenuItem icon={UserCog} label="Account settings" onClick={() => navigate('/account')} />
                    </>
                  ) : (
                    <>
                      <MenuItem icon={UserCog} label="Sign in" onClick={() => { setMenuOpen(false); openAuth('login'); }} />
                      <MenuItem icon={PenTool} label="Become a creator" onClick={() => { setMenuOpen(false); openAuth('register', 'creator'); }} />
                    </>
                  )}
                  <MenuItem
                    icon={theme === 'dark' ? Sun : Moon}
                    label={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                    onClick={() => { onToggleTheme(); setMenuOpen(false); }}
                  />
                  {user && (
                    <MenuItem
                      icon={LogOut}
                      label="Sign out"
                      danger
                      onClick={async () => {
                        setMenuOpen(false);
                        await signOut();
                        navigate('/');
                      }}
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="hidden sm:inline-flex p-2 rounded-lg border border-white/15 bg-white/5 text-[#E2E8F0] hover:text-[#F5D061] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <button type="button" onClick={openBuyCredits} className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B1933] bg-[#D4AF37] hover:bg-[#E7C452] rounded-lg cursor-pointer">
              Buy Credits
            </button>
          ) : loading ? (
            <span aria-hidden="true" className="w-[76px] h-9 rounded-lg bg-white/10" />
          ) : (
            <button type="button" onClick={() => openAuth('login')} className="px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B1933] bg-[#D4AF37] hover:bg-[#E7C452] rounded-lg cursor-pointer">
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

function MenuItem({ icon: Icon, label, onClick, danger }: { icon: typeof Menu; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-sm cursor-pointer ${
        danger ? 'text-[#991B1B] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1015]' : 'hover:bg-[#FAF8F3] dark:hover:bg-[#13223C]'
      }`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      {label}
    </button>
  );
}
