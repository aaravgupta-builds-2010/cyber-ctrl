import { describe, it, expect } from 'vitest';
import {
  decryptSafeWord,
  deriveKekFromPassword,
  encryptSafeWord,
  generateSaltBase64,
} from '../src/utils/safeWordCrypto';

describe('Client-side Safe Word Encryption (Web Crypto AES-256-GCM + PBKDF2)', () => {
  it('encrypts and decrypts the Safe Word using a password-derived non-extractable KEK', async () => {
    const salt = generateSaltBase64(16);
    const kek = await deriveKekFromPassword('CorrectHorseBattery1!', salt, 100_000);
    expect(kek.extractable).toBe(false);

    const encrypted = await encryptSafeWord('BlueLotus42', kek, salt, 100_000);
    expect(encrypted.secret_word_ciphertext).not.toContain('BlueLotus42');
    expect(encrypted.wrapped_dek.length).toBeGreaterThan(0);
    expect(encrypted.encryption_iv.length).toBeGreaterThan(0);
    expect(encrypted.dek_wrap_iv.length).toBeGreaterThan(0);

    const decrypted = await decryptSafeWord(encrypted, kek);
    expect(decrypted).toBe('BlueLotus42');
  });

  it('produces unique IVs and ciphertexts on repeated encryptions of the same Safe Word', async () => {
    const salt = generateSaltBase64(16);
    const kek = await deriveKekFromPassword('MyStrongPassword!', salt, 100_000);

    const first = await encryptSafeWord('MangoTree', kek, salt, 100_000);
    const second = await encryptSafeWord('MangoTree', kek, salt, 100_000);

    expect(first.encryption_iv).not.toBe(second.encryption_iv);
    expect(first.dek_wrap_iv).not.toBe(second.dek_wrap_iv);
    expect(first.secret_word_ciphertext).not.toBe(second.secret_word_ciphertext);
  });

  it('rejects decryption with a wrong password KEK', async () => {
    const salt = generateSaltBase64(16);
    const rightKek = await deriveKekFromPassword('RightPassword123', salt, 100_000);
    const wrongKek = await deriveKekFromPassword('WrongPassword123', salt, 100_000);

    const encrypted = await encryptSafeWord('FamilySecret99', rightKek, salt, 100_000);
    await expect(decryptSafeWord(encrypted, wrongKek)).rejects.toThrow();
  });

  it('rejects tampered ciphertext via AES-GCM authentication tag', async () => {
    const salt = generateSaltBase64(16);
    const kek = await deriveKekFromPassword('TamperTestPass!', salt, 100_000);
    const encrypted = await encryptSafeWord('OriginalWord', kek, salt, 100_000);

    const tampered = {
      ...encrypted,
      secret_word_ciphertext:
        encrypted.secret_word_ciphertext.slice(0, -2) +
        (encrypted.secret_word_ciphertext.endsWith('AA') ? 'BB' : 'AA'),
    };
    await expect(decryptSafeWord(tampered, kek)).rejects.toThrow();
  });
});
