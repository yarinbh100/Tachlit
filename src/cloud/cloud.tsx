import AsyncStorage from '../platform/secure';
import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useMoney } from '../money/store';
import { useStore } from '../store/store';
import type { State } from '../store/types';
import { decrypt, deriveKey, encrypt, hasCrypto, weakPassword } from '../platform/crypto';

const CFG = 'tachlit/cloud/config';
const META = 'tachlit/cloud/meta';
/** End-to-end key, derived from the password on this device. The server stores only ciphertext. */
const EK = 'tachlit/cloud/ek';

type Config = { url: string; anonKey: string };
/** Tachlit's own Supabase project. The publishable key is safe in the app: RLS guards every row. */
const DEFAULT_CONFIG: Config = {
  url: 'https://ysdnfthbmqysppusvxhi.supabase.co',
  anonKey: 'sb_publishable_0Gp2mhU54RYtv43VXKZ4kw_m8LMbVaM',
};
type Meta = { syncedAt?: string; dirty?: boolean };
export type SyncStatus = 'off' | 'signed-out' | 'syncing' | 'synced' | 'error';

type Ctx = {
  config?: Config;
  setConfig: (c?: Config) => Promise<void>;
  session: Session | null;
  status: SyncStatus;
  error?: string;
  lastSync?: string;
  signIn: (email: string, password: string) => Promise<string | undefined>;
  signUp: (email: string, password: string) => Promise<string | undefined>;
  signOut: () => Promise<void>;
  /** Sends a password reset link to the email. */
  resetPassword: (email: string) => Promise<string | undefined>;
  /** True once the saved session (or its absence) is known. */
  authReady: boolean;
  /** Google sign-in is switched on in the Supabase project (read from its public auth settings). */
  googleEnabled: boolean;
  signInWithGoogle: () => Promise<string | undefined>;
  /** Signed in with Google (or another provider): there is no password, so the data key comes from a separate encryption password. */
  oauth: boolean;
  /** Whether a backup row already exists (to tell "choose" from "enter" an encryption password). */
  hasBackup?: boolean;
  setPassphrase: (passphrase: string) => Promise<string | undefined>;
  syncNow: () => Promise<void>;
  /** True when signed in but this device has no encryption key yet (asks for the password once). */
  needsKey: boolean;
  unlock: (password: string) => Promise<string | undefined>;
  ai: <T = any>(action: string, input: unknown, categories?: string[]) => Promise<T>;
};

const CloudCtx = createContext<Ctx | null>(null);

/** Private notes stay on this device: strip them before upload, put local ones back after download. */
function stripPrivate(s: State): State {
  return { ...s, people: s.people.map(({ notes, ...p }) => p) };
}
function keepPrivate(remote: State, local: State): State {
  const notes = new Map(local.people.map((p) => [p.id, p.notes]));
  return { ...remote, people: remote.people.map((p) => ({ ...p, notes: notes.get(p.id) })) };
}

