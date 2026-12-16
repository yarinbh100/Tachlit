// Google Calendar, two ways: events come in, timed tasks go out. Runs on the device; the server only
// trades and renews tokens (see supabase/functions/gcal). Events never pass through our server.
import AsyncStorage from '../platform/secure';
import { addDays, dayKey } from '../store/dates';
import type { CalEvent, State, Task } from '../store/types';
import type { World } from '../theme';

const FN = 'https://ysdnfthbmqysppusvxhi.supabase.co/functions/v1/gcal';
const TOKEN_KEY = 'tachlit/gcal/token';
const RETURN_KEY = 'tachlit/gcal/return';
const STATE_KEY = 'tachlit/gcal/state';
const API = 'https://www.googleapis.com/calendar/v3';
export const SCOPE = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly';

type Tok = { refresh: string; access?: string; exp?: number };
let mem: Tok | undefined;

const web = typeof window !== 'undefined' && typeof location !== 'undefined';
const redirectUri = () => `${location.origin}/gcal`;

async function fn(body: object) {
  const r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || `gcal ${r.status}`), { status: r.status });
  return j;
}

async function loadTok(): Promise<Tok | undefined> {
  if (mem) return mem;
  const raw = await AsyncStorage.getItem(TOKEN_KEY).catch(() => null);
  mem = raw ? JSON.parse(raw) : undefined;
  return mem;
}
async function saveTok(t: Tok | undefined) {
  mem = t;
  if (t) await AsyncStorage.setItem(TOKEN_KEY, JSON.stringify({ refresh: t.refresh }));
  else await AsyncStorage.removeItem(TOKEN_KEY);
}

export const gcalConnected = async () => !!(await loadTok())?.refresh;

