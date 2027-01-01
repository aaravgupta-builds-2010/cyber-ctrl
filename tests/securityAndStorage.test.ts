import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildWhatsAppAlertUrl,
  validatePhoneWithCountryCode,
} from '../src/utils/whatsapp';
import {
  STORAGE_KEYS,
  clearTransientUiStorage,
  deleteAllAppData,
  loadContacts,
  loadSafeWord,
  readTransientDraft,
  saveContacts,
  saveSafeWord,
  writeTransientDraft,
} from '../src/utils/storage';
import { DRILL_SCENARIOS } from '../src/data/drillScenarios';
import { AWARENESS_CARDS } from '../src/data/awarenessCards';

function createMockStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
}

// Minimal localStorage/sessionStorage polyfill for Node test environment
function installMockWebStorage() {
  (globalThis as unknown as { window: Record<string, unknown> }).window = {
    localStorage: createMockStorage(),
    sessionStorage: createMockStorage(),
  };
}

describe('Family Contacts, Safe Word Isolation, Drills, and Delete My Data', () => {
  beforeEach(() => {
    installMockWebStorage();
  });

  it('validates international country-code phone numbers', () => {
    expect(validatePhoneWithCountryCode('9876543210').valid).toBe(false);
    expect(validatePhoneWithCountryCode('+91 98765-43210').valid).toBe(true);
    expect(validatePhoneWithCountryCode('+91 98765-43210').normalized).toBe('+919876543210');
  });

  it('builds wa.me links with masked sensitive data and redacted safe word', () => {
    const url = buildWhatsAppAlertUrl(
      '+919876543210',
      'Caller asked OTP 123456 and mentioned MySecretWord',
      'en',
      ['MySecretWord'],
    );
    expect(url.startsWith('https://wa.me/919876543210?text=')).toBe(true);
    const decoded = decodeURIComponent(url.split('?text=')[1]);
    expect(decoded).not.toContain('123456');
    expect(decoded).not.toContain('MySecretWord');
  });

  it('Delete My Data removes all Cyber CTRL localStorage keys', async () => {
    saveContacts([{ id: '1', name: 'Mom', relation: 'Mother', phone: '+919876543210' }]);
    saveSafeWord({ question: 'First pet?', secretWord: 'Tommy', updatedAt: 'now' });
    expect(loadContacts().length).toBe(1);
    expect(loadSafeWord()?.secretWord).toBe('Tommy');

    await deleteAllAppData();
    expect(loadContacts().length).toBe(0);
    expect(loadSafeWord()).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEYS.CONTACTS)).toBeNull();
  });

  it('includes all 8 Scam Drill scenarios and offline Awareness Cards', () => {
    expect(DRILL_SCENARIOS.length).toBe(8);
    expect(AWARENESS_CARDS.length).toBeGreaterThanOrEqual(5);
  });

  it('clearTransientUiStorage removes route state and all transient drafts from both localStorage and sessionStorage', () => {
    window.localStorage.setItem('cyber_ctrl_nav_state', '{"activeTab":"check"}');
    window.sessionStorage.setItem('cyber_ctrl_nav_state', '{"activeTab":"check"}');
    writeTransientDraft('cyber_ctrl_check_draft_user1', { messageText: 'test', linkInput: 'upi://pay' });
    writeTransientDraft('cyber_ctrl_home_draft_user1', { showPasteFallback: true, fallbackText: 'hello' });
    writeTransientDraft('cyber_ctrl_more_draft_user1', { selectedScenarioIdx: 3 });
    window.localStorage.setItem('cyber_ctrl_supabase_auth', '{"keep":true}');

    expect(
      readTransientDraft<{ messageText?: string; linkInput?: string }>('cyber_ctrl_check_draft_user1', {}),
    ).toEqual({ messageText: 'test', linkInput: 'upi://pay' });

    clearTransientUiStorage();

    expect(window.localStorage.getItem('cyber_ctrl_nav_state')).toBeNull();
    expect(window.sessionStorage.getItem('cyber_ctrl_nav_state')).toBeNull();
    expect(window.localStorage.getItem('cyber_ctrl_check_draft_user1')).toBeNull();
    expect(window.sessionStorage.getItem('cyber_ctrl_check_draft_user1')).toBeNull();
    expect(window.localStorage.getItem('cyber_ctrl_home_draft_user1')).toBeNull();
    expect(window.sessionStorage.getItem('cyber_ctrl_home_draft_user1')).toBeNull();
    expect(window.localStorage.getItem('cyber_ctrl_more_draft_user1')).toBeNull();
    expect(window.sessionStorage.getItem('cyber_ctrl_more_draft_user1')).toBeNull();
    expect(window.localStorage.getItem('cyber_ctrl_supabase_auth')).toBe('{"keep":true}');
  });
});
