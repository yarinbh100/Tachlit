import AsyncStorage from '../platform/secure';
import React, { createContext, useContext, useEffect, useReducer, useRef } from 'react';
import { addDays, fromKey } from '../store/dates';
import { uid } from '../store/logic';

export type Med = { id: string; name: string; dose?: string; times: string[]; stock?: number; log: Record<string, string[]> };
export type PlanDay = { weekday: number; title: string; hour?: number };
export type Exercise = { name: string; sets: number; reps: number; weight: number };
export type Workout = { id: string; date: string; title: string; minutes: number; exercises: Exercise[] };
export type Sleep = { date: string; bed: string; wake: string; hours: number };
export type Appt = { id: string; title: string; date: string; hour: number; minute: number; place?: string; prep?: string; notes?: string };
export type Treatment = { id: string; name: string; total: number; done: string[]; cost?: number };
export type Checkup = { id: string; name: string; everyMonths: number; last?: string };

/** Health stays on this device: its own storage key, never part of cloud sync. */
export type HealthState = {
  meds: Med[]; plan: PlanDay[]; workouts: Workout[]; sleep: Sleep[]; appts: Appt[]; treatments: Treatment[]; checkups: Checkup[];
  sleepGoal: number; weeklyGoal: number;
  /** Daily numbers that arrived from Apple Health (through the iPhone shortcut). */
  apple?: Record<string, AppleDay>;
  wake?: Wake;
  /** Home, saved once from GPS. */
  home?: Geo;
  /** Places found for task and event addresses (address text → point). null = not found. */
  geo?: Record<string, Geo | null>;
  /** Driving minutes between two points ("lat,lon>lat,lon"), estimated or set by hand. */
  drive?: Record<string, { min: number; hand?: boolean }>;
};
/** The wake-up alarm. Saved here, rung by the iPhone Clock app through a shortcut. */
export type Wake = { on: boolean; hour: number; minute: number; days: number[]; clockLinked?: boolean; sentAt?: string };
export type Geo = { lat: number; lon: number };
export type AppleDay = { steps?: number; energy?: number; weight?: number; workout?: number; sleep?: number; hr?: number; at: number };

const KEY = 'tachlit/health/v1';
export const defaultHealth = (): HealthState => ({ meds: [], plan: [], workouts: [], sleep: [], appts: [], treatments: [], checkups: [], sleepGoal: 7.5, weeklyGoal: 4 });

type A =
  | { type: 'load'; s: HealthState }
  | { type: 'addMed'; m: Omit<Med, 'id' | 'log'> }
  | { type: 'delMed'; id: string }
  | { type: 'takeMed'; id: string; day: string; time: string }
  | { type: 'restock'; id: string; stock: number }
  | { type: 'setPlan'; weekday: number; title?: string; hour?: number }
  | { type: 'addWorkout'; w: Omit<Workout, 'id'> }
  | { type: 'logSleep'; s: Sleep }
  | { type: 'addAppt'; a: Omit<Appt, 'id'> }
  | { type: 'updAppt'; id: string; patch: Partial<Appt> }
  | { type: 'delAppt'; id: string }
  | { type: 'addTreatment'; t: Omit<Treatment, 'id' | 'done'> }
  | { type: 'treatDone'; id: string; day: string }
  | { type: 'delTreatment'; id: string }
  | { type: 'addCheckup'; c: Omit<Checkup, 'id'> }
  | { type: 'checkDone'; id: string; day: string }
  | { type: 'delCheckup'; id: string }
  | { type: 'appleDay'; date: string; v: Omit<AppleDay, 'at'> }
  | { type: 'set'; patch: Partial<Pick<HealthState, 'sleepGoal' | 'weeklyGoal' | 'wake' | 'home'>> }
  | { type: 'geo'; key: string; g: Geo | null }
  | { type: 'drive'; key: string; min: number; hand?: boolean };

