import AsyncStorage from '../platform/secure';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useHealth } from '../health/store';
import { addDays, dayKey } from '../store/dates';
import { habitScheduled, habitWeek } from '../store/logic';
import { habitBody } from './habitText';
import { useStore } from '../store/store';
import type { State } from '../store/types';
import { colors } from '../theme';
import { encrypt, randomKey } from '../platform/crypto';
import { Row, T } from '../components/ui';
import { habitPaused, inShift, seasonOn, waitsForSeason } from '../season/season';
import { bizOf, bizQuietNow } from '../biz/biz';

/** Push server: Supabase edge function "push" (VAPID keys live in its Vault). */
const ENDPOINT = 'https://ysdnfthbmqysppusvxhi.supabase.co/functions/v1/push';
const VAPID = 'BCT5pfN95DQD0J5NtqDkS4cXmeUxs87nF2KCQDsI38Cmz9BhBfiNrrn50K2aAfzsX7E3z2PqWitTdOSp6BAhtQ0';
const KEY = 'tachlit/push/v1';

type Saved = { token: string; endpoint: string; key?: string };
type Item = { at: string; title: string; body: string; tag: string };

const web = Platform.OS === 'web' && typeof window !== 'undefined';
export const pushSupported = () => web && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const isStandalone = () =>
  web && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);
export const isIOS = () => web && /iPhone|iPad|iPod/.test(navigator.userAgent);

