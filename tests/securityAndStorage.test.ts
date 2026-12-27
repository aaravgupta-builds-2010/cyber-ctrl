import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildWhatsAppAlertUrl,
  validatePhoneWithCountryCode,
} from '../src/utils/whatsapp';
import {
  STORAGE_KEYS,
  deleteAllAppData,
  loadContacts,
  loadSafeWord,
  saveContacts,
  saveSafeWord,
} from '../src/utils/storage';
import { DRILL_SCENARIOS } from '../src/data/drillScenarios';
import { AWARENESS_CARDS } from '../src/data/awarenessCards';

// Minimal localStorage/sessionStorage polyfill for Node test environment
function installMockWebStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
    clear: () => store.clear(),
  };
  (globalThis as unknown as { window: Record<string, unknown> }).window = {
    localStorage: mockStorage,
    sessionStorage: { clear: () => {} },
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
});
