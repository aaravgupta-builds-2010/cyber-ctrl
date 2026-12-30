import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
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
  UserProfile,
} from '../types/cyber';
import {
  DEFAULT_COMPLAINT,
  DEFAULT_DRILL_PROGRESS,
  DEFAULT_SETTINGS,
  DEFAULT_STATS,
  clearLocalUserDataKeys,
  deleteAllAppData,
  loadSettings,
  saveSettings,
} from '../utils/storage';
import {
  type DbSafeWordRow,
  deleteAllCloudUserData,
  deleteCloudContact,
  deleteCloudSafeWord,
  deriveAndCacheUserKek,
  insertCloudContact,
  loadAllUserCloudData,
  saveCloudComplaintDraft,
  saveCloudDrillProgress,
  saveCloudPreferences,
  saveCloudProtectionStats,
  saveCloudSafeWord,
  unlockSafeWordWithPassword,
} from '../utils/supabaseData';
import { loadKekFromDevice } from '../utils/safeWordCrypto';
import { useAuth } from './AuthContext';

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
  cloudLoading: boolean;
  cloudError: string | null;
  profile: UserProfile | null;
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;
  contacts: TrustedContact[];
  addContact: (contact: Omit<TrustedContact, 'id'>) => Promise<void>;
  removeContact: (id: string) => Promise<void>;
  safeWord: SafeWordConfig | null;
  safeWordLocked: boolean;
  lockedSafeWordQuestion: string | null;
  unlockSafeWord: (password: string) => Promise<boolean>;
  setSafeWordConfig: (cfg: SafeWordConfig | null, unlockPassword?: string) => Promise<boolean>;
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
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [checkSubTab, setCheckSubTab] = useState<CheckSubTab>('message');
  const [moreSubView, setMoreSubView] = useState<MoreSubView>('menu');
  const [prefillCheckMessage, setPrefillCheckMessage] = useState('');
  const [panicOpen, setPanicOpen] = useState(false);
  const [panicInitialPaidMode, setPanicInitialPaidMode] = useState(false);

  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [safeWord, setSafeWordState] = useState<SafeWordConfig | null>(null);
  const [safeWordLocked, setSafeWordLocked] = useState(false);
  const [lockedSafeWordQuestion, setLockedSafeWordQuestion] = useState<string | null>(null);
  const [encryptedSafeWordRow, setEncryptedSafeWordRow] = useState<DbSafeWordRow | null>(null);
  const [drillProgress, setDrillProgress] = useState<DrillProgress>(DEFAULT_DRILL_PROGRESS);
  const [complaintDraft, setComplaintDraft] = useState<ComplaintDraft>(DEFAULT_COMPLAINT);
  const [stats, setStats] = useState<ProtectionStats>(DEFAULT_STATS);

  // Refs prevent StrictMode double-invocation from issuing duplicate cloud writes
  const settingsRef = useRef(settings);
  const drillRef = useRef(drillProgress);
  const complaintRef = useRef(complaintDraft);
  const statsRef = useRef(stats);
  const userRef = useRef(user);
  const hydratedUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    drillRef.current = drillProgress;
  }, [drillProgress]);
  useEffect(() => {
    complaintRef.current = complaintDraft;
  }, [complaintDraft]);
  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.toggle('senior-mode', settings.seniorMode);
    html.classList.toggle('effects-off', settings.effectsOff);
    html.lang = settings.language;
  }, [settings]);

  const userId = user?.id ?? null;

  // Hydrate or reset user-owned state only when the authenticated userId actually changes
  useEffect(() => {
    let cancelled = false;

    if (!userId) {
      hydratedUserIdRef.current = null;
      setCloudLoading(false);
      setCloudError(null);
      setProfile(null);
      setContacts([]);
      setSafeWordState(null);
      setSafeWordLocked(false);
      setLockedSafeWordQuestion(null);
      setEncryptedSafeWordRow(null);
      setDrillProgress(DEFAULT_DRILL_PROGRESS);
      setComplaintDraft(DEFAULT_COMPLAINT);
      setStats(DEFAULT_STATS);
      setPrefillCheckMessage('');
      setPanicOpen(false);
      setActiveTab('home');
      setMoreSubView('menu');
      return;
    }

    // Preserve active tab, open screens, and selected files on token refresh or tab refocus
    if (hydratedUserIdRef.current === userId) {
      return;
    }

    hydratedUserIdRef.current = userId;
    setActiveTab('home');
    setMoreSubView('menu');
    setCloudLoading(true);
    setCloudError(null);

    const currentUser = userRef.current;
    const fullName =
      typeof currentUser?.user_metadata?.full_name === 'string'
        ? currentUser.user_metadata.full_name
        : '';

    loadAllUserCloudData(userId, currentUser?.email ?? '', fullName)
      .then((loaded) => {
        if (cancelled) return;
        setProfile(loaded.profile);
        setSettings(loaded.settings);
        setContacts(loaded.contacts);
        setSafeWordState(loaded.safeWord);
        setSafeWordLocked(loaded.safeWordLocked);
        setLockedSafeWordQuestion(loaded.lockedSafeWordQuestion);
        setEncryptedSafeWordRow(loaded.encryptedSafeWordRow);
        setDrillProgress(loaded.drillProgress);
        setComplaintDraft(loaded.complaintDraft);
        setStats(loaded.stats);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : 'Failed to load account data from Supabase.';
        setCloudError(message);
      })
      .finally(() => {
        if (!cancelled) setCloudLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const updateSettings = useCallback(
    (partial: Partial<AppSettings>) => {
      const next = { ...settingsRef.current, ...partial };
      settingsRef.current = next;
      setSettings(next);

      if (user) {
        void saveCloudPreferences(user.id, next).catch((err) => {
          console.error('Failed to sync preferences to Supabase:', err);
        });
      } else {
        saveSettings(next);
      }
    },
    [user],
  );

  const addContact = useCallback(
    async (contact: Omit<TrustedContact, 'id'>) => {
      if (!user) return;
      const created = await insertCloudContact(user.id, contact);
      setContacts((prev) => [...prev, created]);
    },
    [user],
  );

  const removeContact = useCallback(
    async (id: string) => {
      if (!user) return;
      setContacts((prev) => prev.filter((c) => c.id !== id));
      try {
        await deleteCloudContact(user.id, id);
      } catch (err) {
        console.error('Failed to delete contact in Supabase:', err);
      }
    },
    [user],
  );

  const unlockSafeWord = useCallback(
    async (password: string): Promise<boolean> => {
      if (!user || !encryptedSafeWordRow) return false;
      try {
        const decrypted = await unlockSafeWordWithPassword(
          user.id,
          password,
          encryptedSafeWordRow,
        );
        setSafeWordState(decrypted);
        setSafeWordLocked(false);
        setLockedSafeWordQuestion(null);
        return true;
      } catch {
        return false;
      }
    },
    [user, encryptedSafeWordRow],
  );

  const setSafeWordConfig = useCallback(
    async (cfg: SafeWordConfig | null, unlockPassword?: string): Promise<boolean> => {
      if (!user) return false;
      if (!cfg) {
        setSafeWordState(null);
        setSafeWordLocked(false);
        setLockedSafeWordQuestion(null);
        setEncryptedSafeWordRow(null);
        await deleteCloudSafeWord(user.id);
        return true;
      }

      let kek = await loadKekFromDevice(user.id);
      let kdfSalt = profile?.kdfSalt ?? null;
      let kdfIterations = profile?.kdfIterations ?? 310_000;

      if ((!kek || !kdfSalt) && unlockPassword) {
        const fullName =
          typeof user.user_metadata?.full_name === 'string'
            ? user.user_metadata.full_name
            : profile?.fullName ?? '';
        const derived = await deriveAndCacheUserKek(
          user.id,
          unlockPassword,
          user.email ?? profile?.email ?? '',
          fullName,
        );
        kek = derived.kek;
        kdfSalt = derived.kdfSalt;
        kdfIterations = derived.kdfIterations;
        setProfile((prev) =>
          prev
            ? { ...prev, kdfSalt, kdfIterations }
            : {
                id: user.id,
                fullName,
                email: user.email ?? '',
                kdfSalt,
                kdfIterations,
              },
        );
      }

      if (!kek || !kdfSalt) {
        setSafeWordLocked(true);
        return false;
      }

      const savedRow = await saveCloudSafeWord(user.id, cfg, kek, kdfSalt, kdfIterations);
      setEncryptedSafeWordRow(savedRow);
      setSafeWordState(cfg);
      setSafeWordLocked(false);
      setLockedSafeWordQuestion(null);
      return true;
    },
    [user, profile],
  );

  const recordDrillAnswer = useCallback(
    (scenarioId: string, selectedIndex: number, isCorrect: boolean, points: number) => {
      const prev = drillRef.current;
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

      drillRef.current = next;
      setDrillProgress(next);

      if (user) {
        void saveCloudDrillProgress(user.id, next).catch((err) => {
          console.error('Failed to sync drill progress to Supabase:', err);
        });
      }
    },
    [user],
  );

  const updateComplaintDraft = useCallback(
    (partial: Partial<ComplaintDraft>) => {
      const next: ComplaintDraft = {
        ...complaintRef.current,
        ...partial,
        updatedAt: new Date().toISOString(),
      };
      complaintRef.current = next;
      setComplaintDraft(next);

      if (user) {
        void saveCloudComplaintDraft(user.id, next).catch((err) => {
          console.error('Failed to sync complaint draft to Supabase:', err);
        });
      }
    },
    [user],
  );

  const appendCallTranscriptToComplaint = useCallback(
    (transcript: string) => {
      const prev = complaintRef.current;
      const notePrefix = prev.evidenceNotes ? `${prev.evidenceNotes}\n\n` : '';
      const next: ComplaintDraft = {
        ...prev,
        evidenceNotes: `${notePrefix}[Live Call Guard Transcript saved on ${new Date().toLocaleString()}]:\n${transcript}`,
        updatedAt: new Date().toISOString(),
      };
      complaintRef.current = next;
      setComplaintDraft(next);

      if (user) {
        void saveCloudComplaintDraft(user.id, next).catch((err) => {
          console.error('Failed to sync transcript to Complaint Kit in Supabase:', err);
        });
      }
    },
    [user],
  );

  const recordRiskCheck = useCallback(
    (riskLevel: RiskLevel) => {
      const current = statsRef.current;
      const next: ProtectionStats = {
        totalChecks: current.totalChecks + 1,
        highRiskCount: current.highRiskCount + (riskLevel === 'high_risk' ? 1 : 0),
        beCarefulCount: current.beCarefulCount + (riskLevel === 'be_careful' ? 1 : 0),
        noWarningSignsCount:
          current.noWarningSignsCount + (riskLevel === 'no_known_warning_signs' ? 1 : 0),
        lastCheckAt: new Date().toISOString(),
      };
      statsRef.current = next;
      setStats(next);

      if (user) {
        void saveCloudProtectionStats(user.id, next).catch((err) => {
          console.error('Failed to sync protection stats to Supabase:', err);
        });
      }
    },
    [user],
  );

  const openPanic = useCallback((paidMode = false) => {
    setPanicInitialPaidMode(paidMode);
    setPanicOpen(true);
  }, []);

  const wipeAllData = useCallback(async () => {
    if (user) {
      await deleteAllCloudUserData(user.id);
    }
    await deleteAllAppData();
    clearLocalUserDataKeys();
    setContacts([]);
    setSafeWordState(null);
    setSafeWordLocked(false);
    setLockedSafeWordQuestion(null);
    setEncryptedSafeWordRow(null);
    drillRef.current = DEFAULT_DRILL_PROGRESS;
    complaintRef.current = DEFAULT_COMPLAINT;
    statsRef.current = DEFAULT_STATS;
    settingsRef.current = DEFAULT_SETTINGS;
    setDrillProgress(DEFAULT_DRILL_PROGRESS);
    setComplaintDraft(DEFAULT_COMPLAINT);
    setStats(DEFAULT_STATS);
    setSettings(DEFAULT_SETTINGS);
    setPrefillCheckMessage('');
  }, [user]);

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
        cloudLoading,
        cloudError,
        profile,
        settings,
        updateSettings,
        contacts,
        addContact,
        removeContact,
        safeWord,
        safeWordLocked,
        lockedSafeWordQuestion,
        unlockSafeWord,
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
