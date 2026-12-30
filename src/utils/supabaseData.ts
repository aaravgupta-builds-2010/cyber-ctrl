import { getSupabaseClient } from '../lib/supabase';
import type {
  AppSettings,
  ComplaintDraft,
  DrillProgress,
  ProtectionStats,
  SafeWordConfig,
  TrustedContact,
  UserProfile,
} from '../types/cyber';
import {
  DEFAULT_COMPLAINT,
  DEFAULT_DRILL_PROGRESS,
  DEFAULT_SETTINGS,
  DEFAULT_STATS,
  STORAGE_KEYS,
  clearLocalUserDataKeys,
  loadComplaintDraft,
  loadContacts,
  loadDrillProgress,
  loadSafeWord,
  loadSettings,
  loadStats,
} from './storage';
import {
  DEFAULT_KDF_ITERATIONS,
  type EncryptedSafeWordPayload,
  decryptSafeWord,
  deriveKekFromPassword,
  encryptSafeWord,
  generateSaltBase64,
  loadKekFromDevice,
  saveKekToDevice,
} from './safeWordCrypto';

interface DbProfileRow {
  id: string;
  full_name: string;
  email: string | null;
  kdf_salt: string | null;
  kdf_iterations: number;
}

interface DbContactRow {
  id: string;
  user_id: string;
  name: string;
  relation: string;
  phone: string;
}

export interface DbSafeWordRow extends EncryptedSafeWordPayload {
  user_id: string;
  question: string;
  updated_at: string;
}

interface DbPreferencesRow {
  user_id: string;
  language: 'en' | 'hi';
  voice_language: 'en-IN' | 'hi-IN';
  senior_mode: boolean;
  effects_off: boolean;
}

interface DbDrillRow {
  user_id: string;
  completed_ids: string[];
  total_points: number;
  badges: string[];
  answers: Record<string, { selectedIndex: number; correct: boolean }>;
}

interface DbComplaintRow {
  user_id: string;
  incident_date_time: string;
  amount_involved: string;
  transaction_id: string;
  suspect_handle_or_phone: string;
  description: string;
  evidence_notes: string;
  timeline: ComplaintDraft['timeline'];
  updated_at: string;
}

interface DbStatsRow {
  user_id: string;
  total_checks: number;
  high_risk_count: number;
  be_careful_count: number;
  no_warning_signs_count: number;
  last_check_at: string | null;
}

export interface LoadedUserCloudData {
  profile: UserProfile;
  settings: AppSettings;
  contacts: TrustedContact[];
  safeWord: SafeWordConfig | null;
  safeWordLocked: boolean;
  lockedSafeWordQuestion: string | null;
  encryptedSafeWordRow: DbSafeWordRow | null;
  drillProgress: DrillProgress;
  complaintDraft: ComplaintDraft;
  stats: ProtectionStats;
}

function hasNonEmptyComplaint(draft: ComplaintDraft): boolean {
  return Boolean(
    draft.incidentDateTime.trim() ||
      draft.amountInvolved.trim() ||
      draft.transactionId.trim() ||
      draft.suspectHandleOrPhone.trim() ||
      draft.description.trim() ||
      draft.evidenceNotes.trim() ||
      draft.timeline.length > 0,
  );
}

function hasNonEmptyDrill(drill: DrillProgress): boolean {
  return drill.completedIds.length > 0 || drill.totalPoints > 0 || Object.keys(drill.answers).length > 0;
}

function hasNonEmptyStats(stats: ProtectionStats): boolean {
  return stats.totalChecks > 0;
}

