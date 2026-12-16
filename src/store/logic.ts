import { addDays, dayKey } from './dates';
import type { CalEvent, State, Task } from './types';

export const defaultState = (): State => ({
  version: 1,
  tasks: [],
  habits: [],
  events: [],
  people: [],
  projects: [],
  summaries: [],
  settings: {
    rolloverHour: 22,
    features: { rollover: true, heatStrip: true, habits: true, study: true, dev: true, projects: true, people: true, money: true, summary: true, health: true, ai: false, tips: true, renewals: true },
  },
});

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/**
 * The "effective today": after the rollover hour, today's leftovers already belong to tomorrow,
 * so the planning day advances.
 */
export function planningDay(now: Date, rolloverHour: number): string {
  const key = dayKey(now);
  return now.getHours() >= rolloverHour ? addDays(key, 1) : key;
}

/** Moves every unfinished task dated before `today` to `today`, counting each move as a postponement. */
export function rollover(state: State, today: string): State {
  if (!state.settings.features.rollover) return generateRoutines(state, today);
  let changed = false;
  const tasks = state.tasks.map((t) => {
    if (!t.done && !t.inbox && t.date && t.date < today) {
      changed = true;
      // Weekly routine tasks don't pile up (tomorrow brings its own copy); monthly ones roll like any task.
      if (t.routineId && !state.routines?.find((r) => r.id === t.routineId)?.monthDay) return { ...t, date: '', postponed: -1 };
      return { ...t, date: today, postponed: t.postponed + 1, hour: undefined, priority: t.hard ? 2 : t.priority };
    }
    return t;
  });
  if (!changed && state.lastRollover === today) return generateRoutines(state, today);
  return generateRoutines({ ...state, tasks: tasks.filter((t) => t.postponed !== -1), lastRollover: today }, today);
}

/** Sort for lists: open before done, higher priority first, then fewer postponements last, then oldest. */
export function sortTasks(a: Task, b: Task): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (a.priority !== b.priority) return b.priority - a.priority;
  if ((a.hour ?? 99) !== (b.hour ?? 99)) return (a.hour ?? 99) - (b.hour ?? 99);
  return a.createdAt - b.createdAt;
}

/** Load for the day: planned open minutes against the free hours left until 22:00. */
export function dayLoad(tasks: Task[], now: Date, isToday: boolean, events: CalEvent[] = []): number {
  const nowH = now.getHours() + now.getMinutes() / 60;
  const ev = events.filter((e) => !isToday || e.hour + e.minutes / 60 > nowH).reduce((s, e) => s + e.minutes, 0);
  const open = tasks.filter((t) => !t.done).reduce((s, t) => s + t.minutes, 0) + ev;
  const endHour = 22;
  const startHour = isToday ? Math.max(8, now.getHours() + now.getMinutes() / 60) : 8;
  const freeMinutes = Math.max(60, (endHour - startHour) * 60);
  return Math.min(100, Math.round((open / freeMinutes) * 100));
}

/** Minutes per hour slot (7..23) from tasks that have a start hour. */
export function heatByHour(tasks: Task[], events: CalEvent[] = []): number[] {
  const slots = Array.from({ length: 17 }, () => 0);
  for (const e of events) {
    let left = e.minutes;
    let h = e.hour;
    let first = 60 - e.minute;
    while (left > 0 && h <= 23) {
      const i = h - 7;
      const take = Math.min(first, left);
      if (i >= 0 && i < slots.length) slots[i] += take;
      left -= take;
      first = 60;
      h += 1;
    }
  }
  for (const t of tasks) {
    if (t.done || t.hour === undefined) continue;
    let left = t.minutes;
    let h = t.hour;
    while (left > 0 && h <= 23) {
      const i = h - 7;
      if (i >= 0 && i < slots.length) slots[i] += Math.min(60, left);
      left -= 60;
      h += 1;
    }
  }
  return slots;
}

export function nextTask(tasks: Task[]): Task | undefined {
  return [...tasks].filter((t) => !t.done).sort(sortTasks)[0];
}

