/**
 * Client-side zero-knowledge encryption for Family Safe Word using Web Crypto API.
 *
 * Hierarchy:
 * - KEK (Key Encryption Key): PBKDF2-SHA256 derived from user password + per-user random salt,
 *   stored as a non-extractable CryptoKey handle in IndexedDB so page reloads keep working
 *   without exposing raw key bytes in localStorage or JS memory dumps.
 * - DEK (Data Encryption Key): Fresh 256-bit AES-GCM key wrapped by the KEK via AES-GCM.
 */

export const DEFAULT_KDF_ITERATIONS = 310_000;
export const SAFE_WORD_ENCRYPTION_VERSION = 1;

const IDB_NAME = 'cyber_ctrl_keystore';
const IDB_STORE = 'kek_handles';
const IDB_VERSION = 1;

// In-memory fallback only if IndexedDB is unavailable in restricted browser contexts
const memoryKeyCache = new Map<string, CryptoKey>();

export interface EncryptedSafeWordPayload {
  secret_word_ciphertext: string;
  encryption_iv: string;
  wrapped_dek: string;
  dek_wrap_iv: string;
  kdf_salt: string;
  kdf_iterations: number;
  encryption_version: number;
}

function getCrypto(): Crypto {
  if (!globalThis.crypto || !globalThis.crypto.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }
  return globalThis.crypto;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    const copy = new Uint8Array(buf.byteLength);
    copy.set(buf);
    return copy;
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSaltBase64(byteLength = 16): string {
  const salt = new Uint8Array(byteLength);
  getCrypto().getRandomValues(salt);
  return bytesToBase64(salt);
}

/**
 * Derives a non-extractable AES-256-GCM Key Encryption Key (KEK) from the user's password.
 */
export async function deriveKekFromPassword(
  password: string,
  kdfSaltBase64: string,
  iterations = DEFAULT_KDF_ITERATIONS,
): Promise<CryptoKey> {
  const cryptoApi = getCrypto();
  const encoder = new TextEncoder();
  const saltBytes = base64ToBytes(kdfSaltBase64);

  const baseKey = await cryptoApi.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey'],
  );
}

/**
 * Encrypts a plaintext Safe Word with a fresh 256-bit DEK wrapped by the user's KEK.
 */
export async function encryptSafeWord(
  secretWord: string,
  kek: CryptoKey,
  kdfSalt: string,
  kdfIterations = DEFAULT_KDF_ITERATIONS,
): Promise<EncryptedSafeWordPayload> {
  const cryptoApi = getCrypto();
  const encoder = new TextEncoder();

  const dek = await cryptoApi.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt'],
  );

  const encryptionIv = new Uint8Array(12);
  cryptoApi.getRandomValues(encryptionIv);

  const ciphertextBuf = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv: encryptionIv },
    dek,
    encoder.encode(secretWord),
  );

  const dekWrapIv = new Uint8Array(12);
  cryptoApi.getRandomValues(dekWrapIv);

  const wrappedDekBuf = await cryptoApi.subtle.wrapKey('raw', dek, kek, {
    name: 'AES-GCM',
    iv: dekWrapIv,
  });

  return {
    secret_word_ciphertext: bytesToBase64(new Uint8Array(ciphertextBuf)),
    encryption_iv: bytesToBase64(encryptionIv),
    wrapped_dek: bytesToBase64(new Uint8Array(wrappedDekBuf)),
    dek_wrap_iv: bytesToBase64(dekWrapIv),
    kdf_salt: kdfSalt,
    kdf_iterations: kdfIterations,
    encryption_version: SAFE_WORD_ENCRYPTION_VERSION,
  };
}

/**
 * Unwraps the DEK with the user's KEK and decrypts the Safe Word ciphertext.
 * Throws if the KEK is incorrect or the ciphertext/auth tag was tampered with.
 */
export async function decryptSafeWord(
  payload: EncryptedSafeWordPayload,
  kek: CryptoKey,
): Promise<string> {
  const cryptoApi = getCrypto();

  const dek = await cryptoApi.subtle.unwrapKey(
    'raw',
    base64ToBytes(payload.wrapped_dek),
    kek,
    {
      name: 'AES-GCM',
      iv: base64ToBytes(payload.dek_wrap_iv),
    },
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );

  const plaintextBuf = await cryptoApi.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: base64ToBytes(payload.encryption_iv),
    },
    dek,
    base64ToBytes(payload.secret_word_ciphertext),
  );

  return new TextDecoder().decode(plaintextBuf);
}

function openKeystoreDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveKekToDevice(userId: string, kek: CryptoKey): Promise<void> {
  memoryKeyCache.set(userId, kek);
  const db = await openKeystoreDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(kek, userId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadKekFromDevice(userId: string): Promise<CryptoKey | null> {
  const cached = memoryKeyCache.get(userId);
  if (cached) return cached;

  const db = await openKeystoreDb();
  if (!db) return null;

  return new Promise<CryptoKey | null>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(userId);
      req.onsuccess = () => {
        const result = (req.result as CryptoKey | undefined) ?? null;
        if (result) memoryKeyCache.set(userId, result);
        db.close();
        resolve(result);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function clearKekFromDevice(userId: string): Promise<void> {
  memoryKeyCache.delete(userId);
  const db = await openKeystoreDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(userId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearAllKeksFromDevice(): Promise<void> {
  memoryKeyCache.clear();
  const db = await openKeystoreDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
