import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Building2,
  ChevronDown,
  Coins,
  Gift,
  LogOut,
  Menu,
  Moon,
  Newspaper,
  PenTool,
  Shield,
  Sun,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { getAccountRoleDisplay } from '../lib/walletEngine.ts';
import type { UserProfile, WalletSummary } from '../types/mms.ts';

export type ActiveView = 'publications' | 'wallet' | 'referrals' | 'creator' | 'admin';

interface TopBarProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  user: UserProfile | null;
  wallet: WalletSummary | null;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenBuyCredits: () => void;
  onOpenAuth: () => void;
  onOpenRegister: (role?: 'reader' | 'publisher' | 'creator') => void;
  onSignOut: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onNavigate,
  user,
  wallet,
  theme,
  onToggleTheme,
  onOpenBuyCredits,
  onOpenAuth,
  onOpenRegister,
  onSignOut,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const navItems: Array<{ id: ActiveView; label: string }> = [
    { id: 'publications', label: 'Publications' },
    { id: 'wallet', label: 'Reader Wallet' },
    { id: 'referrals', label: 'Refer & Earn' },
    { id: 'creator', label: 'Creator Studio' },
    { id: 'admin', label: 'Admin Console' },
  ];

  const roleInfo = user ? getAccountRoleDisplay(user.role) : null;

  const RoleIcon =
    user?.role === 'publisher'
      ? Building2
      : user?.role === 'creator'
      ? PenTool
      : user?.role === 'admin'
      ? Shield
      : BookOpen;

  const roleChipStyle =
    user?.role === 'reader'
      ? 'bg-[#0D9488]/20 border-[#2DD4BF]/45 text-[#99F6E4] hover:border-[#2DD4BF]'
      : user?.role === 'publisher'
      ? 'bg-[#2563EB]/25 border-[#60A5FA]/45 text-[#BFDBFE] hover:border-[#60A5FA]'
      : user?.role === 'creator'
      ? 'bg-[#D4AF37]/20 border-[#F5D061]/50 text-[#FDE68A] hover:border-[#F5D061]'
      : 'bg-white/10 border-white/25 text-[#E2E8F0] hover:border-white/50';

  const handleMenuNav = (view: ActiveView) => {
    setMenuOpen(false);
    onNavigate(view);
  };

  return (
    <header className="sticky top-0 z-30 bg-[#0B1933]/95 dark:bg-[#050B16]/95 backdrop-blur-sm border-b border-[#D4AF37]/50 shadow-xs transition-colors">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('publications')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus-visible:outline-none cursor-pointer"
        >
          <img
            src="/assets/aistudio/IMG-20260827-WA0018_50fdf8d8.jpg"
            alt="MMS PLUS emblem"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded object-cover border border-[#D4AF37]/60 bg-[#0B1933]"
          />
          <span className="font-serif text-lg sm:text-xl font-bold tracking-tight text-[#FAF8F3] whitespace-nowrap shrink-0">
            MMS <span className="text-[#F5D061]">PLUS</span>
          </span>
        </button>

        {/* Zone 2: Clean Typography Navigation Links (Desktop) */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-5">
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`text-sm font-medium transition-colors whitespace-nowrap shrink-0 pb-0.5 border-b-2 cursor-pointer ${
                  isActive
                    ? 'text-[#F5D061] border-[#D4AF37]'
                    : 'text-[#DCE4F0] border-transparent hover:text-white hover:border-[#D4AF37]/45'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Visible Account Role Chip + Menu Dropdown + Theme Toggle + Primary CTA */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {user && roleInfo && (
            <button
              type="button"
              data-testid="topbar-role-badge"
              onClick={() => onNavigate(user.role === 'reader' ? 'wallet' : user.role === 'admin' ? 'admin' : 'creator')}
              title={`${roleInfo.accountLabel} · ${roleInfo.tagline}`}
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${roleChipStyle}`}
            >
              <RoleIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{roleInfo.accountLabel}</span>
              {user.role === 'reader' && wallet && (
                <span className="font-mono text-[11px] opacity-90 tabular-nums">
                  · {wallet.totalCredits} cr
                </span>
              )}
            </button>
          )}

          {/* Menu Dropdown */}
          <div className="relative" ref={menuContainerRef}>
            <button
              type="button"
              data-testid="nav-menu-button"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Open navigation menu"
              onClick={() => setMenuOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                menuOpen
                  ? 'border-[#D4AF37] bg-white/15 text-[#F5D061]'
                  : 'border-white/20 bg-white/5 text-[#E2E8F0] hover:text-white hover:border-[#D4AF37]/50'
              }`}
            >
              <Menu className="w-4 h-4" />
              <span className="hidden xs:inline sm:inline">Menu</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="MMS PLUS workspace menu"
                data-testid="nav-menu-dropdown"
                className="fixed left-3 right-3 top-[60px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 max-h-[calc(100vh-76px)] overflow-y-auto rounded-xl bg-white dark:bg-[#0E192E] border border-[#D6CEBE] dark:border-[#1E2E4A] shadow-2xl z-50 text-[#111827] dark:text-[#F1F5F9]"
              >
                {/* Account Status Banner inside Dropdown */}
                <div className="px-4 py-3 bg-[#FAF8F3] dark:bg-[#091326] border-b border-[#E5E0D5] dark:border-[#1E2E4A]">
                  {user && roleInfo ? (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-[#2DD4BF]">
                          <RoleIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{roleInfo.accountLabel}</span>
                        </div>
                        <div className="text-sm font-semibold text-[#0B1933] dark:text-[#F8FAFC] truncate mt-0.5">
                          {user.name}
                        </div>
                      </div>
                      {wallet && (
                        <div className="text-right shrink-0">
                          <div className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">Wallet</div>
                          <div className="font-mono text-xs font-bold text-[#0B1933] dark:text-[#F5D061] tabular-nums">
                            {wallet.totalCredits} Credits
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-[#0B1933] dark:text-[#F8FAFC]">
                        Choose Your MMS PLUS Account
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onOpenRegister('reader');
                          }}
                          className="px-2 py-1.5 text-[11px] font-semibold rounded-md bg-[#F0FDFA] dark:bg-[#0D9488]/20 text-[#0F766E] dark:text-[#5EEAD4] border border-[#99F6E4] dark:border-[#14B8A6]/40 hover:border-[#0D9488] cursor-pointer text-center"
                        >
                          Reader
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onOpenRegister('publisher');
                          }}
                          className="px-2 py-1.5 text-[11px] font-semibold rounded-md bg-[#EFF6FF] dark:bg-[#2563EB]/20 text-[#1D4ED8] dark:text-[#93C5FD] border border-[#BFDBFE] dark:border-[#3B82F6]/40 hover:border-[#2563EB] cursor-pointer text-center"
                        >
                          Publisher
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            onOpenRegister('creator');
                          }}
                          className="px-2 py-1.5 text-[11px] font-semibold rounded-md bg-[#FEF9EC] dark:bg-[#D4AF37]/20 text-[#9A6B16] dark:text-[#F5D061] border border-[#F5D061]/60 dark:border-[#D4AF37]/40 hover:border-[#B8860B] cursor-pointer text-center"
                        >
                          Creator
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Primary Destinations */}
                <div className="p-2 space-y-0.5">
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#94A3B8]">
                    Workspaces
                  </div>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleMenuNav('publications')}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left text-xs font-medium transition-colors cursor-pointer ${
                      activeView === 'publications'
                        ? 'bg-[#FAF8F3] dark:bg-[#162744] text-[#0B1933] dark:text-[#F5D061]'
                        : 'hover:bg-[#FAF8F3] dark:hover:bg-[#13223C]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Newspaper className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                      <span>Publications Desk</span>
                    </span>
                    <span className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">Read</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleMenuNav('wallet')}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left text-xs font-medium transition-colors cursor-pointer ${
                      activeView === 'wallet'
                        ? 'bg-[#FAF8F3] dark:bg-[#162744] text-[#0B1933] dark:text-[#F5D061]'
                        : 'hover:bg-[#FAF8F3] dark:hover:bg-[#13223C]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Wallet className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF]" />
                      <span>Reader Account &amp; Wallet</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#0F766E] dark:text-[#2DD4BF]">
                      {wallet ? `${wallet.totalCredits} cr` : 'Credits'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleMenuNav('referrals')}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left text-xs font-medium transition-colors cursor-pointer ${
                      activeView === 'referrals'
                        ? 'bg-[#FAF8F3] dark:bg-[#162744] text-[#0B1933] dark:text-[#F5D061]'
                        : 'hover:bg-[#FAF8F3] dark:hover:bg-[#13223C]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Gift className="w-4 h-4 text-[#D97706] dark:text-[#FBBF24]" />
                      <span>Refer &amp; Earn</span>
                    </span>
                    <span className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">Bonus</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleMenuNav('creator')}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left text-xs font-medium transition-colors cursor-pointer ${
                      activeView === 'creator'
                        ? 'bg-[#FAF8F3] dark:bg-[#162744] text-[#0B1933] dark:text-[#F5D061]'
                        : 'hover:bg-[#FAF8F3] dark:hover:bg-[#13223C]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <PenTool className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                      <span>Publisher &amp; Creator Studio</span>
                    </span>
                    <span className="text-[10px] font-mono text-[#6B7280] dark:text-[#94A3B8]">80/20</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleMenuNav('admin')}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left text-xs font-medium transition-colors cursor-pointer ${
                      activeView === 'admin'
                        ? 'bg-[#FAF8F3] dark:bg-[#162744] text-[#0B1933] dark:text-[#F5D061]'
                        : 'hover:bg-[#FAF8F3] dark:hover:bg-[#13223C]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Shield className="w-4 h-4 text-[#9A6B16] dark:text-[#F5D061]" />
                      <span>Admin Console</span>
                    </span>
                    <span className="text-[10px] text-[#6B7280] dark:text-[#94A3B8]">Pricing</span>
                  </button>
                </div>

                {/* Account & Preferences */}
                <div className="p-2 border-t border-[#E5E0D5] dark:border-[#1E2E4A] space-y-0.5">
                  {user && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenBuyCredits();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-medium hover:bg-[#FAF8F3] dark:hover:bg-[#13223C] cursor-pointer"
                    >
                      <Coins className="w-4 h-4 text-[#D4AF37]" />
                      <span>Buy Reading Credits</span>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenAuth();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-medium hover:bg-[#FAF8F3] dark:hover:bg-[#13223C] cursor-pointer"
                  >
                    {user ? (
                      <Users className="w-4 h-4 text-[#4B5563] dark:text-[#94A3B8]" />
                    ) : (
                      <UserPlus className="w-4 h-4 text-[#0F766E] dark:text-[#2DD4BF]" />
                    )}
                    <span>{user ? 'Switch Account / Register' : 'Sign In / Create Account'}</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleTheme();
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-medium hover:bg-[#FAF8F3] dark:hover:bg-[#13223C] cursor-pointer"
                  >
                    {theme === 'dark' ? (
                      <Sun className="w-4 h-4 text-[#F5D061]" />
                    ) : (
                      <Moon className="w-4 h-4 text-[#0B1933]" />
                    )}
                    <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
                  </button>

                  {user && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onSignOut();
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-medium text-[#991B1B] dark:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#2C1015] cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            data-testid="theme-toggle"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="p-2 rounded-lg border border-white/15 bg-white/5 text-[#E2E8F0] hover:text-[#F5D061] hover:border-[#D4AF37]/50 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Single Primary CTA */}
          {user ? (
            <button
              type="button"
              onClick={onOpenBuyCredits}
              className="px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B1933] bg-[#D4AF37] hover:bg-[#E7C452] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Buy Credits
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#0B1933] bg-[#D4AF37] hover:bg-[#E7C452] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