export const PRESETS: Record<'simple' | 'balanced' | 'all', Record<string, boolean>> = {
  simple: { rollover: true, heatStrip: false, habits: true, study: false, dev: false, projects: false, people: false, money: false, summary: false, health: false, tips: false, renewals: false },
  balanced: { rollover: true, heatStrip: true, habits: true, study: true, dev: true, projects: true, people: true, money: true, summary: true, health: true, tips: true, renewals: true },
  all: { rollover: true, heatStrip: true, habits: true, study: true, dev: true, projects: true, people: true, money: true, summary: true, health: true, tips: true, renewals: true },
};

/** Project health light: red = stuck (no activity 7+ days with open tasks, or past deadline);
 *  yellow = behind (progress lags time elapsed toward deadline by 20+ points); green otherwise. */
export function projectHealth(p: import('./types').Project, tasks: Task[], today: string) {
  const mine = tasks.filter((t) => t.projectId === p.id);
  const done = mine.filter((t) => t.done).length;
  const progress = mine.length ? Math.round((done / mine.length) * 100) : 0;
  const lastActivity = Math.max(p.createdAt, ...mine.map((t) => t.doneAt ?? t.createdAt));
  const idleDays = Math.floor((Date.now() - lastActivity) / 864e5);
  const open = mine.filter((t) => !t.done);
  const next = [...open].sort(sortTasks)[0];
  let light: 'green' | 'yellow' | 'red' = 'green';
  let reason = 'בקצב';
  if (p.status === 'done') return { progress: 100, light, reason: 'הושלם', next, idleDays, total: mine.length, done };
  if (p.status === 'paused') return { progress, light: 'yellow' as const, reason: 'מוקפא', next, idleDays, total: mine.length, done };
  if (p.deadline && p.deadline < today && progress < 100) { light = 'red'; reason = 'עבר הדדליין'; }
  else if (open.length && idleDays >= 7) { light = 'red'; reason = `תקוע ${idleDays} ימים`; }
  else if (p.deadline) {
    const total = (new Date(p.deadline).getTime() - p.createdAt) / 864e5;
    const elapsed = (Date.now() - p.createdAt) / 864e5;
    const expected = total > 0 ? Math.min(100, (elapsed / total) * 100) : 100;
    if (expected - progress >= 20) { light = 'yellow'; reason = 'מאחר'; }
  }
  if (!mine.length) { light = 'yellow'; reason = 'אין משימות'; }
  return { progress, light, reason, next, idleDays, total: mine.length, done };
}

/** Free windows of 1h+ between `from` and 22:00, from the hourly slots (07..23). */
export function freeWindows(slots: number[], from: number): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let start: number | undefined;
  for (let h = Math.max(7, Math.ceil(from)); h <= 22; h++) {
    const free = h < 22 && (slots[h - 7] ?? 0) === 0;
    if (free && start === undefined) start = h;
    if (!free && start !== undefined) {
      if (h - start >= 1) out.push({ start, end: h });
      start = undefined;
    }
  }
  return out;
}

/** Minutes until the next event today (for "I have 15 minutes"), capped at 120. */
export function minutesUntilNext(events: CalEvent[], now: Date): number {
  const n = now.getHours() * 60 + now.getMinutes();
  const next = events.map((e) => e.hour * 60 + e.minute).filter((m) => m > n).sort((a, b) => a - b)[0];
  return Math.min(120, next !== undefined ? next - n : 120);
}

/** Does the routine run on this day? */
export function routineOn(r: import('./types').Routine, key: string): boolean {
  const d = new Date(key + 'T12:00:00');
  if (r.monthDay) {
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return d.getDate() === Math.min(r.monthDay, last);
  }
  if (!r.days.includes(d.getDay())) return false;
  if (r.every === 1) return true;
  const weeks = Math.floor((d.getTime() - new Date(r.anchor + 'T12:00:00').getTime()) / (7 * 864e5));
  return ((weeks % 2) + 2) % 2 === 0;
}