function reducer(s: HealthState, a: A): HealthState {
  switch (a.type) {
    case 'load': return a.s;
    case 'addMed': return { ...s, meds: [...s.meds, { ...a.m, id: uid(), log: {} }] };
    case 'delMed': return { ...s, meds: s.meds.filter((m) => m.id !== a.id) };
    case 'takeMed': return {
      ...s, meds: s.meds.map((m) => {
        if (m.id !== a.id) return m;
        const taken = m.log[a.day] ?? [];
        const has = taken.includes(a.time);
        return { ...m, stock: m.stock != null ? m.stock + (has ? 1 : -1) : undefined, log: { ...m.log, [a.day]: has ? taken.filter((t) => t !== a.time) : [...taken, a.time] } };
      }),
    };
    case 'restock': return { ...s, meds: s.meds.map((m) => (m.id === a.id ? { ...m, stock: a.stock } : m)) };
    case 'setPlan': {
      const rest = s.plan.filter((p) => p.weekday !== a.weekday);
      return { ...s, plan: a.title ? [...rest, { weekday: a.weekday, title: a.title, hour: a.hour }] : rest };
    }
    case 'addWorkout': return { ...s, workouts: [...s.workouts, { ...a.w, id: uid() }] };
    case 'logSleep': return { ...s, sleep: [...s.sleep.filter((x) => x.date !== a.s.date), a.s].sort((x, y) => x.date.localeCompare(y.date)).slice(-120) };
    case 'addAppt': return { ...s, appts: [...s.appts, { ...a.a, id: uid() }] };
    case 'updAppt': return { ...s, appts: s.appts.map((x) => (x.id === a.id ? { ...x, ...a.patch } : x)) };
    case 'delAppt': return { ...s, appts: s.appts.filter((x) => x.id !== a.id) };
    case 'addTreatment': return { ...s, treatments: [...s.treatments, { ...a.t, id: uid(), done: [] }] };
    case 'treatDone': return { ...s, treatments: s.treatments.map((t) => (t.id === a.id && t.done.length < t.total ? { ...t, done: [...t.done, a.day] } : t)) };
    case 'delTreatment': return { ...s, treatments: s.treatments.filter((t) => t.id !== a.id) };
    case 'addCheckup': return { ...s, checkups: [...s.checkups, { ...a.c, id: uid() }] };
    case 'checkDone': return { ...s, checkups: s.checkups.map((c) => (c.id === a.id ? { ...c, last: a.day } : c)) };
    case 'delCheckup': return { ...s, checkups: s.checkups.filter((c) => c.id !== a.id) };
    case 'appleDay': {
      const prev = s.apple?.[a.date];
      const day: AppleDay = { ...prev, ...a.v, at: Date.now() };
      const keep = Object.entries({ ...s.apple, [a.date]: day }).sort((x, y) => x[0].localeCompare(y[0])).slice(-120);
      let next: HealthState = { ...s, apple: Object.fromEntries(keep) };
      if (a.v.sleep && a.v.sleep > 0) next = reducer(next, { type: 'logSleep', s: { date: a.date, bed: '', wake: '', hours: Math.round(a.v.sleep * 10) / 10 } });
      if (a.v.workout && a.v.workout > 0) {
        const rest = next.workouts.filter((w) => !(w.date === a.date && w.title === 'מאפל בריאות'));
        next = { ...next, workouts: [...rest, { id: uid(), date: a.date, title: 'מאפל בריאות', minutes: Math.round(a.v.workout), exercises: [] }] };
      }
      return next;
    }
    case 'set': return { ...s, ...a.patch };
    case 'geo': return { ...s, geo: Object.fromEntries(Object.entries({ ...s.geo, [a.key]: a.g }).slice(-200)) };
    case 'drive': {
      if (!a.hand && s.drive?.[a.key]?.hand) return s;
      return { ...s, drive: Object.fromEntries(Object.entries({ ...s.drive, [a.key]: { min: a.min, hand: a.hand } }).slice(-300)) };
    }
  }
}

const Ctx = createContext<{ h: HealthState; hd: React.Dispatch<A> } | null>(null);

export function HealthProvider({ children }: { children: React.ReactNode }) {
  const [h, hd] = useReducer(reducer, undefined, defaultHealth);
  const loaded = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw) hd({ type: 'load', s: { ...defaultHealth(), ...JSON.parse(raw) } }); })
      .catch(() => {})
      .finally(() => { loaded.current = true; });
  }, []);
  useEffect(() => { if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(h)).catch(() => {}); }, [h]);
  return <Ctx.Provider value={{ h, hd }}>{children}</Ctx.Provider>;
}

export function useHealth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useHealth outside HealthProvider');
  return c;
}

// ---- derived ----
export const daysLeft = (m: Med) => (m.stock != null && m.times.length ? Math.floor(m.stock / m.times.length) : undefined);
export function sleepHours(bed: string, wake: string) {
  const [bh, bm] = bed.split(':').map(Number), [wh, wm] = wake.split(':').map(Number);
  let d = wh * 60 + wm - (bh * 60 + bm);
  if (d <= 0) d += 1440;
  return Math.round((d / 60) * 10) / 10;
}
export function weekWorkouts(h: HealthState, today: string) {
  const d = fromKey(today);
  const sunday = addDays(today, -d.getDay());
  return h.workouts.filter((w) => w.date >= sunday && w.date <= today);
}
/** Consecutive weeks (ending last week or this one) that reached the weekly goal. */
export function weekStreak(h: HealthState, today: string) {
  let n = 0;
  const d = fromKey(today);
  let sunday = addDays(today, -d.getDay());
  const thisWeek = h.workouts.filter((w) => w.date >= sunday).length >= h.weeklyGoal;
  if (thisWeek) n++;
  for (let i = 0; i < 52; i++) {
    const end = addDays(sunday, -1);
    sunday = addDays(sunday, -7);
    if (h.workouts.filter((w) => w.date >= sunday && w.date <= end).length >= h.weeklyGoal) n++;
    else break;
  }
  return n;
}
export function checkupDue(c: Checkup, today: string) {
  if (!c.last) return { overdue: true, due: today };
  const d = fromKey(c.last);
  d.setMonth(d.getMonth() + c.everyMonths);
  const due = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { overdue: due <= today, due };
}
