/** AES-256-GCM helpers on WebCrypto. Ciphertext format: base64(iv[12] | ciphertext). */
const enc = new TextEncoder();
const dec = new TextDecoder();
export const hasCrypto = () => typeof crypto !== 'undefined' && !!crypto.subtle;

export const toB64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
export const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Key from the cloud password: never leaves the device; the server only ever sees ciphertext. */
export async function deriveKey(password: string, email: string): Promise<string> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(`tachlit:v1:${email.trim().toLowerCase()}`), iterations: 310_000 }, base, 256);
  return toB64(new Uint8Array(bits));
}
/** A new password (account or encryption) must be 10+ characters with letters and digits: it is also the backup's key. */
export function weakPassword(pw: string): string | undefined {
  if (pw.length < 10) return 'לפחות 10 תווים';
  if (!/[A-Za-z\u0590-\u05FF]/.test(pw) || !/\d/.test(pw)) return 'צריך אותיות וגם מספרים';
}
export const randomKey = () => toB64(crypto.getRandomValues(new Uint8Array(32)));

const imported = new Map<string, Promise<CryptoKey>>();
const keyOf = (raw: string) => {
  if (!imported.has(raw)) imported.set(raw, crypto.subtle.importKey('raw', fromB64(raw), 'AES-GCM', false, ['encrypt', 'decrypt']));
  return imported.get(raw)!;
};
export async function encrypt(raw: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(raw), enc.encode(text)));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return toB64(out);
}
export async function decrypt(raw: string, b64: string): Promise<string> {
  const all = fromB64(b64);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, await keyOf(raw), all.subarray(12));
  return dec.decode(pt);
}
