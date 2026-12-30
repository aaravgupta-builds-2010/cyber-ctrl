import React from 'react';
import {
  Home,
  ShieldCheck,
  PhoneCall,
  Users,
  Grid,
  Globe,
  Accessibility,
  AlertOctagon,
  LogOut,
  UserCheck,
} from 'lucide-react';
import type { MainTab } from '../types/cyber';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../i18n';
import { BrandLogo } from './BrandLogo';

export const Navigation: React.FC = () => {
  const { activeTab, setActiveTab, setMoreSubView, settings, updateSettings, openPanic, profile } =
    useApp();
  const { user, signOut, signingOut } = useAuth();
  const { t } = useTranslation();

  const displayIdentity =
    profile?.fullName?.trim() ||
    (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
    user?.email ||
    '';

  const items: Array<{ id: MainTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t.nav.home, icon: <Home className="w-5 h-5" /> },
    { id: 'check', label: t.nav.check, icon: <ShieldCheck className="w-5 h-5" /> },
    { id: 'live-guard', label: t.nav.liveGuard, icon: <PhoneCall className="w-5 h-5" /> },
    { id: 'family', label: t.nav.family, icon: <Users className="w-5 h-5" /> },
    { id: 'more', label: t.nav.more, icon: <Grid className="w-5 h-5" /> },
  ];

  const handleNav = (id: MainTab) => {
    setActiveTab(id);
    if (id === 'more') setMoreSubView('menu');
  };

  return (
    <>
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 lg:left-0 border-r border-sky-400/20 bg-[#050b1a]/88 backdrop-blur-xl z-30 p-5 justify-between shadow-[8px_0_40px_-20px_rgba(2,6,23,0.9)]">
        <div>
          <div className="mb-7 pb-5 border-b border-sky-400/15">
            <BrandLogo />
            <p className="text-xs text-slate-400 mt-1.5 font-medium">{t.brand.creator}</p>
          </div>

          <nav aria-label="Main Navigation" className="space-y-1.5">
            {items.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`group relative w-full flex items-center gap-3 px-4 py-3 rounded-xl font-semibold text-left transition-all duration-150 ${
                    active
                      ? 'bg-gradient-to-r from-cyan-500/20 via-sky-500/15 to-blue-600/10 text-cyan-100 border border-cyan-400/45 shadow-[0_0_24px_-6px_rgba(34,211,238,0.28)]'
                      : 'text-slate-300 hover:text-white hover:bg-sky-950/45 border border-transparent hover:border-sky-400/20'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.9)]"
                    />
                  )}
                  <span className={active ? 'text-cyan-300' : 'text-slate-400 group-hover:text-sky-300'}>
                    {item.icon}
                  </span>
                  <span className="tracking-tight">{item.label}</span>
                  {item.id === 'live-guard' && (
                    <span className="ml-auto text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-200 border border-red-400/45">
                      {t.nav.callBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-3 pt-5 border-t border-sky-400/15">
          <button
            type="button"
            onClick={() => openPanic(false)}
            className="btn-panic w-full flex items-center justify-center gap-2.5 py-3.5 px-4 rounded-2xl font-black tracking-wide text-base"
          >
            <AlertOctagon className="w-6 h-6 shrink-0" />
            <span>{t.panic.buttonLabel}</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() =>
                updateSettings({
                  language: settings.language === 'en' ? 'hi' : 'en',
                  voiceLanguage: settings.language === 'en' ? 'hi-IN' : 'en-IN',
                })
              }
              className="btn-cyber btn-cyber-secondary flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-semibold"
            >
              <Globe className="w-4 h-4 text-cyan-300 shrink-0" />
              <span>{settings.language === 'en' ? 'हिंदी' : 'English'}</span>
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ seniorMode: !settings.seniorMode })}
              aria-pressed={settings.seniorMode}
              className={`btn-cyber flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-sm font-semibold ${
                settings.seniorMode
                  ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-100 shadow-[0_0_18px_-6px_rgba(34,211,238,0.45)]'
                  : 'btn-cyber-secondary'
              }`}
            >
              <Accessibility className="w-4 h-4 shrink-0 text-sky-300" />
              <span className="whitespace-nowrap">
                {settings.seniorMode ? t.common.seniorOnShort : t.common.seniorShort}
              </span>
            </button>
          </div>

          {user && (
            <div className="cyber-subpanel rounded-2xl p-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <UserCheck className="w-4 h-4 text-emerald-300 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">{displayIdentity}</p>
                  {user.email && displayIdentity !== user.email && (
                    <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void signOut()}
                title={t.common.logout}
                aria-label={t.common.logout}
                className="btn-cyber btn-cyber-secondary px-2.5 py-2 rounded-xl text-xs font-bold text-red-200 hover:border-red-400/60 flex items-center gap-1 shrink-0 min-h-[38px]!"
              >
                <LogOut className="w-3.5 h-3.5 text-red-300" />
                <span>{signingOut ? '...' : t.common.logout}</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile & Tablet Top Header */}
      <header className="lg:hidden sticky top-0 z-30 border-b border-sky-400/20 bg-[#050b1a]/88 backdrop-blur-xl px-4 py-3 flex items-center justify-between gap-2 shadow-[0_8px_24px_-12px_rgba(2,6,23,0.85)]">
        <BrandLogo compact />
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              updateSettings({
                language: settings.language === 'en' ? 'hi' : 'en',
                voiceLanguage: settings.language === 'en' ? 'hi-IN' : 'en-IN',
              })
            }
            className="btn-cyber btn-cyber-secondary px-3 py-2 rounded-xl text-sm font-bold text-cyan-200"
            aria-label="Toggle language"
          >
            {settings.language === 'en' ? 'हिंदी' : 'EN'}
          </button>
          <button
            type="button"
            onClick={() => updateSettings({ seniorMode: !settings.seniorMode })}
            aria-pressed={settings.seniorMode}
            className={`btn-cyber px-3 py-2 rounded-xl border text-sm font-bold flex items-center gap-1.5 ${
              settings.seniorMode
                ? 'bg-cyan-500/20 border-cyan-400/70 text-cyan-100'
                : 'btn-cyber-secondary'
            }`}
            aria-label={t.common.seniorMode}
          >
            <Accessibility className="w-4 h-4 text-sky-300" />
            <span className="hidden sm:inline">{t.common.seniorMode}</span>
          </button>
          {user && (
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void signOut()}
              aria-label={t.common.logout}
              title={t.common.logout}
              className="btn-cyber btn-cyber-secondary px-3 py-2 rounded-xl text-sm font-bold text-red-200 flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4 text-red-300" />
              <span className="hidden sm:inline">{t.common.logout}</span>
            </button>
          )}
        </div>
      </header>

      {/* Mobile & Tablet Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-sky-400/25 bg-[#050b1a]/92 backdrop-blur-xl px-1.5 py-1.5 grid grid-cols-5 gap-1 shadow-[0_-10px_30px_-12px_rgba(2,6,23,0.95)]"
      >
        {items.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-xs font-semibold transition-all duration-150 ${
                active
                  ? 'bg-gradient-to-b from-cyan-500/22 to-sky-500/12 text-cyan-100 border border-cyan-400/45 shadow-[0_0_16px_-6px_rgba(34,211,238,0.4)]'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <span className={active ? 'text-cyan-300' : ''}>{item.icon}</span>
              <span className="mt-1 truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