export function CloudProvider({ children }: { children: React.ReactNode }) {
  const { state, dispatch, ready } = useStore();
  const { m, md } = useMoney();
  const [config, setCfg] = useState<Config>();
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<SyncStatus>('off');
  const [error, setError] = useState<string>();
  const [lastSync, setLastSync] = useState<string>();
  const client = useRef<SupabaseClient | null>(null);
  const ek = useRef<string | null>(null);
  const [hasKey, setHasKey] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [hasBackup, setHasBackup] = useState<boolean>();
  useEffect(() => { AsyncStorage.getItem(EK).then((k) => { ek.current = k; setHasKey(!!k); }); }, []);
  const saveKey = async (password: string, email: string) => {
    if (!hasCrypto()) return;
    const k = await deriveKey(password, email);
    ek.current = k; setHasKey(true);
    await AsyncStorage.setItem(EK, k);
  };
  const seal = async (v: unknown) => ({ enc: 1, d: await encrypt(ek.current!, JSON.stringify(v)) });
  const open = async (v: any) => (v?.enc ? JSON.parse(await decrypt(ek.current!, v.d)) : v);
  const meta = useRef<Meta>({});
  const applyingRemote = useRef(false);
  const latest = useRef({ state, m });
  latest.current = { state, m };

  const saveMeta = (patch: Meta) => {
    meta.current = { ...meta.current, ...patch };
    AsyncStorage.setItem(META, JSON.stringify(meta.current)).catch(() => {});
  };

  // load saved config + meta
  useEffect(() => {
    Promise.all([AsyncStorage.getItem(CFG), AsyncStorage.getItem(META)]).then(([c, mt]) => {
      if (mt) meta.current = JSON.parse(mt);
      setLastSync(meta.current.syncedAt);
      setCfg(c ? JSON.parse(c) : DEFAULT_CONFIG);
    });
  }, []);

  // (re)create the client when config changes
  useEffect(() => {
    if (!config) { client.current = null; setSession(null); setStatus('off'); return; }
    const web = Platform.OS === 'web' && typeof window !== 'undefined';
    const c = createClient(config.url, config.anonKey, { auth: { storage: AsyncStorage as any, persistSession: true, autoRefreshToken: true, detectSessionInUrl: web, flowType: 'pkce' } });
    fetch(`${config.url}/auth/v1/settings`, { headers: { apikey: config.anonKey } })
      .then((r) => r.json()).then((j) => setGoogleEnabled(!!j?.external?.google)).catch(() => setGoogleEnabled(false));
    client.current = c;
    c.auth.getSession().then(({ data }) => {
      setSession(data.session); setStatus(data.session ? 'synced' : 'signed-out'); setAuthReady(true);
      if (web && /[?&]code=/.test(window.location.search)) window.history.replaceState(null, '', window.location.pathname);
    }).catch(() => setAuthReady(true));
    const { data: sub } = c.auth.onAuthStateChange((_e, s) => { setSession(s); setStatus(s ? 'synced' : 'signed-out'); });
    return () => sub.subscription.unsubscribe();
  }, [config]);

  const pullRef = useRef<() => Promise<void>>(async () => {});
  const push = useCallback(async (initial = false) => {
    const c = client.current;
    const uid = session?.user.id;
    if (!c || !uid || !ek.current) return;
    // A device that never synced (new install, cleared storage) must read the backup first,
    // or its empty state would overwrite everything saved in the cloud.
    if (!initial && !meta.current.syncedAt) return pullRef.current();
    setStatus('syncing');
    const { data, error: e } = await c.from('user_state')
      .upsert({ user_id: uid, app: await seal(stripPrivate(latest.current.state)), money: await seal(latest.current.m), updated_at: new Date().toISOString() })
      .select('updated_at').single();
    if (e) { setStatus('error'); setError(e.message); return; }
    saveMeta({ syncedAt: data.updated_at, dirty: false });
    setLastSync(data.updated_at);
    setError(undefined);
    setStatus('synced');
  }, [session]);

  const pull = useCallback(async () => {
    const c = client.current;
    const uid = session?.user.id;
    if (!c || !uid || !ek.current) return;
    setStatus('syncing');
    const { data: row, error: e } = await c.from('user_state').select('app, money, updated_at').eq('user_id', uid).maybeSingle();
    if (e) { setStatus('error'); setError(e.message); return; }
    if (!row) return push(true); // first device: upload
    let data: { app: any; money: any; updated_at: string };
    try { data = { ...row, app: await open(row.app), money: await open(row.money) }; }
    catch {
      setStatus('error');
      if (session?.user.app_metadata?.provider && session.user.app_metadata.provider !== 'email') {
        // wrong encryption password: forget the key so the person is asked again
        ek.current = null; setHasKey(false); await AsyncStorage.removeItem(EK);
        setError('סיסמת ההצפנה לא פותחת את הגיבוי. נסה שוב');
      } else setError('הסיסמה לא פותחת את ההצפנה. התנתק והתחבר מחדש עם הסיסמה הנכונה');
      return;
    }
    // A backup saved before end-to-end encryption is still readable on the server: re-upload it sealed.
    const legacy = !row.app?.enc || !row.money?.enc;
    if (legacy) setTimeout(() => { push(); }, 1500);
    // First sync on this device: the backup always wins over whatever the new install holds.
    const firstSync = !meta.current.syncedAt;
    const remoteNewer = firstSync || data.updated_at > meta.current.syncedAt!;
    if (remoteNewer && (firstSync || !meta.current.dirty) && data.app?.version) {
      applyingRemote.current = true;
      dispatch({ type: 'load', state: keepPrivate(data.app as State, latest.current.state) });
      if (data.money?.version) md({ type: 'load', s: data.money });
      saveMeta({ syncedAt: data.updated_at, dirty: false });
      setLastSync(data.updated_at);
      setStatus('synced');
      setTimeout(() => { applyingRemote.current = false; }, 0);
    } else if (meta.current.dirty && !firstSync) {
      // both changed: this device wins (last write wins), simple and predictable for one user
      await push();
    } else setStatus('synced');
  }, [session, push]);
  pullRef.current = pull;

  // signed in but no key yet: does a backup exist? (choose vs. enter the encryption password)
  useEffect(() => {
    const c = client.current;
    if (!c || !session || hasKey) return;
    c.from('user_state').select('user_id').eq('user_id', session.user.id).maybeSingle()
      .then(({ data }) => setHasBackup(!!data), () => setHasBackup(undefined));
  }, [session, hasKey]);

  // pull on sign-in and every 2 minutes
  useEffect(() => {
    if (!session || !ready || !hasKey) return;
    pull();
    const t = setInterval(() => { if (!meta.current.dirty) pull(); }, 120_000);
    return () => clearInterval(t);
  }, [session, ready, hasKey]);

  // mark dirty + debounced push on any local change
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (applyingRemote.current) return;
    saveMeta({ dirty: true });
    if (!session) return;
    const t = setTimeout(() => { push(); }, 3000);
    return () => clearTimeout(t);
  }, [state, m]);

  const value = useMemo<Ctx>(() => ({
    config,
    setConfig: async (c) => {
      if (c) await AsyncStorage.setItem(CFG, JSON.stringify(c)); else await AsyncStorage.removeItem(CFG);
      setCfg(c);
    },
    session, status, error, lastSync,
    signIn: async (email, password) => {
      const r = await client.current?.auth.signInWithPassword({ email, password });
      if (!r?.error) await saveKey(password, email);
      return r?.error?.message;
    },
    signUp: async (email, password) => {
      const weak = weakPassword(password);
      if (weak) return weak;
      const r = await client.current?.auth.signUp({ email, password });
      if (r?.error) return r.error.message;
      await saveKey(password, email);
      if (!r?.data.session) return 'נשלח מייל אישור. אחרי האישור, התחבר.';
    },
    resetPassword: async (email) => {
      const r = await client.current?.auth.resetPasswordForEmail(email);
      return r?.error?.message;
    },
    authReady,
    googleEnabled,
    signInWithGoogle: async () => {
      const c = client.current;
      if (!c) return 'אין חיבור לשרת';
      const redirectTo = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin + window.location.pathname : undefined;
      const r = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, queryParams: { prompt: 'select_account' } } });
      return r.error?.message;
    },
    oauth: !!session?.user.app_metadata?.provider && session.user.app_metadata.provider !== 'email',
    hasBackup,
    setPassphrase: async (passphrase) => {
      const email = session?.user.email;
      if (!email) return 'צריך להתחבר';
      // A new encryption password must be strong; an existing one is accepted as it was chosen.
      const weak = hasBackup === false ? weakPassword(passphrase) : passphrase.length < 8 ? 'לפחות 8 תווים' : undefined;
      if (weak) return weak;
      setError(undefined);
      await saveKey(passphrase, email);
    },
    signOut: async () => { await client.current?.auth.signOut(); ek.current = null; setHasKey(false); await AsyncStorage.removeItem(EK); },
    needsKey: !!session && !hasKey,
    unlock: async (password) => {
      const email = session?.user.email;
      if (!email) return 'צריך להתחבר';
      const r = await client.current?.auth.signInWithPassword({ email, password });
      if (r?.error) return 'סיסמה שגויה';
      await saveKey(password, email);
    },
    syncNow: pull,
    ai: async (action, input, categories) => {
      const c = client.current;
      if (!c || !session) throw new Error('צריך קודם להתחבר לגיבוי בהגדרות');
      const { data, error: e } = await c.functions.invoke('ai', { body: { action, input, categories } });
      if (e) throw new Error(e.message);
      return data;
    },
  }), [config, session, status, error, lastSync, pull, hasKey, authReady, googleEnabled, hasBackup]);

  return <CloudCtx.Provider value={value}>{children}</CloudCtx.Provider>;
}

export function useCloud() {
  const c = useContext(CloudCtx);
  if (!c) throw new Error('useCloud outside CloudProvider');
  return c;
}