function hasLocalStorageKey(key: string): boolean {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

export async function ensureUserProfile(
  userId: string,
  email: string,
  fullName = '',
): Promise<UserProfile> {
  const supabase = getSupabaseClient();
  const { data: existing, error: selectErr } = await supabase
    .from('profiles')
    .select('id, full_name, email, kdf_salt, kdf_iterations')
    .eq('id', userId)
    .maybeSingle<DbProfileRow>();

  if (selectErr) throw selectErr;

  if (existing) {
    if (!existing.kdf_salt) {
      const newSalt = generateSaltBase64(16);
      const { data: updated, error: updateErr } = await supabase
        .from('profiles')
        .update({
          kdf_salt: newSalt,
          kdf_iterations: existing.kdf_iterations || DEFAULT_KDF_ITERATIONS,
          email: existing.email || email,
          full_name: existing.full_name || fullName,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId)
        .select('id, full_name, email, kdf_salt, kdf_iterations')
        .single<DbProfileRow>();
      if (updateErr) throw updateErr;
      return {
        id: updated.id,
        fullName: updated.full_name,
        email: updated.email ?? email,
        kdfSalt: updated.kdf_salt,
        kdfIterations: updated.kdf_iterations,
      };
    }

    return {
      id: existing.id,
      fullName: existing.full_name,
      email: existing.email ?? email,
      kdfSalt: existing.kdf_salt,
      kdfIterations: existing.kdf_iterations,
    };
  }

  const newSalt = generateSaltBase64(16);
  const { data: inserted, error: insertErr } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        full_name: fullName,
        email,
        kdf_salt: newSalt,
        kdf_iterations: DEFAULT_KDF_ITERATIONS,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    )
    .select('id, full_name, email, kdf_salt, kdf_iterations')
    .single<DbProfileRow>();

  if (insertErr) throw insertErr;
  return {
    id: inserted.id,
    fullName: inserted.full_name,
    email: inserted.email ?? email,
    kdfSalt: inserted.kdf_salt,
    kdfIterations: inserted.kdf_iterations,
  };
}

/**
 * Derives and caches the user's non-extractable KEK in IndexedDB using their account password.
 * If an encrypted Safe Word already exists, prefers the salt stored alongside that ciphertext.
 */
export async function deriveAndCacheUserKek(
  userId: string,
  password: string,
  email: string,
  fullName = '',
): Promise<{ kek: CryptoKey; kdfSalt: string; kdfIterations: number }> {
  const supabase = getSupabaseClient();
  const profile = await ensureUserProfile(userId, email, fullName);

  const { data: existingSafeWord } = await supabase
    .from('user_safe_words')
    .select('kdf_salt, kdf_iterations')
    .eq('user_id', userId)
    .maybeSingle<{ kdf_salt: string; kdf_iterations: number }>();

  const kdfSalt = existingSafeWord?.kdf_salt || profile.kdfSalt || generateSaltBase64(16);
  const kdfIterations =
    existingSafeWord?.kdf_iterations || profile.kdfIterations || DEFAULT_KDF_ITERATIONS;

  if (profile.kdfSalt !== kdfSalt) {
    await supabase
      .from('profiles')
      .update({
        kdf_salt: kdfSalt,
        kdf_iterations: kdfIterations,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);
  }

  const kek = await deriveKekFromPassword(password, kdfSalt, kdfIterations);
  await saveKekToDevice(userId, kek);
  return { kek, kdfSalt, kdfIterations };
}

export async function unlockSafeWordWithPassword(
  userId: string,
  password: string,
  encryptedRow: DbSafeWordRow,
): Promise<SafeWordConfig> {
  const kek = await deriveKekFromPassword(
    password,
    encryptedRow.kdf_salt,
    encryptedRow.kdf_iterations,
  );
  const secretWord = await decryptSafeWord(encryptedRow, kek);
  await saveKekToDevice(userId, kek);
  return {
    question: encryptedRow.question,
    secretWord,
    updatedAt: encryptedRow.updated_at,
  };
}

export async function loadAllUserCloudData(
  userId: string,
  email: string,
  fullName = '',
): Promise<LoadedUserCloudData> {
  const supabase = getSupabaseClient();
  const profile = await ensureUserProfile(userId, email, fullName);

  const [
    contactsRes,
    safeWordRes,
    prefsRes,
    drillRes,
    complaintRes,
    statsRes,
  ] = await Promise.all([
    supabase
      .from('family_contacts')
      .select('id, user_id, name, relation, phone')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    supabase
      .from('user_safe_words')
      .select(
        'user_id, question, secret_word_ciphertext, encryption_iv, wrapped_dek, dek_wrap_iv, kdf_salt, kdf_iterations, encryption_version, updated_at',
      )
      .eq('user_id', userId)
      .maybeSingle<DbSafeWordRow>(),
    supabase
      .from('user_preferences')
      .select('user_id, language, voice_language, senior_mode, effects_off')
      .eq('user_id', userId)
      .maybeSingle<DbPreferencesRow>(),
    supabase
      .from('user_drill_progress')
      .select('user_id, completed_ids, total_points, badges, answers')
      .eq('user_id', userId)
      .maybeSingle<DbDrillRow>(),
    supabase
      .from('user_complaint_drafts')
      .select(
        'user_id, incident_date_time, amount_involved, transaction_id, suspect_handle_or_phone, description, evidence_notes, timeline, updated_at',
      )
      .eq('user_id', userId)
      .maybeSingle<DbComplaintRow>(),
    supabase
      .from('user_protection_stats')
      .select(
        'user_id, total_checks, high_risk_count, be_careful_count, no_warning_signs_count, last_check_at',
      )
      .eq('user_id', userId)
      .maybeSingle<DbStatsRow>(),
  ]);

  if (contactsRes.error) throw contactsRes.error;
  if (safeWordRes.error) throw safeWordRes.error;
  if (prefsRes.error) throw prefsRes.error;
  if (drillRes.error) throw drillRes.error;
  if (complaintRes.error) throw complaintRes.error;
  if (statsRes.error) throw statsRes.error;

  const deviceKek = await loadKekFromDevice(userId);

  // 1. Settings / Preferences (migrate local if cloud row doesn't exist yet)
  let settings: AppSettings;
  if (prefsRes.data) {
    settings = {
      language: prefsRes.data.language,
      voiceLanguage: prefsRes.data.voice_language,
      seniorMode: prefsRes.data.senior_mode,
      effectsOff: prefsRes.data.effects_off,
    };
  } else {
    const localSettings = hasLocalStorageKey(STORAGE_KEYS.SETTINGS)
      ? loadSettings()
      : DEFAULT_SETTINGS;
    settings = localSettings;
    await saveCloudPreferences(userId, settings);
  }

  // 2. Family Contacts (migrate local if cloud list is empty)
  let contacts: TrustedContact[] = ((contactsRes.data ?? []) as DbContactRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    relation: row.relation,
    phone: row.phone,
  }));
  if (contacts.length === 0) {
    const localContacts = loadContacts();
    if (localContacts.length > 0) {
      const inserted = await Promise.all(
        localContacts.map((c) =>
          insertCloudContact(userId, {
            name: c.name,
            relation: c.relation,
            phone: c.phone,
          }),
        ),
      );
      contacts = inserted;
    }
  }

  // 3. Family Safe Word (decrypt client-side; migrate local encrypted if cloud absent)
  let safeWord: SafeWordConfig | null = null;
  let safeWordLocked = false;
  let lockedSafeWordQuestion: string | null = null;
  let encryptedSafeWordRow: DbSafeWordRow | null = safeWordRes.data ?? null;

  if (encryptedSafeWordRow) {
    if (deviceKek) {
      try {
        const secretWord = await decryptSafeWord(encryptedSafeWordRow, deviceKek);
        safeWord = {
          question: encryptedSafeWordRow.question,
          secretWord,
          updatedAt: encryptedSafeWordRow.updated_at,
        };
      } catch {
        safeWordLocked = true;
        lockedSafeWordQuestion = encryptedSafeWordRow.question;
      }
    } else {
      safeWordLocked = true;
      lockedSafeWordQuestion = encryptedSafeWordRow.question;
    }
  } else {
    const localSafeWord = loadSafeWord();
    if (localSafeWord && localSafeWord.question.trim() && localSafeWord.secretWord.trim()) {
      if (deviceKek && profile.kdfSalt) {
        await saveCloudSafeWord(
          userId,
          localSafeWord,
          deviceKek,
          profile.kdfSalt,
          profile.kdfIterations,
        );
        safeWord = localSafeWord;
      }
    }
  }

  // 4. Scam Drill Progress
  let drillProgress: DrillProgress;
  if (drillRes.data) {
    drillProgress = {
      completedIds: drillRes.data.completed_ids ?? [],
      totalPoints: drillRes.data.total_points ?? 0,
      badges: drillRes.data.badges ?? [],
      answers: drillRes.data.answers ?? {},
    };
  } else {
    const localDrill = loadDrillProgress();
    drillProgress = hasNonEmptyDrill(localDrill) ? localDrill : DEFAULT_DRILL_PROGRESS;
    if (hasNonEmptyDrill(localDrill)) {
      await saveCloudDrillProgress(userId, drillProgress);
    }
  }

  // 5. Complaint Kit Draft
  let complaintDraft: ComplaintDraft;
  if (complaintRes.data) {
    complaintDraft = {
      incidentDateTime: complaintRes.data.incident_date_time,
      amountInvolved: complaintRes.data.amount_involved,
      transactionId: complaintRes.data.transaction_id,
      suspectHandleOrPhone: complaintRes.data.suspect_handle_or_phone,
      description: complaintRes.data.description,
      evidenceNotes: complaintRes.data.evidence_notes,
      timeline: Array.isArray(complaintRes.data.timeline) ? complaintRes.data.timeline : [],
      updatedAt: complaintRes.data.updated_at,
    };
  } else {
    const localComplaint = loadComplaintDraft();
    complaintDraft = hasNonEmptyComplaint(localComplaint) ? localComplaint : DEFAULT_COMPLAINT;
    if (hasNonEmptyComplaint(localComplaint)) {
      await saveCloudComplaintDraft(userId, complaintDraft);
    }
  }

  // 6. Protection Dashboard Stats
  let stats: ProtectionStats;
  if (statsRes.data) {
    stats = {
      totalChecks: statsRes.data.total_checks,
      highRiskCount: statsRes.data.high_risk_count,
      beCarefulCount: statsRes.data.be_careful_count,
      noWarningSignsCount: statsRes.data.no_warning_signs_count,
      lastCheckAt: statsRes.data.last_check_at,
    };
  } else {
    const localStats = loadStats();
    stats = hasNonEmptyStats(localStats) ? localStats : DEFAULT_STATS;
    if (hasNonEmptyStats(localStats)) {
      await saveCloudProtectionStats(userId, stats);
    }
  }

  // Clear localStorage user keys after syncing/migrating so another user on the same device
  // never inherits this user's local cache. (Keep Safe Word local key only if locked & un-migrated.)
  clearLocalUserDataKeys();

  return {
    profile,
    settings,
    contacts,
    safeWord,
    safeWordLocked,
    lockedSafeWordQuestion,
    encryptedSafeWordRow,
    drillProgress,
    complaintDraft,
    stats,
  };
}