/** Send the person to Google to allow calendar access. They come back through /gcal. */
export async function startConnect() {
  if (!web) return;
  const { client_id } = await fn({ action: 'client' });
  const st = Math.random().toString(36).slice(2) + Date.now().toString(36);
  localStorage.setItem(STATE_KEY, st);
  const q = new URLSearchParams({
    client_id, redirect_uri: redirectUri(), response_type: 'code', scope: SCOPE,
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state: st,
  });
  location.href = `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** After the trip to Google: trade the code for tokens. Returns 'ok', an error word, or undefined when nothing waited. */
export async function finishConnect(): Promise<string | undefined> {
  if (!web) return;
  const raw = localStorage.getItem(RETURN_KEY);
  if (!raw) return;
  localStorage.removeItem(RETURN_KEY);
  const back = JSON.parse(raw) as { code?: string; state?: string; error?: string; at: number };
  const st = localStorage.getItem(STATE_KEY);
  localStorage.removeItem(STATE_KEY);
  if (back.error) return back.error === 'access_denied' ? 'denied' : 'error';
  if (!back.code || !st || back.state !== st || Date.now() - back.at > 10 * 60e3) return 'error';
  const j = await fn({ action: 'exchange', code: back.code, redirect_uri: redirectUri() });
  if (!j.refresh_token) return 'error';
  await saveTok({ refresh: j.refresh_token, access: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 });
  return 'ok';
}

export async function disconnect() {
  const t = await loadTok();
  if (t?.refresh) await fn({ action: 'revoke', token: t.refresh }).catch(() => {});
  await saveTok(undefined);
}

async function access(): Promise<string> {
  const t = await loadTok();
  if (!t?.refresh) throw new Error('not connected');
  if (t.access && t.exp && Date.now() < t.exp) return t.access;
  try {
    const j = await fn({ action: 'refresh', refresh_token: t.refresh });
    mem = { ...t, access: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
    return mem.access!;
  } catch (e) {
    if ((e as { status?: number }).status === 401) await saveTok(undefined); // revoked or expired: ask to connect again
    throw e;
  }
}

async function api(path: string, init: RequestInit = {}) {
  const r = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${await access()}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  if (r.status === 204 || r.status === 410) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error?.message || `calendar ${r.status}`), { status: r.status });
  return j;
}

export type GCal = { id: string; name: string; color?: string; primary?: boolean; writable: boolean };
export async function listCalendars(): Promise<GCal[]> {
  const j = await api('/users/me/calendarList?minAccessRole=reader');
  return (j.items ?? []).map((c: any) => ({ id: c.id, name: c.summaryOverride || c.summary, color: c.backgroundColor, primary: !!c.primary, writable: c.accessRole === 'owner' || c.accessRole === 'writer' }));
}

const SHIFT = /(משמרת|shift)/i;
const TZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jerusalem';

/** Events of the chosen calendars, from yesterday to 30 days ahead, as Tachlit events. */
export async function pullEvents(cals: { id: string; world: World }[], today: string): Promise<Omit<CalEvent, 'id' | 'createdAt'>[]> {
  const out: Omit<CalEvent, 'id' | 'createdAt'>[] = [];
  const min = new Date(addDays(today, -1) + 'T00:00:00').toISOString();
  const max = new Date(addDays(today, 31) + 'T00:00:00').toISOString();
  for (const c of cals) {
    let page: string | undefined;
    let n = 0;
    do {
      const q = new URLSearchParams({ timeMin: min, timeMax: max, singleEvents: 'true', orderBy: 'startTime', maxResults: '250', ...(page ? { pageToken: page } : {}) });
      const j = await api(`/calendars/${encodeURIComponent(c.id)}/events?${q}`);
      for (const e of j.items ?? []) {
        if (e.status === 'cancelled' || !e.start?.dateTime) continue; // all-day items stay in Google
        if (e.extendedProperties?.private?.tachlit) continue; // our own tasks, already here
        const s = new Date(e.start.dateTime), f = new Date(e.end?.dateTime ?? e.start.dateTime);
        const title = String(e.summary ?? '(בלי שם)');
        out.push({
          title, date: dayKey(s), hour: s.getHours(), minute: s.getMinutes(), minutes: Math.max(5, Math.round((f.getTime() - s.getTime()) / 60e3)),
          place: e.location || undefined, kind: SHIFT.test(title) ? 'shift' : undefined, gid: e.id, gcal: c.id, world: c.world,
        });
      }
      page = j.nextPageToken;
    } while (page && ++n < 4);
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
const sigOf = (t: Task) => `${t.title}|${t.date}|${t.hour}|${t.minute ?? 0}|${t.minutes}`;
const bodyOf = (t: Task) => {
  const start = `${t.date}T${pad(t.hour!)}:${pad(t.minute ?? 0)}:00`;
  const endD = new Date(`${start}`);
  endD.setMinutes(endD.getMinutes() + Math.max(15, t.minutes || 30));
  const end = `${dayKey(endD)}T${pad(endD.getHours())}:${pad(endD.getMinutes())}:00`;
  return { summary: t.title, start: { dateTime: start, timeZone: TZ() }, end: { dateTime: end, timeZone: TZ() }, extendedProperties: { private: { tachlit: t.id } }, reminders: { useDefault: false } };
};

/** Timed tasks for the next 30 days go to Google; changes follow; deleted or untimed ones leave. */
export async function pushTasks(state: State, today: string, cal: string, pushed: Record<string, { gid: string; sig: string }>) {
  const next = { ...pushed };
  const want = state.tasks.filter((t) => t.hour != null && !t.inbox && t.date >= today && t.date <= addDays(today, 30) && (!t.done || pushed[t.id]));
  const ids = new Set(want.map((t) => t.id));
  for (const t of want) {
    const sig = sigOf(t);
    const p = next[t.id];
    if (p && p.sig === sig) continue;
    if (p) {
      try { await api(`/calendars/${encodeURIComponent(cal)}/events/${p.gid}`, { method: 'PATCH', body: JSON.stringify(bodyOf(t)) }); next[t.id] = { gid: p.gid, sig }; continue; }
      catch (e) { if ((e as { status?: number }).status !== 404) throw e; }
    }
    if (t.done) continue;
    const j = await api(`/calendars/${encodeURIComponent(cal)}/events`, { method: 'POST', body: JSON.stringify(bodyOf(t)) });
    next[t.id] = { gid: j.id, sig };
  }
  for (const [id, p] of Object.entries(pushed)) {
    if (ids.has(id)) continue;
    const t = state.tasks.find((x) => x.id === id);
    // Past tasks stay as history; removed, untimed or moved-out ones are taken off.
    if (t && t.date < today) { delete next[id]; continue; }
    await api(`/calendars/${encodeURIComponent(cal)}/events/${p.gid}`, { method: 'DELETE' }).catch(() => {});
    delete next[id];
  }
  return next;
}
