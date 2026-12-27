import React from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { AppProvider, useApp } from './context/AppContext';
import { LanguageProvider } from './i18n';
import { Navigation } from './components/Navigation';
import { PanicButton } from './components/PanicButton';
import { HomePage } from './pages/HomePage';
import { CheckPage } from './pages/CheckPage';
import { LiveGuardPage } from './pages/LiveGuardPage';
import { FamilyPage } from './pages/FamilyPage';
import { MorePage } from './pages/MorePage';

const CyberCtrlShell: React.FC = () => {
  const { activeTab, settings } = useApp();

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
    <LanguageProvider language={settings.language}>
      <MotionConfig reducedMotion={settings.effectsOff ? 'always' : 'user'}>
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
      </MotionConfig>
    </LanguageProvider>
  );
};

export function App() {
  return (
    <AppProvider>
      <CyberCtrlShell />
    </AppProvider>
  );
}

export default App;
