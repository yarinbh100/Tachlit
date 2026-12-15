import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useMoney } from '../money/store';
import { useStore } from '../store/store';
import type { State } from '../store/types';

const CFG = 'tachlit/cloud/config';
const META = 'tachlit/cloud/meta';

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
  syncNow: () => Promise<void>;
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
    const c = createClient(config.url, config.anonKey, { auth: { storage: AsyncStorage as any, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    client.current = c;
    c.auth.getSession().then(({ data }) => { setSession(data.session); setStatus(data.session ? 'synced' : 'signed-out'); });
    const { data: sub } = c.auth.onAuthStateChange((_e, s) => { setSession(s); setStatus(s ? 'synced' : 'signed-out'); });
    return () => sub.subscription.unsubscribe();
  }, [config]);

  const push = useCallback(async () => {
    const c = client.current;
    const uid = session?.user.id;
    if (!c || !uid) return;
    setStatus('syncing');
    const { data, error: e } = await c.from('user_state')
      .upsert({ user_id: uid, app: stripPrivate(latest.current.state), money: latest.current.m, updated_at: new Date().toISOString() })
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
    const { data, error: e } = await c.from('user_state').select('app, money, updated_at').eq('user_id', uid).maybeSingle();
    if (e) { setStatus('error'); setError(e.message); return; }
    if (!data) return push(); // first device: upload
    const remoteNewer = !meta.current.syncedAt || data.updated_at > meta.current.syncedAt;
    if (remoteNewer && !meta.current.dirty && data.app?.version) {
      applyingRemote.current = true;
      dispatch({ type: 'load', state: keepPrivate(data.app as State, latest.current.state) });
      if (data.money?.version) md({ type: 'load', s: data.money });
      saveMeta({ syncedAt: data.updated_at, dirty: false });
      setLastSync(data.updated_at);
      setStatus('synced');
      setTimeout(() => { applyingRemote.current = false; }, 0);
    } else if (meta.current.dirty) {
      // both changed: this device wins (last write wins), simple and predictable for one user
      await push();
    } else setStatus('synced');
  }, [session, push]);

  // pull on sign-in and every 2 minutes
  useEffect(() => {
    if (!session || !ready) return;
    pull();
    const t = setInterval(() => { if (!meta.current.dirty) pull(); }, 120_000);
    return () => clearInterval(t);
  }, [session, ready]);

  // mark dirty + debounced push on any local change
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (applyingRemote.current) return;
    saveMeta({ dirty: true });
    if (!session) return;
    const t = setTimeout(push, 3000);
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
      return r?.error?.message;
    },
    signUp: async (email, password) => {
      const r = await client.current?.auth.signUp({ email, password });
      if (r?.error) return r.error.message;
      if (!r?.data.session) return 'נשלח מייל אישור. אחרי האישור, התחבר.';
    },
    signOut: async () => { await client.current?.auth.signOut(); },
    syncNow: pull,
    ai: async (action, input, categories) => {
      const c = client.current;
      if (!c || !session) throw new Error('צריך להתחבר לענן בהגדרות כדי להשתמש ב-AI');
      const { data, error: e } = await c.functions.invoke('ai', { body: { action, input, categories } });
      if (e) throw new Error(e.message);
      return data;
    },
  }), [config, session, status, error, lastSync, pull]);

  return <CloudCtx.Provider value={value}>{children}</CloudCtx.Provider>;
}

export function useCloud() {
  const c = useContext(CloudCtx);
  if (!c) throw new Error('useCloud outside CloudProvider');
  return c;
}
