// Two businesses next to private life: Juice Lab and Tomer Landau. Kept apart from the private screens.
import { addDays, fromKey, weekOf } from '../store/dates';
import type { BizId, Person, State, Task } from '../store/types';

export const BIZ: Record<BizId, { name: string; color: string; page: string; wallet: 'juicelab' | 'tomer' }> = {
  jl: { name: 'Juice Lab', color: '#16794A', page: '#EEF7F1', wallet: 'juicelab' },
  tl: { name: 'תומר לנדאו', color: '#2F6FDB', page: '#EEF2FB', wallet: 'tomer' },
};
export const BIZ_IDS: BizId[] = ['jl', 'tl'];

const WORDS: Record<BizId, RegExp> = {
  jl: /(juice ?lab|ג['׳]וס ?לאב|ג׳וס|מכונ(ה|ות|ת)|תפוזים|סחיטה)/i,
  tl: /(תומר לנדאו|לנדאו|landau)/i,
};

/** Which business a task belongs to: set by hand, from its project, or from its words. */
export function bizOf(t: Task, state: State): BizId | undefined {
  if (t.biz) return t.biz;
  const p = t.projectId ? state.projects.find((x) => x.id === t.projectId) : undefined;
  if (p?.biz) return p.biz;
  for (const id of BIZ_IDS) if (WORDS[id].test(t.title)) return id;
  return undefined;
}

/** After the quiet hour and on Saturday, business stays off the private screens and reminders. */
export function bizQuietNow(state: State, at: Date) {
  const q = state.settings.biz?.quietFrom;
  const from = q === undefined ? 20 : q;
  if (from === null) return false;
  return at.getDay() === 6 || at.getHours() >= from || at.getHours() < 6;
}

/** Hide this business task right now? Urgent and hard ones still show. */
export function bizHidden(t: Task, state: State, at: Date) {
  if (t.done || t.hard || t.priority >= 2) return false;
  return !!bizOf(t, state) && bizQuietNow(state, at);
}

/** Hours given to a business this week, from done tasks. */
export function bizHours(state: State, id: BizId, today: string) {
  const w = weekOf(today);
  const min = state.tasks.filter((t) => t.done && t.date >= w[0] && t.date <= today && bizOf(t, state) === id).reduce((a, t) => a + t.minutes, 0);
  return min / 60;
}

export const bizClients = (state: State, id: BizId): Person[] => state.people.filter((p) => p.biz === id);

/** Days since last contact with a client (from the contact log). */
export function silentDays(p: Person, today: string) {
  const last = p.lastContact ?? (p.contacts ?? []).slice(-1)[0];
  if (!last) return Infinity;
  return Math.round((fromKey(today).getTime() - fromKey(last).getTime()) / 864e5);
}

/** Estimated share left in a machine, by days since its last visit and the usual gap. */
export function machineLeft(lastService: string | undefined, everyDays: number, today: string) {
  if (!lastService) return undefined;
  const d = Math.round((fromKey(today).getTime() - fromKey(lastService).getTime()) / 864e5);
  return Math.max(0, Math.min(1, 1 - d / Math.max(1, everyDays)));
}

export const nextVisit = (lastService: string | undefined, everyDays: number, today: string) => (lastService ? addDays(lastService, everyDays) : today);
