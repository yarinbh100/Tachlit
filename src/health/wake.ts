import { addDays, dayKey, fromKey } from '../store/dates';
import type { State } from '../store/types';
import type { Geo, HealthState, Wake } from './store';

export const DEFAULT_WAKE: Wake = { on: false, hour: 6, minute: 45, days: [0, 1, 2, 3, 4] };
const pad = (n: number) => String(n).padStart(2, '0');
export const hm = (min: number) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
/** Minutes before leaving to get out of the door. */
export const LEAVE_BUFFER = 5;
/** Time to fall asleep, added before the sleep goal. */
export const FALL_ASLEEP = 15;

/** Next time the alarm rings, from `now`. */
export function nextWake(w: Wake, now = new Date()): Date | undefined {
  if (!w.on || !w.days.length) return undefined;
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, w.hour, w.minute);
    if (d > now && w.days.includes(d.getDay())) return d;
  }
  return undefined;
}

/** When to be in bed for the sleep goal before the next alarm. */
export function bedtimeFor(wakeAt: Date, goalHours: number) {
  return new Date(wakeAt.getTime() - (goalHours * 60 + FALL_ASLEEP) * 60e3);
}

export type Stop = { id: string; title: string; place: string; start?: number; end?: number; geo?: Geo | null };
export type Leg = { from?: Geo; to?: Geo | null; key?: string; min?: number; hand?: boolean; leave?: number; arrive?: number; stop: Stop | 'home' };

export const placeKey = (p: string) => p.trim().replace(/\s+/g, ' ');
export const legKey = (a: Geo, b: Geo) => `${a.lat.toFixed(4)},${a.lon.toFixed(4)}>${b.lat.toFixed(4)},${b.lon.toFixed(4)}`;

/** The day's stops that have a place: events and timed tasks in order, then untimed errands on the way home. */
export function dayStops(s: State, h: HealthState, date: string): Stop[] {
  const ev = s.events.filter((e) => e.date === date && e.place?.trim())
    .map((e) => ({ id: e.id, title: e.title, place: e.place!, start: e.hour * 60 + e.minute, end: e.hour * 60 + e.minute + (e.minutes || 60) }));
  const timed = s.tasks.filter((t) => t.date === date && !t.done && !t.inbox && t.place?.trim() && t.hour != null)
    .map((t) => ({ id: t.id, title: t.title, place: t.place!, start: t.hour! * 60 + (t.minute ?? 0), end: t.hour! * 60 + (t.minute ?? 0) + (t.minutes || 20) }));
  const loose = s.tasks.filter((t) => t.date === date && !t.done && !t.inbox && t.place?.trim() && t.hour == null)
    .map((t) => ({ id: t.id, title: t.title, place: t.place! }));
  return [...[...ev, ...timed].sort((a, b) => a.start - b.start), ...loose].map((x) => ({ ...x, geo: h.geo?.[placeKey(x.place)] }));
}

/** Home → each stop → home, with driving minutes where known and when to leave for each timed stop. */
export function dayRoute(s: State, h: HealthState, date: string): Leg[] {
  const stops = dayStops(s, h, date);
  if (!stops.length) return [];
  const legs: Leg[] = [];
  let from = h.home;
  let free: number | undefined;
  for (const st of [...stops, 'home' as const]) {
    const to = st === 'home' ? h.home : st.geo ?? undefined;
    const key = from && to ? legKey(from, to) : undefined;
    const d = key ? h.drive?.[key] : undefined;
    const leg: Leg = { from, to: st === 'home' ? h.home : st.geo, key, min: d?.min, hand: d?.hand, stop: st };
    if (st !== 'home' && st.start != null && d) { leg.arrive = st.start; leg.leave = st.start - d.min - LEAVE_BUFFER; }
    else if (free != null && d) { leg.leave = free; leg.arrive = free + d.min; }
    legs.push(leg);
    free = st === 'home' ? undefined : st.end ?? (leg.arrive != null ? leg.arrive + 20 : free);
    if (to) from = to;
  }
  return legs;
}

