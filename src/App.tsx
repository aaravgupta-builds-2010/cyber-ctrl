import React, { useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AppProvider, useApp } from './context/AppContext';
import { LanguageProvider, useTranslation } from './i18n';
import { BrandLogo } from './components/BrandLogo';
import { Navigation } from './components/Navigation';
import { PanicButton } from './components/PanicButton';
import { AuthPage } from './pages/AuthPage';
import { HomePage } from './pages/HomePage';
import { CheckPage } from './pages/CheckPage';
import { LiveGuardPage } from './pages/LiveGuardPage';
import { FamilyPage } from './pages/FamilyPage';
import { MorePage } from './pages/MorePage';

const CyberLoadingScreen: React.FC<{ label?: string }> = ({ label }) => {
  const { t } = useTranslation();
  return (
    <div className="relative min-h-screen cyber-grid-bg text-slate-100 flex items-center justify-center p-6">
      <div className="siren-backdrop" aria-hidden="true">
        <div className="siren-horizon-wash" />
        <div className="siren-lobe-red" />
        <div className="siren-lobe-blue" />
      </div>
      <div className="relative z-10 cyber-glass rounded-3xl p-8 max-w-sm w-full text-center space-y-5">
        <div className="flex justify-center">
          <BrandLogo />
        </div>
        <div className="flex items-center justify-center gap-3 text-cyan-200 text-sm font-semibold">
          <span className="w-4 h-4 rounded-full border-2 border-cyan-300 border-t-transparent animate-spin" />
          <span>{label ?? t.common.syncingCloud}</span>
        </div>
      </div>
    </div>
  );
};

const CyberCtrlShell: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const { activeTab, settings, cloudError } = useApp();
  const [showAuthSpinner, setShowAuthSpinner] = useState(false);

  useEffect(() => {
    if (!authLoading) {
      setShowAuthSpinner(false);
      return;
    }
    const timer = window.setTimeout(() => setShowAuthSpinner(true), 200);
    return () => window.clearTimeout(timer);
  }, [authLoading]);

  if (authLoading) {
    return showAuthSpinner ? (
      <CyberLoadingScreen />
    ) : (
      <div className="min-h-screen cyber-grid-bg" />
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const renderPage = () => {
    switch (activeTab) {
      case 'home':
        return <HomePage />;
      case 'check':
        return <CheckPage />;
      case 'live-guard':
        return <LiveGuardPage />;
      case 'family':
        return <FamilyPage />;
      case 'more':
        return <MorePage />;
    }
  };

  return (
    <div className="relative min-h-screen cyber-grid-bg text-slate-100 flex flex-col">
      {/* Subtle atmospheric red-and-blue police-siren reflections */}
      <div className="siren-backdrop" aria-hidden="true">
        <div className="siren-horizon-wash" />
        <div className="siren-lobe-red" />
        <div className="siren-lobe-blue" />
      </div>

      <Navigation />

      <main className="relative z-10 flex-1 lg:pl-72 pb-28 lg:pb-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {cloudError && (
            <div
              role="alert"
              className="mb-5 rounded-2xl bg-amber-950/60 border border-amber-400/50 p-4 text-sm text-amber-100 font-semibold"
            >
              {cloudError}
            </div>
          )}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={settings.effectsOff ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={settings.effectsOff ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              {renderPage()}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      <PanicButton />
    </div>
  );
};

const RootShellWithSettings: React.FC = () => {
  const { settings } = useApp();
  return (
    <LanguageProvider language={settings.language}>
      <MotionConfig reducedMotion={settings.effectsOff ? 'always' : 'user'}>
        <CyberCtrlShell />
      </MotionConfig>
    </LanguageProvider>
  );
};

export function App() {
  return (
    <AuthProvider>
      <AppProvider>
        <RootShellWithSettings />
      </AppProvider>
    </AuthProvider>
  );
}

export default App;
