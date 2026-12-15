import { addDays, dayKey } from './dates';
import type { CalEvent, State, Task } from './types';

export const defaultState = (): State => ({
  version: 1,
  tasks: [],
  habits: [],
  events: [],
  people: [],
  settings: {
    rolloverHour: 22,
    features: { rollover: true, heatStrip: true, habits: true, study: true, dev: true },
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
  if (!state.settings.features.rollover) return state;
  let changed = false;
  const tasks = state.tasks.map((t) => {
    if (!t.done && t.date < today) {
      changed = true;
      return { ...t, date: today, postponed: t.postponed + 1, hour: undefined };
    }
    return t;
  });
  if (!changed && state.lastRollover === today) return state;
  return { ...state, tasks, lastRollover: today };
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