export async function insertCloudContact(
  userId: string,
  contact: Omit<TrustedContact, 'id'>,
): Promise<TrustedContact> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('family_contacts')
    .insert({
      user_id: userId,
      name: contact.name,
      relation: contact.relation,
      phone: contact.phone,
    })
    .select('id, name, relation, phone')
    .single<{ id: string; name: string; relation: string; phone: string }>();

  if (error) throw error;
  return data;
}

export async function deleteCloudContact(userId: string, contactId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('family_contacts')
    .delete()
    .eq('id', contactId)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function saveCloudSafeWord(
  userId: string,
  config: SafeWordConfig,
  kek: CryptoKey,
  kdfSalt: string,
  kdfIterations = DEFAULT_KDF_ITERATIONS,
): Promise<DbSafeWordRow> {
  const supabase = getSupabaseClient();
  const encrypted = await encryptSafeWord(
    config.secretWord,
    kek,
    kdfSalt,
    kdfIterations,
  );
  const updatedAt = config.updatedAt || new Date().toISOString();

  const { data, error } = await supabase
    .from('user_safe_words')
    .upsert(
      {
        user_id: userId,
        question: config.question,
        ...encrypted,
        updated_at: updatedAt,
      },
      { onConflict: 'user_id' },
    )
    .select(
      'user_id, question, secret_word_ciphertext, encryption_iv, wrapped_dek, dek_wrap_iv, kdf_salt, kdf_iterations, encryption_version, updated_at',
    )
    .single<DbSafeWordRow>();

  if (error) throw error;
  return data;
}

export async function deleteCloudSafeWord(userId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('user_safe_words').delete().eq('user_id', userId);
  if (error) throw error;
}

export async function saveCloudPreferences(userId: string, settings: AppSettings): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('user_preferences').upsert(
    {
      user_id: userId,
      language: settings.language,
      voice_language: settings.voiceLanguage,
      senior_mode: settings.seniorMode,
      effects_off: settings.effectsOff,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) throw error;
}

export async function saveCloudDrillProgress(
  userId: string,
  progress: DrillProgress,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('user_drill_progress').upsert(
    {
      user_id: userId,
      completed_ids: progress.completedIds,
      total_points: progress.totalPoints,
      badges: progress.badges,
      answers: progress.answers,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) throw error;
}

export async function saveCloudComplaintDraft(
  userId: string,
  draft: ComplaintDraft,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('user_complaint_drafts').upsert(
    {
      user_id: userId,
      incident_date_time: draft.incidentDateTime,
      amount_involved: draft.amountInvolved,
      transaction_id: draft.transactionId,
      suspect_handle_or_phone: draft.suspectHandleOrPhone,
      description: draft.description,
      evidence_notes: draft.evidenceNotes,
      timeline: draft.timeline,
      updated_at: draft.updatedAt || new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) throw error;
}

export async function saveCloudProtectionStats(
  userId: string,
  stats: ProtectionStats,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('user_protection_stats').upsert(
    {
      user_id: userId,
      total_checks: stats.totalChecks,
      high_risk_count: stats.highRiskCount,
      be_careful_count: stats.beCarefulCount,
      no_warning_signs_count: stats.noWarningSignsCount,
      last_check_at: stats.lastCheckAt,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );
  if (error) throw error;
}

export async function deleteAllCloudUserData(userId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const results = await Promise.all([
    supabase.from('family_contacts').delete().eq('user_id', userId),
    supabase.from('user_safe_words').delete().eq('user_id', userId),
    supabase.from('user_preferences').delete().eq('user_id', userId),
    supabase.from('user_drill_progress').delete().eq('user_id', userId),
    supabase.from('user_complaint_drafts').delete().eq('user_id', userId),
    supabase.from('user_protection_stats').delete().eq('user_id', userId),
  ]);
  for (const res of results) {
    if (res.error) throw res.error;
  }
}
