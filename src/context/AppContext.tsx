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
  clearTransientUiStorage,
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

const NAV_STATE_SESSION_KEY = 'cyber_ctrl_nav_state';
const VALID_MAIN_TABS: readonly MainTab[] = ['home', 'check', 'live-guard', 'family', 'more'];
const VALID_CHECK_SUB_TABS: readonly CheckSubTab[] = ['message', 'screenshot-qr', 'link-upi'];
const VALID_MORE_SUB_VIEWS: readonly MoreSubView[] = [
  'menu',
  'drill',
  'complaint',
  'awareness',
  'privacy',
  'settings',
];

interface SavedSessionNavState {
  userId: string;
  activeTab: MainTab;
  checkSubTab: CheckSubTab;
  moreSubView: MoreSubView;
}

function parseHashNavState(): Partial<SavedSessionNavState> | null {
  try {
    const hash = window.location.hash;
    if (!hash.startsWith('#tab=')) return null;
    const params = new URLSearchParams(hash.slice(1));
    const tab = params.get('tab') as MainTab | null;
    const sub = params.get('sub') as CheckSubTab | null;
    const more = params.get('more') as MoreSubView | null;
    if (!tab || !VALID_MAIN_TABS.includes(tab)) return null;
    return {
      activeTab: tab,
      checkSubTab: sub && VALID_CHECK_SUB_TABS.includes(sub) ? sub : 'message',
      moreSubView: more && VALID_MORE_SUB_VIEWS.includes(more) ? more : 'menu',
    };
  } catch {
    return null;
  }
}

