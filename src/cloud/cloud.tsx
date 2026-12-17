import AsyncStorage from '../platform/secure';
import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useMoney } from '../money/store';
import { useStore } from '../store/store';
import { useStudy } from '../study/store';
import { useHealth } from '../health/store';
import { CAPTURE_KEY } from '../notify/siri';
import type { State } from '../store/types';
import { decrypt, deriveKey, encrypt, hasCrypto, weakPassword } from '../platform/crypto';

const CFG = 'tachlit/cloud/config';
const META = 'tachlit/cloud/meta';
/** Key of the old end-to-end encrypted backups (derived from a password). Only needed to open a backup saved that way:
 *  new backups are stored as is, guarded by the account (RLS), so signing in alone brings everything back. */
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

/** Notes on people go up too. A backup saved before that has none: keep this device's notes then. */
function keepNotes(remote: State, local: State): State {
  const notes = new Map(local.people.map((p) => [p.id, p.notes]));
  return { ...remote, people: remote.people.map((p) => ('notes' in p ? p : { ...p, notes: notes.get(p.id) })) };
}

export function CloudProvider({ children }: { children: React.ReactNode }) {
  const { state, dispatch, ready } = useStore();
  const { m, md } = useMoney();
  const { st, sd } = useStudy();
  const { h, hd } = useHealth();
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
  const seal = async (v: unknown) => v;
  const open = async (v: any) => (v?.enc ? JSON.parse(await decrypt(ek.current!, v.d)) : v);
  const meta = useRef<Meta>({});
  const applyingRemote = useRef(false);
  const latest = useRef({ state, m, st, h });
  latest.current = { state, m, st, h };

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
  /** The cloud copy was read in this session (or there is none). Until then nothing is uploaded. */
  const pulledOnce = useRef(false);
  /** The cloud copy is an old encrypted backup this device can't open yet: never overwrite it. */
  const [locked, setLocked] = useState(false);
  useEffect(() => { pulledOnce.current = false; setLocked(false); }, [session?.user.id]);
  const push = useCallback(async (initial = false) => {
    const c = client.current;
    const uid = session?.user.id;
    if (!c || !uid) return;
    // Read the backup first (new install, cleared storage, signed in again),
    // or this device's state could overwrite everything saved in the cloud.
    if (!initial && !pulledOnce.current) return pullRef.current();
    setStatus('syncing');
    const { data, error: e } = await c.from('user_state')
      .upsert({ user_id: uid, app: await seal({ ...latest.current.state, study: latest.current.st, health: latest.current.h, capture: (await AsyncStorage.getItem(CAPTURE_KEY)) ?? undefined }), money: await seal(latest.current.m), updated_at: new Date().toISOString() })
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
    if (!c || !uid) return;
    setStatus('syncing');
    const { data: row, error: e } = await c.from('user_state').select('app, money, updated_at').eq('user_id', uid).maybeSingle();
    if (e) { setStatus('error'); setError(e.message); return; }
    if (!row) { pulledOnce.current = true; return push(true); } // first device: upload
    const sealed = !!row.app?.enc || !!row.money?.enc;
    if (sealed && !ek.current) { setLocked(true); setHasBackup(true); setStatus('synced'); return; } // asks for the old password once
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
    pulledOnce.current = true;
    setLocked(false);
    // First sync on this device: the backup always wins over whatever the new install holds.
    const firstSync = !meta.current.syncedAt;
    const remoteNewer = firstSync || data.updated_at > meta.current.syncedAt!;
    if (remoteNewer && (firstSync || !meta.current.dirty) && data.app?.version) {
      applyingRemote.current = true;
      const { study, health, capture, ...app } = data.app;
      dispatch({ type: 'load', state: keepNotes(app as State, latest.current.state) });
      // Study (syllabus, exams) and health ride along in the same backup; an older backup without them leaves this device's as is.
      if (study?.courses) sd({ type: 'load', s: study });
      if (health && typeof health === 'object') hd({ type: 'load', s: { ...latest.current.h, ...health } });
      // the private Siri link comes back too, so the shortcut on the phone keeps working
      if (typeof capture === 'string') AsyncStorage.getItem(CAPTURE_KEY).then((t) => { if (!t) AsyncStorage.setItem(CAPTURE_KEY, capture); }).catch(() => {});
      if (data.money?.version) md({ type: 'load', s: data.money });
      saveMeta({ syncedAt: data.updated_at, dirty: false });
      setLastSync(data.updated_at);
      setStatus('synced');
      setTimeout(() => { applyingRemote.current = false; }, 0);
      // An old encrypted backup, now opened: store it as is, so the next sign-in needs nothing more.
      if (sealed) setTimeout(() => { push(); }, 1500);
    } else if (meta.current.dirty && !firstSync) {
      // both changed: this device wins (last write wins), simple and predictable for one user
      await push();
    } else {
      if (sealed) await push();
      else setStatus('synced');
    }
  }, [session, push]);
  pullRef.current = pull;

  // pull on sign-in, after an old password is entered, and every 2 minutes
  useEffect(() => {
    if (!session || !ready) return;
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
  }, [state, m, st, h]);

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
    signOut: async () => {
      await client.current?.auth.signOut(); ek.current = null; setHasKey(false); await AsyncStorage.removeItem(EK);
      // next sign-in reads the cloud first, whatever this device holds
      saveMeta({ syncedAt: undefined });
    },
    needsKey: !!session && locked && !hasKey,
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
  }), [config, session, status, error, lastSync, pull, hasKey, locked, authReady, googleEnabled, hasBackup]);

  return <CloudCtx.Provider value={value}>{children}</CloudCtx.Provider>;
}

export function useCloud() {
  const c = useContext(CloudCtx);
  if (!c) throw new Error('useCloud outside CloudProvider');
  return c;
}
