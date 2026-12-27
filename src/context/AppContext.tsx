import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  AppSettings,
  CheckSubTab,
  ComplaintDraft,
  DrillProgress,
  MainTab,
  MoreSubView,
  ProtectionStats,
  RiskLevel,
  SafeWordConfig,
  TrustedContact,
} from '../types/cyber';
import {
  DEFAULT_COMPLAINT,
  DEFAULT_DRILL_PROGRESS,
  DEFAULT_SETTINGS,
  DEFAULT_STATS,
  deleteAllAppData,
  loadComplaintDraft,
  loadContacts,
  loadDrillProgress,
  loadSafeWord,
  loadSettings,
  loadStats,
  recordCheckInStats,
  saveComplaintDraft,
  saveContacts,
  saveDrillProgress,
  saveSafeWord,
  saveSettings,
} from '../utils/storage';

interface AppContextValue {
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;
  checkSubTab: CheckSubTab;
  setCheckSubTab: (sub: CheckSubTab) => void;
  moreSubView: MoreSubView;
  setMoreSubView: (view: MoreSubView) => void;
  prefillCheckMessage: string;
  setPrefillCheckMessage: (msg: string) => void;
  panicOpen: boolean;
  setPanicOpen: (open: boolean) => void;
  panicInitialPaidMode: boolean;
  openPanic: (paidMode?: boolean) => void;
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;
  contacts: TrustedContact[];
  addContact: (contact: Omit<TrustedContact, 'id'>) => void;
  removeContact: (id: string) => void;
  safeWord: SafeWordConfig | null;
  setSafeWordConfig: (cfg: SafeWordConfig | null) => void;
  drillProgress: DrillProgress;
  recordDrillAnswer: (scenarioId: string, selectedIndex: number, isCorrect: boolean, points: number) => void;
  complaintDraft: ComplaintDraft;
  updateComplaintDraft: (partial: Partial<ComplaintDraft>) => void;
  appendCallTranscriptToComplaint: (transcript: string) => void;
  stats: ProtectionStats;
  recordRiskCheck: (riskLevel: RiskLevel) => void;
  wipeAllData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [checkSubTab, setCheckSubTab] = useState<CheckSubTab>('message');
  const [moreSubView, setMoreSubView] = useState<MoreSubView>('menu');
  const [prefillCheckMessage, setPrefillCheckMessage] = useState('');
  const [panicOpen, setPanicOpen] = useState(false);
  const [panicInitialPaidMode, setPanicInitialPaidMode] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [contacts, setContacts] = useState<TrustedContact[]>(() => loadContacts());
  const [safeWord, setSafeWordState] = useState<SafeWordConfig | null>(() => loadSafeWord());
  const [drillProgress, setDrillProgress] = useState<DrillProgress>(() => loadDrillProgress());
  const [complaintDraft, setComplaintDraft] = useState<ComplaintDraft>(() => loadComplaintDraft());
  const [stats, setStats] = useState<ProtectionStats>(() => loadStats());

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('senior-mode', settings.seniorMode);
    html.classList.toggle('effects-off', settings.effectsOff);
    html.lang = settings.language;
  }, [settings]);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      saveSettings(next);
      return next;
    });
  }, []);

  const addContact = useCallback((contact: Omit<TrustedContact, 'id'>) => {
    setContacts((prev) => {
      const next = [...prev, { ...contact, id: `ct_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }];
      saveContacts(next);
      return next;
    });
  }, []);

  const removeContact = useCallback((id: string) => {
    setContacts((prev) => {
      const next = prev.filter((c) => c.id !== id);
      saveContacts(next);
      return next;
    });
  }, []);

  const setSafeWordConfig = useCallback((cfg: SafeWordConfig | null) => {
    setSafeWordState(cfg);
    saveSafeWord(cfg);
  }, []);

  const recordDrillAnswer = useCallback(
    (scenarioId: string, selectedIndex: number, isCorrect: boolean, points: number) => {
      setDrillProgress((prev) => {
        const alreadyAnswered = Boolean(prev.answers[scenarioId]);
        const newCompleted = prev.completedIds.includes(scenarioId)
          ? prev.completedIds
          : [...prev.completedIds, scenarioId];

        const prevWasCorrect = prev.answers[scenarioId]?.correct ?? false;
        const earned = isCorrect && !prevWasCorrect ? points : 0;
        const totalPoints = prev.totalPoints + earned;

        const badges = new Set(prev.badges);
        if (newCompleted.length >= 1) badges.add('First Line of Defense');
        if (newCompleted.length >= 4) badges.add('Scam Spotter');
        if (newCompleted.length >= 8) badges.add('Family Cyber Guardian');
        if (totalPoints >= 100) badges.add('100-Point Shield');

        const next: DrillProgress = {
          completedIds: alreadyAnswered ? prev.completedIds : newCompleted,
          totalPoints,
          badges: Array.from(badges),
          answers: {
            ...prev.answers,
            [scenarioId]: { selectedIndex, correct: isCorrect || prevWasCorrect },
          },
        };
        saveDrillProgress(next);
        return next;
      });
    },
    [],
  );

  const updateComplaintDraft = useCallback((partial: Partial<ComplaintDraft>) => {
    setComplaintDraft((prev) => {
      const next = { ...prev, ...partial, updatedAt: new Date().toISOString() };
      saveComplaintDraft(next);
      return next;
    });
  }, []);

  const appendCallTranscriptToComplaint = useCallback((transcript: string) => {
    setComplaintDraft((prev) => {
      const notePrefix = prev.evidenceNotes ? `${prev.evidenceNotes}\n\n` : '';
      const next: ComplaintDraft = {
        ...prev,
        evidenceNotes: `${notePrefix}[Live Call Guard Transcript saved on ${new Date().toLocaleString()}]:\n${transcript}`,
        updatedAt: new Date().toISOString(),
      };
      saveComplaintDraft(next);
      return next;
    });
  }, []);

  const recordRiskCheck = useCallback((riskLevel: RiskLevel) => {
    const next = recordCheckInStats(riskLevel);
    setStats(next);
  }, []);

  const openPanic = useCallback((paidMode = false) => {
    setPanicInitialPaidMode(paidMode);
    setPanicOpen(true);
  }, []);

  const wipeAllData = useCallback(async () => {
    await deleteAllAppData();
    setContacts([]);
    setSafeWordState(null);
    setDrillProgress(DEFAULT_DRILL_PROGRESS);
    setComplaintDraft(DEFAULT_COMPLAINT);
    setStats(DEFAULT_STATS);
    setSettings(DEFAULT_SETTINGS);
    setPrefillCheckMessage('');
  }, []);

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        checkSubTab,
        setCheckSubTab,
        moreSubView,
        setMoreSubView,
        prefillCheckMessage,
        setPrefillCheckMessage,
        panicOpen,
        setPanicOpen,
        panicInitialPaidMode,
        openPanic,
        settings,
        updateSettings,
        contacts,
        addContact,
        removeContact,
        safeWord,
        setSafeWordConfig,
        drillProgress,
        recordDrillAnswer,
        complaintDraft,
        updateComplaintDraft,
        appendCallTranscriptToComplaint,
        stats,
        recordRiskCheck,
        wipeAllData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