/** Registers the service worker once (web only). Safe to call on every launch. */
export function registerSW() {
  if (!web || !('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

async function call(body: object) {
  const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`push ${r.status}`);
  return r.json();
}
const b64ToBytes = (b: string) => {
  const s = atob((b + '='.repeat((4 - (b.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const randomToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (x) => x.toString(16).padStart(2, '0')).join('');

/** The notification key lives in IndexedDB so the service worker can read it; the server never sees it. */
function idbPut(key: string) {
  return new Promise<void>((resolve, reject) => {
    const r = indexedDB.open('tachlit', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      const tx = r.result.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(key, 'pushKey');
      tx.oncomplete = () => { r.result.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  });
}
/** Tags like "med-2026-12-16-08:00" would tell the server what a reminder is about: send a keyed hash instead. */
async function hideTag(key: string, tag: string) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${key}:${tag}`)));
  return 't' + Array.from(h.subarray(0, 12), (x) => x.toString(16).padStart(2, '0')).join('');
}
async function seal(items: Item[], key: string): Promise<Item[]> {
  return Promise.all(items.map(async (i) => ({
    at: i.at,
    title: 'enc:' + (await encrypt(key, i.title.slice(0, 100))),
    body: 'enc:' + (await encrypt(key, i.body.slice(0, 200))),
    tag: await hideTag(key, i.tag),
  })));
}
/** Devices registered before encryption have no key: make one, so nothing is ever sent in the clear. */
async function ensureKey(saved: Saved): Promise<Saved> {
  if (saved.key) return saved;
  const next = { ...saved, key: randomKey() };
  await idbPut(next.key!);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

async function loadSaved(): Promise<Saved | undefined> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : undefined;
}

/** Must run from a tap: asks permission, subscribes, registers this device. */
export async function enablePush(): Promise<string | undefined> {
  if (!pushSupported()) return isIOS() && !isStandalone() ? 'באייפון: קודם הוסף למסך הבית ופתח משם' : 'הדפדפן הזה לא תומך בהתראות';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'ההרשאה נדחתה. אפשר לאשר בהגדרות הטלפון';
  const reg = await navigator.serviceWorker.register('./sw.js');
  await navigator.serviceWorker.ready;
  const fresh = () => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID) });
  let sub = (await reg.pushManager.getSubscription()) ?? (await fresh());
  const saved = (await loadSaved()) ?? { token: randomToken(), endpoint: '' };
  try {
    await call({ action: 'register', subscription: sub.toJSON(), token: saved.token });
  } catch {
    // An old subscription from a lost token: start over with a new one.
    await sub.unsubscribe();
    sub = await fresh();
    await call({ action: 'register', subscription: sub.toJSON(), token: saved.token });
  }
  const key = saved.key ?? randomKey();
  await idbPut(key);
  await AsyncStorage.setItem(KEY, JSON.stringify({ token: saved.token, endpoint: sub.endpoint, key }));
  return undefined;
}
export async function disablePush() {
  if (!web || !('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  const saved = await loadSaved();
  if (saved) await call({ action: 'schedule', endpoint: saved.endpoint, token: saved.token, items: [] }).catch(() => {});
  await sub?.unsubscribe();
  await AsyncStorage.removeItem(KEY);
}
export async function testPush() {
  const saved = await loadSaved();
  if (!saved) return 'ההתראות עוד לא הופעלו';
  const r = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'test', endpoint: saved.endpoint, token: saved.token }) });
  if (r.status === 403) {
    // The server forgot this phone (Apple dropped the old subscription). Start over.
    await AsyncStorage.removeItem(KEY);
    return 'הטלפון לא רשום יותר. לחץ "כבה" ואז "הפעל התראות" מחדש';
  }
  const res = await r.json().catch(() => ({}));
  if (!res.ok) return `השליחה נכשלה (${res.status ?? r.status}${res.reason ? `: ${String(res.reason).slice(0, 60)}` : ''})`;
  return undefined;
}

/** iOS can swap the push subscription quietly. If it changed, register the new one with the same token. */
async function refreshSubscription(saved: Saved): Promise<Saved> {
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub || sub.endpoint === saved.endpoint) return saved;
  await call({ action: 'register', subscription: sub.toJSON(), token: saved.token });
  const next = { ...saved, endpoint: sub.endpoint };
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

const at = (date: string, h: number, m = 0, minusMin = 0) => {
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m - minusMin);
};
const hm2 = (h: number, m = 0) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const ddmm = (k: string) => k.split('-').reverse().slice(0, 2).join('/');

const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

/** Next 7 days of reminders, built on the device. Health items stay generic: no medicine names leave the phone. */
export function buildSchedule(s: State, medTimes: string[], now = new Date()): Item[] {
  const today = dayKey(now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const inRange = (d: Date) => d > now && d.getTime() < now.getTime() + 7 * 864e5;
  const out: Item[] = [];
  const push = (d: Date, title: string, body: string, tag: string) => inRange(d) && out.push({ at: d.toISOString(), title, body, tag });
  const f = s.settings.features;

  for (const t of s.tasks) {
    if (t.done || t.hour == null || !days.includes(t.date)) continue;
    if (waitsForSeason(t, s.settings, t.date)) continue;
    let d = at(t.date, t.hour, t.minute ?? 0, 10);
    let body = `בעוד 10 דקות, ב-${hm2(t.hour, t.minute ?? 0)}`;
    // Business stays quiet after hours; shift mode holds reminders until the shift ends.
    if (bizOf(t, s) && t.priority < 2 && !t.hard && bizQuietNow(s, d)) continue;
    if (seasonOn(s.settings, t.date)?.kind === 'shifts' && inShift(s, t.date, t.hour)) {
      const sh = s.events.find((e) => e.kind === 'shift' && e.date === t.date && t.hour! >= e.hour);
      if (sh) {
        d = at(t.date, sh.hour + Math.ceil((sh.minute + sh.minutes) / 60), 0);
        body = `היה לשעה ${hm2(t.hour, t.minute ?? 0)}, חיכה לסוף המשמרת`;
      }
    }
    push(d, t.title, body, `task-${t.id}`);
  }
  for (const e of s.events) {
    if (!days.includes(e.date)) continue;
    const d = at(e.date, e.hour, e.minute, 15);
    push(d, e.title, `מתחיל בעוד 15 דקות${e.place ? ` · ${e.place}` : ''}`, `ev-${e.id}`);
  }
  if (f.habits !== false)
    for (const h of s.habits) {
      if (h.remindAt == null) continue;
      for (const day of days) {
        if ((h.log[day] ?? 0) >= h.target || habitPaused(h, s.settings, day)) continue;
        // a few-times-a-week habit stops reminding once the week's goal is met
        if (h.perWeek && habitWeek(h, day) >= h.perWeek) continue;
        if (!habitScheduled(h, day)) continue;
        push(at(day, h.remindAt), h.name, habitBody(h, day), `habit-${h.id}-${day}`);
      }
    }
  for (const r of s.renewals ?? []) {
    const remind = addDays(r.due, -r.remindDays);
    if (days.includes(remind)) push(at(remind, 9), `לחדש: ${r.name}`, `התוקף נגמר ב-${ddmm(r.due)}`, `ren-${r.id}`);
    if (days.includes(r.due)) push(at(r.due, 9), `${r.name}: התוקף נגמר היום`, 'כדאי לחדש עוד היום', `ren-${r.id}-due`);
  }
  if (f.health !== false) for (const day of days)
    for (const tm of medTimes) {
      const [h, m] = tm.split(':').map(Number);
      if (!isNaN(h)) push(at(day, h, m || 0), 'תרופה', `הגיע הזמן לתרופה של ${hm2(h, m || 0)}`, `med-${day}-${tm}`);
    }
  for (const day of days) {
    const open = s.tasks.filter((t) => t.date === day && !t.done).length;
    push(at(day, 8), 'בוקר טוב', open ? `${open === 1 ? 'יש משימה אחת להיום' : `יש ${open} משימות להיום`}. במה מתחילים?` : 'היום פנוי. מה הכי חשוב?', `morning-${day}`);
    if (f.summary !== false) push(at(day, 21), 'סיכום ערב', 'מה הלך היום, ומה עובר למחר?', `eve-${day}`);
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, 300);
}

/** Keeps the server queue in step with the app (debounced). Mount once inside the providers. */
export function PushScheduler() {
  const { state, ready } = useStore();
  const { h } = useHealth();
  const medTimes = Array.from(new Set(h.meds.flatMap((m) => m.times))).sort();
  const sig = useRef('');
  useEffect(() => {
    if (!ready || !pushSupported()) return;
    const id = setTimeout(async () => {
      let saved = await loadSaved();
      if (!saved || Notification.permission !== 'granted') return;
      saved = await refreshSubscription(saved).catch(() => saved!);
      saved = await ensureKey(saved).catch(() => saved!);
      if (!saved.key) return;
      const items = buildSchedule(state, medTimes);
      const next = JSON.stringify(items);
      if (next === sig.current) return;
      try {
        await call({ action: 'schedule', endpoint: saved.endpoint, token: saved.token, items: await seal(items, saved.key!) });
        sig.current = next;
      } catch {}
    }, 2500);
    return () => clearTimeout(id);
  }, [state, ready, medTimes.join(',')]);
  // Refresh the 7-day window once an hour while open.
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 3600e3); return () => clearInterval(i); }, []);
  return null;
}

/** Settings card: install hint + enable / test / disable. */
export function NotifySettings() {
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => { loadSaved().then((s) => setOn(!!s && pushSupported() && Notification.permission === 'granted')); }, []);
  const run = async (fn: () => Promise<string | undefined>, ok: string) => {
    setBusy(true); setMsg(undefined);
    try { const err = await fn(); setMsg(err ?? ok); return !err; } catch { setMsg('משהו נכשל. נסה שוב בעוד רגע'); return false; } finally { setBusy(false); }
  };
  const Btn = ({ label, onPress, dark }: { label: string; onPress: () => void; dark?: boolean }) => (
    <Pressable disabled={busy} onPress={onPress} accessibilityRole="button" style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 999, backgroundColor: dark ? colors.ink : '#fff', borderWidth: 1, borderColor: colors.ink, opacity: busy ? 0.5 : 1 }}>
      <T style={{ fontWeight: '800', color: dark ? '#fff' : colors.ink }}>{label}</T>
    </Pressable>
  );
  const needInstall = isIOS() && !isStandalone();
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 14, marginTop: 12 }}>
      <T style={{ fontWeight: '800', marginBottom: 6 }}>התראות</T>
      {!web ? (
        <T style={{ fontSize: 12, color: colors.muted }}>זמין בגרסה שמותקנת מהדפדפן.</T>
      ) : needInstall ? (
        <T style={{ fontSize: 13, lineHeight: 20 }}>כדי לקבל התראות באייפון: בספארי לחץ על כפתור השיתוף ⬆️, בחר "הוסף למסך הבית", ופתח את Tachlit מהאייקון. אז חזור לכאן.</T>
      ) : (
        <>
          <T style={{ fontSize: 12, color: colors.muted, marginBottom: 8 }}>
            משימות עם שעה (10 דק׳ לפני), אירועים (15 דק׳ לפני), הרגלים, חידושים, תרופות, בוקר 08:00 וסיכום 21:00. מגיעות גם כשהאפליקציה סגורה.
          </T>
          <Row style={{ gap: 8, flexWrap: 'wrap' }}>
            {on ? (
              <>
                <Btn dark label="שלח התראת בדיקה" onPress={() => run(testPush, 'נשלחה. אמורה להגיע תוך כמה שניות')} />
                <Btn label="כבה" onPress={() => run(async () => { await disablePush(); setOn(false); return undefined; }, 'ההתראות כבויות')} />
              </>
            ) : (
              <Btn dark label="הפעל התראות" onPress={async () => { if (await run(enablePush, 'מעולה, ההתראות פועלות')) setOn(true); }} />
            )}
          </Row>
          <T style={{ fontSize: 11, color: colors.muted, marginTop: 8 }}>התוכן מוצפן בטלפון לפני שהוא עולה לשרת, ונפתח רק בטלפון שלך. השרת יודע רק מתי לשלוח.</T>
        </>
      )}
      {msg && <T style={{ fontSize: 13, marginTop: 8, fontWeight: '700' }}>{msg}</T>}
    </View>
  );
}