/** Creates today's task for every routine due today, once. */
export function generateRoutines(state: State, today: string): State {
  const rs = state.routines ?? [];
  const add: Task[] = [];
  for (const r of rs) {
    if (r.monthDay) {
      // Monthly: due from its day until done; a missed day still creates it (once per month).
      const d = new Date(today + 'T12:00:00');
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      if (d.getDate() < Math.min(r.monthDay, last)) continue;
      const month = today.slice(0, 7);
      if (state.tasks.some((t) => t.routineId === r.id && (t.date.startsWith(month) || (!t.done && t.date)))) continue;
      // Created after this month's day: start next month.
      if (r.anchor.slice(0, 7) === month && Number(r.anchor.slice(8)) > Math.min(r.monthDay, last)) continue;
    } else if (!routineOn(r, today)) continue;
    if (state.tasks.some((t) => t.routineId === r.id && t.date === today)) continue;
    add.push({
      id: uid(), title: r.name, world: r.world, priority: 0, date: today, hour: r.hour, minutes: r.minutes,
      done: false, postponed: 0, routineId: r.id, steps: r.steps.map((t) => ({ t, done: false })), createdAt: Date.now(),
    });
  }
  return add.length ? { ...state, tasks: [...state.tasks, ...add] } : state;
}

/** Open tasks and planned minutes per day, for the weekly load map and the load check. */
export function loadByDay(state: State, days: string[]) {
  return days.map((k) => {
    const tasks = state.tasks.filter((t) => t.date === k && !t.done);
    const evMin = state.events.filter((e) => e.date === k).reduce((s, e) => s + e.minutes, 0);
    const min = tasks.reduce((s, t) => s + t.minutes, 0) + evMin;
    return { key: k, count: tasks.length, min, pct: Math.min(100, Math.round((min / (14 * 60)) * 100)) };
  });
}

/** Weekly streak-aware habit progress: for perWeek habits, days done this week (Sunday-first). */
export function habitWeek(h: import('./types').Habit, today: string) {
  const d = new Date(today + 'T12:00:00');
  const sunday = new Date(d);
  sunday.setDate(d.getDate() - d.getDay());
  let done = 0;
  for (let i = 0; i < 7; i++) {
    const x = new Date(sunday);
    x.setDate(sunday.getDate() + i);
    const k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if ((h.log[k] ?? 0) >= h.target) done++;
  }
  return done;
}

/** A habit counts as done on a day when it hit its target, or the streak was frozen that day. */
export function habitOk(h: import('./types').Habit, k: string) {
  return (h.log[k] ?? 0) >= h.target || (h.freezes ?? []).includes(k);
}

/** Whether a fixed-days habit is scheduled on this day (always true for other habits). */
export function habitScheduled(h: import('./types').Habit, k: string) {
  if (!h.days || !h.days.length) return true;
  return h.days.includes(new Date(k + 'T12:00:00').getDay());
}

/** Whether a habit is on the list for a given day. Daily habits always; fixed-days habits on their
 *  days (or a day they were done anyway); a few-times-a-week habit only on a day it was done,
 *  or (today) while the week's goal is still open. */
export function habitDue(h: import('./types').Habit, k: string, today: string) {
  if (h.createdAt) {
    const c = new Date(h.createdAt);
    const ck = `${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, '0')}-${String(c.getDate()).padStart(2, '0')}`;
    if (ck > k) return false;
  }
  if (h.days?.length) return habitScheduled(h, k) || habitOk(h, k);
  if (!h.perWeek) return true;
  return habitOk(h, k) || (k === today && habitWeek(h, today) < h.perWeek);
}

const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DAY_LETTERS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];

/** Short label for fixed weekdays: "כל יום שישי", "ימי חול", "ב׳, ד׳, ו׳". */
export function daysLabel(days: number[]) {
  const d = [...days].sort();
  if (d.length === 7) return 'כל יום';
  if (d.length === 1) return `כל יום ${DAY_NAMES[d[0]]}`;
  if (d.join() === '0,1,2,3,4') return 'ימי חול (א׳–ה׳)';
  if (d.join() === '5,6') return 'סופי שבוע';
  return d.map((x) => DAY_LETTERS[x]).join(', ');
}

/** Short label for how often a habit repeats. */
export function freqLabel(perWeek?: number, days?: number[]) {
  if (days?.length) return daysLabel(days);
  if (!perWeek) return 'כל יום';
  if (perWeek === 1) return 'פעם בשבוע';
  if (perWeek === 2) return 'פעמיים בשבוע';
  return `${perWeek} בשבוע`;
}