function loadSessionNavState(expectedUserId: string): SavedSessionNavState | null {
  const fromHash = parseHashNavState();
  for (const store of [window.sessionStorage, window.localStorage]) {
    try {
      const raw = store.getItem(NAV_STATE_SESSION_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<SavedSessionNavState>;
      if (parsed.userId !== expectedUserId) continue;
      if (
        !parsed.activeTab ||
        !VALID_MAIN_TABS.includes(parsed.activeTab) ||
        !parsed.checkSubTab ||
        !VALID_CHECK_SUB_TABS.includes(parsed.checkSubTab) ||
        !parsed.moreSubView ||
        !VALID_MORE_SUB_VIEWS.includes(parsed.moreSubView)
      ) {
        continue;
      }
      return {
        userId: expectedUserId,
        activeTab: fromHash?.activeTab ?? parsed.activeTab,
        checkSubTab: fromHash?.checkSubTab ?? parsed.checkSubTab,
        moreSubView: fromHash?.moreSubView ?? parsed.moreSubView,
      };
    } catch {
      // Ignore storage errors
    }
  }
  if (fromHash?.activeTab) {
    return {
      userId: expectedUserId,
      activeTab: fromHash.activeTab,
      checkSubTab: fromHash.checkSubTab ?? 'message',
      moreSubView: fromHash.moreSubView ?? 'menu',
    };
  }
  return null;
}

function saveSessionNavState(state: SavedSessionNavState): void {
  const serialized = JSON.stringify(state);
  try {
    window.sessionStorage.setItem(NAV_STATE_SESSION_KEY, serialized);
  } catch {
    // Ignore storage quota/private-mode errors
  }
  try {
    window.localStorage.setItem(NAV_STATE_SESSION_KEY, serialized);
  } catch {
    // Ignore storage quota/private-mode errors
  }
  try {
    const nextHash = `#tab=${state.activeTab}&sub=${state.checkSubTab}&more=${state.moreSubView}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  } catch {
    // Ignore history errors in restricted environments
  }
}

function clearSessionNavState(): void {
  clearTransientUiStorage();
  try {
    if (window.location.hash.startsWith('#tab=')) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    }
  } catch {
    // Ignore history errors
  }
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, loading: authLoading } = useAuth();

  const initialHashNav = parseHashNavState();
  const [activeTab, setActiveTabState] = useState<MainTab>(
    () => initialHashNav?.activeTab ?? 'home',
  );
  const [checkSubTab, setCheckSubTabState] = useState<CheckSubTab>(
    () => initialHashNav?.checkSubTab ?? 'message',
  );
  const [moreSubView, setMoreSubViewState] = useState<MoreSubView>(
    () => initialHashNav?.moreSubView ?? 'menu',
  );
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
  const settingsDirtyRef = useRef(false);
  const drillDirtyRef = useRef(false);
  const complaintDirtyRef = useRef(false);
  const statsDirtyRef = useRef(false);
  const userRef = useRef(user);
  const hydratedUserIdRef = useRef<string | null>(null);
  const navRef = useRef({ activeTab, checkSubTab, moreSubView });

  useEffect(() => {
    navRef.current = { activeTab, checkSubTab, moreSubView };
  }, [activeTab, checkSubTab, moreSubView]);

  const setActiveTab = useCallback((tab: MainTab) => {
    navRef.current = { ...navRef.current, activeTab: tab };
    setActiveTabState(tab);
    if (hydratedUserIdRef.current) {
      saveSessionNavState({
        userId: hydratedUserIdRef.current,
        ...navRef.current,
      });
    }
  }, []);

  const setCheckSubTab = useCallback((sub: CheckSubTab) => {
    navRef.current = { ...navRef.current, checkSubTab: sub };
    setCheckSubTabState(sub);
    if (hydratedUserIdRef.current) {
      saveSessionNavState({
        userId: hydratedUserIdRef.current,
        ...navRef.current,
      });
    }
  }, []);

  const setMoreSubView = useCallback((view: MoreSubView) => {
    navRef.current = { ...navRef.current, moreSubView: view };
    setMoreSubViewState(view);
    if (hydratedUserIdRef.current) {
      saveSessionNavState({
        userId: hydratedUserIdRef.current,
        ...navRef.current,
      });
    }
  }, []);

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

  // Hydrate or reset user-owned state only when auth finishes resolving and userId actually changes
  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    if (!userId) {
      if (hydratedUserIdRef.current !== null) {
        clearSessionNavState();
      }
      hydratedUserIdRef.current = null;
      settingsDirtyRef.current = false;
      drillDirtyRef.current = false;
      complaintDirtyRef.current = false;
      statsDirtyRef.current = false;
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
      navRef.current = { activeTab: 'home', checkSubTab: 'message', moreSubView: 'menu' };
      setActiveTabState('home');
      setCheckSubTabState('message');
      setMoreSubViewState('menu');
      return;
    }

    // Preserve active tab, open screens, and selected files on token refresh or tab refocus
    if (hydratedUserIdRef.current === userId) {
      return;
    }

    hydratedUserIdRef.current = userId;
    const restoredNav = loadSessionNavState(userId);
    if (restoredNav) {
      navRef.current = {
        activeTab: restoredNav.activeTab,
        checkSubTab: restoredNav.checkSubTab,
        moreSubView: restoredNav.moreSubView,
      };
      setActiveTabState(restoredNav.activeTab);
      setCheckSubTabState(restoredNav.checkSubTab);
      setMoreSubViewState(restoredNav.moreSubView);
      saveSessionNavState(restoredNav);
    } else {
      const defaultNav: SavedSessionNavState = {
        userId,
        activeTab: 'home',
        checkSubTab: 'message',
        moreSubView: 'menu',
      };
      navRef.current = { activeTab: 'home', checkSubTab: 'message', moreSubView: 'menu' };
      setActiveTabState('home');
      setCheckSubTabState('message');
      setMoreSubViewState('menu');
      saveSessionNavState(defaultNav);
    }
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
        if (!settingsDirtyRef.current) setSettings(loaded.settings);
        setContacts(loaded.contacts);
        setSafeWordState(loaded.safeWord);
        setSafeWordLocked(loaded.safeWordLocked);
        setLockedSafeWordQuestion(loaded.lockedSafeWordQuestion);
        setEncryptedSafeWordRow(loaded.encryptedSafeWordRow);
        if (!drillDirtyRef.current) setDrillProgress(loaded.drillProgress);
        if (!complaintDirtyRef.current) setComplaintDraft(loaded.complaintDraft);
        if (!statsDirtyRef.current) setStats(loaded.stats);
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
  }, [userId, authLoading]);

  const updateSettings = useCallback(
    (partial: Partial<AppSettings>) => {
      settingsDirtyRef.current = true;
      const next = { ...settingsRef.current, ...partial };
      settingsRef.current = next;
      setSettings(next);

      if (userId) {
        void saveCloudPreferences(userId, next).catch((err) => {
          console.error('Failed to sync preferences to Supabase:', err);
        });
      } else {
        saveSettings(next);
      }
    },
    [userId],
  );

  const addContact = useCallback(
    async (contact: Omit<TrustedContact, 'id'>) => {
      if (!userId) return;
      const created = await insertCloudContact(userId, contact);
      setContacts((prev) => [...prev, created]);
    },
    [userId],
  );

  const removeContact = useCallback(
    async (id: string) => {
      if (!userId) return;
      setContacts((prev) => prev.filter((c) => c.id !== id));
      try {
        await deleteCloudContact(userId, id);
      } catch (err) {
        console.error('Failed to delete contact in Supabase:', err);
      }
    },
    [userId],
  );

  const unlockSafeWord = useCallback(
    async (password: string): Promise<boolean> => {
      if (!userId || !encryptedSafeWordRow) return false;
      try {
        const decrypted = await unlockSafeWordWithPassword(
          userId,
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
    [userId, encryptedSafeWordRow],
  );

  const setSafeWordConfig = useCallback(
    async (cfg: SafeWordConfig | null, unlockPassword?: string): Promise<boolean> => {
      const currentUser = userRef.current;
      if (!userId || !currentUser) return false;
      if (!cfg) {
        setSafeWordState(null);
        setSafeWordLocked(false);
        setLockedSafeWordQuestion(null);
        setEncryptedSafeWordRow(null);
        await deleteCloudSafeWord(userId);
        return true;
      }

      let kek = await loadKekFromDevice(userId);
      let kdfSalt = profile?.kdfSalt ?? null;
      let kdfIterations = profile?.kdfIterations ?? 310_000;

      if ((!kek || !kdfSalt) && unlockPassword) {
        const fullName =
          typeof currentUser.user_metadata?.full_name === 'string'
            ? currentUser.user_metadata.full_name
            : profile?.fullName ?? '';
        const derived = await deriveAndCacheUserKek(
          userId,
          unlockPassword,
          currentUser.email ?? profile?.email ?? '',
          fullName,
        );
        kek = derived.kek;
        kdfSalt = derived.kdfSalt;
        kdfIterations = derived.kdfIterations;
        setProfile((prev) =>
          prev
            ? { ...prev, kdfSalt, kdfIterations }
            : {
                id: userId,
                fullName,
                email: currentUser.email ?? '',
                kdfSalt,
                kdfIterations,
              },
        );
      }

      if (!kek || !kdfSalt) {
        setSafeWordLocked(true);
        return false;
      }

      const savedRow = await saveCloudSafeWord(userId, cfg, kek, kdfSalt, kdfIterations);
      setEncryptedSafeWordRow(savedRow);
      setSafeWordState(cfg);
      setSafeWordLocked(false);
      setLockedSafeWordQuestion(null);
      return true;
    },
    [userId, profile],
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

      drillDirtyRef.current = true;
      drillRef.current = next;
      setDrillProgress(next);

      if (userId) {
        void saveCloudDrillProgress(userId, next).catch((err) => {
          console.error('Failed to sync drill progress to Supabase:', err);
        });
      }
    },
    [userId],
  );

  const updateComplaintDraft = useCallback(
    (partial: Partial<ComplaintDraft>) => {
      complaintDirtyRef.current = true;
      const next: ComplaintDraft = {
        ...complaintRef.current,
        ...partial,
        updatedAt: new Date().toISOString(),
      };
      complaintRef.current = next;
      setComplaintDraft(next);

      if (userId) {
        void saveCloudComplaintDraft(userId, next).catch((err) => {
          console.error('Failed to sync complaint draft to Supabase:', err);
        });
      }
    },
    [userId],
  );

  const appendCallTranscriptToComplaint = useCallback(
    (transcript: string) => {
      complaintDirtyRef.current = true;
      const prev = complaintRef.current;
      const notePrefix = prev.evidenceNotes ? `${prev.evidenceNotes}\n\n` : '';
      const next: ComplaintDraft = {
        ...prev,
        evidenceNotes: `${notePrefix}[Live Call Guard Transcript saved on ${new Date().toLocaleString()}]:\n${transcript}`,
        updatedAt: new Date().toISOString(),
      };
      complaintRef.current = next;
      setComplaintDraft(next);

      if (userId) {
        void saveCloudComplaintDraft(userId, next).catch((err) => {
          console.error('Failed to sync transcript to Complaint Kit in Supabase:', err);
        });
      }
    },
    [userId],
  );

  const recordRiskCheck = useCallback(
    (riskLevel: RiskLevel) => {
      statsDirtyRef.current = true;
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

      if (userId) {
        void saveCloudProtectionStats(userId, next).catch((err) => {
          console.error('Failed to sync protection stats to Supabase:', err);
        });
      }
    },
    [userId],
  );

  const openPanic = useCallback((paidMode = false) => {
    setPanicInitialPaidMode(paidMode);
    setPanicOpen(true);
  }, []);

  const wipeAllData = useCallback(async () => {
    if (userId) {
      await deleteAllCloudUserData(userId);
    }
    await deleteAllAppData();
    clearLocalUserDataKeys();
    clearSessionNavState();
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
  }, [userId]);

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