/** The first leave time of the day (leaving home), if it can be worked out. */
export const firstLeave = (legs: Leg[]) => legs[0]?.leave;

/** Morning on the sleep screen: from the alarm until an hour after leaving (or 11:00). */
export function isMorning(now: Date, w: Wake | undefined, leave?: number) {
  const m = now.getHours() * 60 + now.getMinutes();
  const from = w ? w.hour * 60 + w.minute - 30 : 5 * 60;
  const to = leave != null ? leave + 60 : 11 * 60;
  return m >= Math.min(from, 6 * 60) && m < Math.max(to, from + 60);
}

/** The day the screen plans for: today in the morning, else tomorrow. */
export const planDate = (now: Date, morning: boolean) => (morning ? dayKey(now) : addDays(dayKey(now), 1));

// ---- outside services (free, no key) ----

/** Address text → point, inside Israel. OpenStreetMap search. */
export async function findPlace(q: string, near?: Geo): Promise<Geo | null> {
  const box = near ? `&viewbox=${near.lon - 0.6},${near.lat + 0.6},${near.lon + 0.6},${near.lat - 0.6}` : '';
  const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=il&accept-language=he${box}&q=${encodeURIComponent(q)}`);
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  return j[0] ? { lat: +j[0].lat, lon: +j[0].lon } : null;
}

/** Driving minutes, rounded up to 5. A plain road estimate (no live traffic), with a margin for traffic. */
export async function driveMinutes(a: Geo, b: Geo): Promise<number> {
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`);
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  const sec = j.routes?.[0]?.duration;
  if (sec == null) throw new Error('no route');
  return Math.max(5, Math.ceil((sec / 60) * 1.25 / 5) * 5);
}

export const wazeUrl = (g: Geo | null | undefined, place: string) =>
  g ? `https://waze.com/ul?ll=${g.lat},${g.lon}&navigate=yes` : `https://waze.com/ul?q=${encodeURIComponent(place)}&navigate=yes`;

/** The shortcut that sets the alarm in the Clock app. */
export const CLOCK_SHORTCUT = 'Tachlit שעון';
export const clockUrl = (w: Wake) => `shortcuts://run-shortcut?name=${encodeURIComponent(CLOCK_SHORTCUT)}&input=text&text=${encodeURIComponent(`${pad(w.hour)}:${pad(w.minute)}`)}`;

/** Push reminders for the next 7 days: time to go to bed, and 10 minutes before leaving home. */
export function wakeItems(s: State, h: HealthState, now = new Date()) {
  const out: { at: string; title: string; body: string; tag: string }[] = [];
  const w = h.wake;
  const until = now.getTime() + 7 * 864e5;
  const add = (d: Date, title: string, body: string, tag: string) => { if (d > now && d.getTime() < until) out.push({ at: d.toISOString(), title, body, tag }); };
  for (let i = 0; i < 8; i++) {
    const date = addDays(dayKey(now), i);
    const day = fromKey(date);
    if (w?.on && w.days.includes(day.getDay())) {
      const wakeAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), w.hour, w.minute);
      const bed = bedtimeFor(wakeAt, h.sleepGoal);
      add(new Date(bed.getTime() - 30 * 60e3), 'עוד חצי שעה לישון', `כדי לישון ${h.sleepGoal} שעות עד ההשכמה ב-${hm(w.hour * 60 + w.minute)}`, `bed-${date}`);
    }
    const legs = dayRoute(s, h, date);
    const first = legs[0];
    if (first?.leave != null && first.stop !== 'home') {
      const leave = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, first.leave);
      add(new Date(leave.getTime() - 10 * 60e3), 'עוד 10 דקות יוצאים', `ל${first.stop.title}, ב-${hm(first.leave)} · ${first.min} דק׳ נסיעה`, `leave-${date}`);
    }
  }
  return out;
}
