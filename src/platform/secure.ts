/**
 * Encryption layer for everything the app saves on the device.
 * Every value is stored as "enc1:" + AES-256-GCM ciphertext under one data key (DEK).
 * Where the DEK lives:
 *  - with a lock code: wrapped by a key derived from the code (PBKDF2, 600k rounds); unreadable without it.
 *  - without a code, installed/web app: in IndexedDB, apart from the data.
 *  - without a code, inside the Claude viewer (no lasting IndexedDB): beside the data in private storage.
 * Plain values written before this layer are read once and re-saved encrypted.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { decrypt, encrypt, fromB64, hasCrypto, randomKey, toB64 } from './crypto';
import { inArtifact } from './mirror';

const META = 'tachlit/_dek';
const PREFIX = 'enc1:';
type Meta = { mode: 'pin'; salt: string; wrapped: string } | { mode: 'raw'; key: string } | { mode: 'idb' };

let dek: string | null = null;
let on = false;
let unlockWait: { resolve: () => void; p: Promise<void> } | null = null;
const listeners = new Set<() => void>();
export type LockState = 'open' | 'locked';
let lock: LockState = 'open';
const setLock = (s: LockState) => { lock = s; listeners.forEach((f) => f()); };
export const lockState = () => lock;
export const onLockChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const encryptionOn = () => on;

// ---------- IndexedDB (raw DEK when there is no code) ----------
function idb<T>(fn: (s: IDBObjectStore) => IDBRequest<T> | void, mode: IDBTransactionMode = 'readonly'): Promise<T | undefined> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(undefined);
    const r = indexedDB.open('tachlit', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => resolve(undefined);
    r.onsuccess = () => {
      const tx = r.result.transaction('kv', mode);
      const q = fn(tx.objectStore('kv'));
      tx.oncomplete = () => { r.result.close(); resolve(q ? (q.result as T) : undefined); };
      tx.onerror = () => resolve(undefined);
    };
  });
}
const idbGet = () => idb<string>((s) => s.get('dek'));
const idbSet = (k: string | null) => idb((s) => { k ? s.put(k, 'dek') : s.delete('dek'); }, 'readwrite');

// ---------- code-derived wrapping ----------
async function codeKey(code: string, salt: string) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt), iterations: 600_000 }, base, 256);
  return toB64(new Uint8Array(bits));
}

const readMeta = (): Meta | null => { try { const m = localStorage.getItem(META); return m ? JSON.parse(m) : null; } catch { return null; } };
const writeMeta = (m: Meta) => localStorage.setItem(META, JSON.stringify(m));

/** Call once before the app starts (after the viewer restore). */
export async function initSecure() {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined' || !hasCrypto()) return;
  on = true;
  const m = readMeta();
  if (m?.mode === 'pin') { setLock('locked'); let resolve!: () => void; const p = new Promise<void>((r) => (resolve = r)); unlockWait = { resolve, p }; return; }
  if (m?.mode === 'raw') { dek = m.key; return; }
  if (m?.mode === 'idb') {
    dek = (await idbGet()) ?? null;
    if (dek) return;
    // Key lost (storage cleared): start a fresh key; unreadable old values are dropped on read.
  }
  dek = randomKey();
  await storeOpen(dek);
}
async function storeOpen(k: string) {
  if (inArtifact()) { writeMeta({ mode: 'raw', key: k }); return; }
  await idbSet(k);
  if ((await idbGet()) === k) writeMeta({ mode: 'idb' });
  else writeMeta({ mode: 'raw', key: k }); // no IndexedDB: still encrypted, key kept beside it
}

export const hasCode = () => readMeta()?.mode === 'pin';

export async function unlock(code: string): Promise<boolean> {
  const m = readMeta();
  if (m?.mode !== 'pin') return true;
  try {
    const k = await decrypt(await codeKey(code, m.salt), m.wrapped);
    dek = k; setLock('open'); unlockWait?.resolve(); unlockWait = null;
    return true;
  } catch { return false; }
}
export async function setCode(code: string) {
  if (!on || !dek) return;
  const salt = toB64(crypto.getRandomValues(new Uint8Array(16)));
  writeMeta({ mode: 'pin', salt, wrapped: await encrypt(await codeKey(code, salt), dek) });
  await idbSet(null);
}
export async function removeCode() {
  if (!on || !dek) return;
  await storeOpen(dek);
}
export function lockNow() {
  if (!hasCode()) return;
  location.reload();
}

const ready = () => (unlockWait ? unlockWait.p : Promise.resolve());

/** Drop-in for AsyncStorage's getItem/setItem/removeItem. */
export const SecureStorage = {
  async getItem(key: string): Promise<string | null> {
    const v = await AsyncStorage.getItem(key);
    if (!on || v == null) return v;
    await ready();
    if (!v.startsWith(PREFIX)) { if (dek) AsyncStorage.setItem(key, PREFIX + (await encrypt(dek, v))).catch(() => {}); return v; }
    try { return await decrypt(dek!, v.slice(PREFIX.length)); } catch { return null; }
  },
  async setItem(key: string, value: string): Promise<void> {
    if (!on) return AsyncStorage.setItem(key, value);
    await ready();
    return AsyncStorage.setItem(key, PREFIX + (await encrypt(dek!, value)));
  },
  removeItem: (key: string) => AsyncStorage.removeItem(key),
};
export default SecureStorage;
