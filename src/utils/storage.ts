import type {
  AppSettings,
  ComplaintDraft,
  DrillProgress,
  ProtectionStats,
  RiskLevel,
  SafeWordConfig,
  TrustedContact,
} from '../types/cyber';

export const STORAGE_KEYS = {
  CONTACTS: 'cyber_ctrl_contacts',
  SAFE_WORD: 'cyber_ctrl_safeword',
  DRILL: 'cyber_ctrl_drill',
  COMPLAINT: 'cyber_ctrl_complaint',
  STATS: 'cyber_ctrl_stats',
  SETTINGS: 'cyber_ctrl_settings',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'en',
  voiceLanguage: 'en-IN',
  seniorMode: false,
  effectsOff: false,
};

export const DEFAULT_STATS: ProtectionStats = {
  totalChecks: 0,
  highRiskCount: 0,
  beCarefulCount: 0,
  noWarningSignsCount: 0,
  lastCheckAt: null,
};

export const DEFAULT_DRILL_PROGRESS: DrillProgress = {
  completedIds: [],
  totalPoints: 0,
  badges: [],
  answers: {},
};

export const DEFAULT_COMPLAINT: ComplaintDraft = {
  incidentDateTime: '',
  amountInvolved: '',
  transactionId: '',
  suspectHandleOrPhone: '',
  description: '',
  evidenceNotes: '',
  timeline: [],
  updatedAt: '',
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode failures gracefully
  }
}

export function loadContacts(): TrustedContact[] {
  return safeReadJson<TrustedContact[]>(STORAGE_KEYS.CONTACTS, []);
}

export function saveContacts(contacts: TrustedContact[]): void {
  safeWriteJson(STORAGE_KEYS.CONTACTS, contacts);
}

export function loadSafeWord(): SafeWordConfig | null {
  return safeReadJson<SafeWordConfig | null>(STORAGE_KEYS.SAFE_WORD, null);
}

export function saveSafeWord(config: SafeWordConfig | null): void {
  if (!config) {
    window.localStorage.removeItem(STORAGE_KEYS.SAFE_WORD);
    return;
  }
  safeWriteJson(STORAGE_KEYS.SAFE_WORD, config);
}

export function loadDrillProgress(): DrillProgress {
  return safeReadJson<DrillProgress>(STORAGE_KEYS.DRILL, DEFAULT_DRILL_PROGRESS);
}

export function saveDrillProgress(progress: DrillProgress): void {
  safeWriteJson(STORAGE_KEYS.DRILL, progress);
}

export function loadComplaintDraft(): ComplaintDraft {
  return safeReadJson<ComplaintDraft>(STORAGE_KEYS.COMPLAINT, DEFAULT_COMPLAINT);
}

export function saveComplaintDraft(draft: ComplaintDraft): void {
  safeWriteJson(STORAGE_KEYS.COMPLAINT, draft);
}

export function loadStats(): ProtectionStats {
  return safeReadJson<ProtectionStats>(STORAGE_KEYS.STATS, DEFAULT_STATS);
}

export function recordCheckInStats(riskLevel: RiskLevel): ProtectionStats {
  const current = loadStats();
  const next: ProtectionStats = {
    totalChecks: current.totalChecks + 1,
    highRiskCount: current.highRiskCount + (riskLevel === 'high_risk' ? 1 : 0),
    beCarefulCount: current.beCarefulCount + (riskLevel === 'be_careful' ? 1 : 0),
    noWarningSignsCount:
      current.noWarningSignsCount + (riskLevel === 'no_known_warning_signs' ? 1 : 0),
    lastCheckAt: new Date().toISOString(),
  };
  safeWriteJson(STORAGE_KEYS.STATS, next);
  return next;
}

export function loadSettings(): AppSettings {
  return safeReadJson<AppSettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
}

export function saveSettings(settings: AppSettings): void {
  safeWriteJson(STORAGE_KEYS.SETTINGS, settings);
}

/**
 * Returns true if any pre-cloud localStorage data exists for contacts, safe word,
 * drill progress, complaint draft, or stats.
 */
export function hasLegacyLocalUserData(): boolean {
  try {
    return Boolean(
      window.localStorage.getItem(STORAGE_KEYS.CONTACTS) ||
        window.localStorage.getItem(STORAGE_KEYS.SAFE_WORD) ||
        window.localStorage.getItem(STORAGE_KEYS.DRILL) ||
        window.localStorage.getItem(STORAGE_KEYS.COMPLAINT) ||
        window.localStorage.getItem(STORAGE_KEYS.STATS),
    );
  } catch {
    return false;
  }
}

/**
 * Removes Cyber CTRL user-data keys from localStorage without touching Supabase auth storage.
 */
export function clearLocalUserDataKeys(): void {
  try {
    for (const key of Object.values(STORAGE_KEYS)) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Best-effort cleanup
  }
}

const TRANSIENT_DRAFT_PREFIXES = [
  'cyber_ctrl_check_draft_',
  'cyber_ctrl_home_draft_',
  'cyber_ctrl_more_draft_',
] as const;

export function readTransientDraft<T>(key: string, fallback: T): T {
  for (const store of [window.sessionStorage, window.localStorage]) {
    try {
      const raw = store.getItem(key);
      if (!raw) continue;
      return JSON.parse(raw) as T;
    } catch {
      // Ignore storage errors
    }
  }
  return fallback;
}

export function writeTransientDraft<T extends object>(key: string, partial: Partial<T>): void {
  const current = readTransientDraft<Partial<T>>(key, {});
  const serialized = JSON.stringify({ ...current, ...partial });
  for (const store of [window.sessionStorage, window.localStorage]) {
    try {
      store.setItem(key, serialized);
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
}

export function clearTransientUiStorage(): void {
  try {
    window.localStorage.removeItem('cyber_ctrl_nav_state');
    window.sessionStorage.removeItem('cyber_ctrl_nav_state');
    for (const store of [window.localStorage, window.sessionStorage]) {
      if (!store || typeof store.key !== 'function') continue;
      for (let i = store.length - 1; i >= 0; i--) {
        const key = store.key(i);
        if (key && TRANSIENT_DRAFT_PREFIXES.some((prefix) => key.startsWith(prefix))) {
          store.removeItem(key);
        }
      }
    }
  } catch {
    // Best-effort cleanup
  }
}

/**
 * Deletes all Cyber CTRL persistent records from localStorage/sessionStorage.
 */
export async function deleteAllAppData(): Promise<void> {
  try {
    clearLocalUserDataKeys();
    clearTransientUiStorage();
    window.sessionStorage.clear();
    if ('caches' in window) {
      const cacheNames = await window.caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name.includes('cyber-ctrl'))
          .map((name) => window.caches.delete(name)),
      );
    }
  } catch {
    // Best-effort cleanup
  }
}
