import AsyncStorage from '../platform/secure';
import { learnFrom } from './router';
import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { addDays } from './dates';
import { timeInTitle } from './spokenTime';
import { defaultState, generateRoutines, planningDay, PRESETS, rollover, uid } from './logic';
import type { CalEvent, DaySummary, Habit, Person, Project, Renewal, Routine, Settings, State, Task } from './types';
import type { Priority, World } from '../theme';

const KEY = 'tachlit/state/v1';
/** Features that are on unless switched off (added after people already had saved settings). */
export const ON_BY_DEFAULT = ['morning', 'biz', 'gcal'];

export type NewTask = { remindBefore?: number; place?: string; biz?: import('./types').BizId; inbox?: boolean; hard?: boolean; steps?: Task['steps']; title: string; world: World; priority: Priority; date: string; hour?: number; minute?: number; minutes?: number; personName?: string; projectId?: string; loop?: Task['loop']; courseId?: string; auto?: boolean };

type Action =
  | { type: 'load'; state: State }
  | { type: 'rollover'; today: string }
  | { type: 'addTask'; task: NewTask }
  | { type: 'replaceAutoStudy'; from: string; tasks: NewTask[] }
  | { type: 'toggleTask'; id: string }
  | { type: 'moveTask'; id: string; date: string }
  | { type: 'updateTask'; id: string; patch: Partial<Task>; personName?: string }
  | { type: 'deleteTask'; id: string }
  | { type: 'addHabit'; name: string; target: number; unit?: string }
  | { type: 'addHabits'; habits: (Omit<Habit, 'id' | 'log' | 'createdAt'>)[] }
  | { type: 'bumpHabit'; id: string; day: string; delta: number }
  | { type: 'deleteHabit'; id: string }
  | { type: 'patchHabit'; id: string; patch: Partial<Habit> }
  | { type: 'toggleStep'; id: string; i: number }
  | { type: 'upsertRoutine'; r: Omit<Routine, 'id' | 'createdAt'> & { id?: string }; today: string }
  | { type: 'deleteRoutine'; id: string }
  | { type: 'saveWeekPlan'; week: string; goals: { t: string; done: boolean }[] }
  | { type: 'learn'; title: string; world: string }
  | { type: 'upsertRenewal'; r: Omit<Renewal, 'id' | 'createdAt'> & { id?: string } }
  | { type: 'deleteRenewal'; id: string }
  | { type: 'patchSettings'; patch: Partial<Settings> }
  | { type: 'setShifts'; dates: string[]; shift?: { name: string; start: number; end: number } }
  | { type: 'toggleFeature'; key: string }
  | { type: 'upsertEvent'; e: Omit<CalEvent, 'id' | 'createdAt'> & { id?: string } }
  | { type: 'deleteEvent'; id: string }
  | { type: 'replaceGcal'; from: string; events: Omit<CalEvent, 'id' | 'createdAt'>[]; patch?: Partial<Settings> }
  | { type: 'upsertProject'; p: Omit<Project, 'id' | 'createdAt'> & { id?: string } }
  | { type: 'deleteProject'; id: string }
  | { type: 'upsertPerson'; p: Partial<Person> & { name: string } }
  | { type: 'deletePerson'; id: string }
  | { type: 'touchPerson'; id: string; date: string }
  | { type: 'saveSummary'; s: DaySummary }
  | { type: 'applyPreset'; preset: 'simple' | 'balanced' | 'all' }
  | { type: 'finishOnboarding'; preset: 'simple' | 'balanced' | 'all'; sources: Record<string, boolean> };

/** A time left inside a task's name goes to its time field. */
function fixTitleTime(t: Task): Task {
  const fx = timeInTitle(t.title);
  return fx.hour === undefined ? t : { ...t, title: fx.title, hour: fx.hour, minute: fx.minute || undefined };
}

function reducer(state: State, a: Action): State {
  switch (a.type) {
    case 'load':
      // Older saves could keep a typed time inside the title ("אוניברסיטת בר אילן 08:45"): move it to the time field.
      return { ...a.state, tasks: (a.state.tasks ?? []).map(fixTitleTime) };
    case 'rollover':
      return rollover(state, a.today);
    case 'addTask': {
      let people = state.people;
      let personId: string | undefined;
      const name = a.task.personName?.trim();
      if (name) {
        const existing = people.find((p) => p.name === name);
        if (existing) personId = existing.id;
        else {
          const p: Person = { id: uid(), name, createdAt: Date.now() };
          people = [...people, p];
          personId = p.id;
        }
      }
      const fx = timeInTitle(a.task.title.trim());
      const at = fx.hour !== undefined ? { hour: fx.hour, minute: fx.minute } : { hour: a.task.hour, minute: a.task.minute };
      const t: Task = {
        id: uid(),
        title: fx.title,
        world: a.task.world,
        priority: a.task.priority,
        date: a.task.date,
        hour: at.hour,
        minute: at.hour !== undefined && at.minute ? at.minute : undefined,
        minutes: a.task.minutes ?? 30,
        place: a.task.place?.trim() || undefined,
        remindBefore: a.task.remindBefore,
        done: false,
        postponed: 0,
        personId,
        projectId: a.task.projectId,
        loop: a.task.loop,
        courseId: a.task.courseId,
        auto: a.task.auto,
        hard: a.task.hard,
        steps: a.task.steps,
        inbox: a.task.inbox || undefined,
        biz: a.task.biz,
        createdAt: Date.now(),
      };
      return { ...state, tasks: [...state.tasks, t], people };
    }
    case 'replaceAutoStudy': {
      const kept = state.tasks.filter((t) => !(t.auto && !t.done && t.date >= a.from));
      const added: Task[] = a.tasks.map((n) => ({
        id: uid(), title: n.title, world: n.world, priority: n.priority, date: n.date, hour: n.hour, minutes: n.minutes ?? 45,
        done: false, postponed: 0, courseId: n.courseId, auto: true, createdAt: Date.now(),
      }));
      return { ...state, tasks: [...kept, ...added] };
    }
    case 'toggleTask':
      return {
        ...state,
        tasks: state.tasks.map((t) => (t.id === a.id ? { ...t, done: !t.done, doneAt: t.done ? undefined : Date.now() } : t)),
      };
    case 'moveTask':
      return {
        ...state,
        tasks: state.tasks.map((t) =>
          t.id === a.id ? { ...t, date: a.date, hour: undefined, postponed: a.date > t.date ? t.postponed + 1 : t.postponed } : t,
        ),
      };
    case 'updateTask': {
      let people = state.people;
      const patch = { ...a.patch };
      if (patch.title !== undefined) {
        // A time typed into the name while editing goes to the time field, not the name.
        const fx = timeInTitle(patch.title);
        if (fx.hour !== undefined) { patch.title = fx.title; patch.hour = fx.hour; patch.minute = fx.minute || undefined; }
      }
      if (a.personName !== undefined) {
        const name = a.personName.trim();
        if (!name) patch.personId = undefined;
        else {
          let p = people.find((x) => x.name === name);
          if (!p) {
            p = { id: uid(), name, createdAt: Date.now() };
            people = [...people, p];
          }
          patch.personId = p.id;
        }
      }
      const before = state.tasks.find((t) => t.id === a.id);
      const learned = before && patch.world && patch.world !== before.world ? learnFrom(state.learned ?? {}, before.title, patch.world) : state.learned;
      return { ...state, people, learned, tasks: state.tasks.map((t) => (t.id === a.id ? { ...t, ...patch } : t)) };
    }
    case 'deleteTask':
      return { ...state, tasks: state.tasks.filter((t) => t.id !== a.id) };
    case 'addHabit': {
      const h: Habit = { id: uid(), name: a.name.trim(), target: Math.max(1, a.target), unit: a.unit, log: {}, createdAt: Date.now() };
      return { ...state, habits: [...state.habits, h] };
    }
    case 'addHabits': {
      const now = Date.now();
      const added: Habit[] = a.habits.map((h) => ({ ...h, name: h.name.trim(), target: Math.max(1, h.target), id: uid(), log: {}, createdAt: now }));
      return { ...state, habits: [...state.habits, ...added] };
    }
    case 'bumpHabit':
      return {
        ...state,
        habits: state.habits.map((h) => {
          if (h.id !== a.id) return h;
          const cur = h.log[a.day] ?? 0;
          // Tapping a full ring starts it over, so a mis-tap can be undone without a menu.
          const next = cur + a.delta > h.target ? 0 : Math.max(0, cur + a.delta);
          return { ...h, log: { ...h.log, [a.day]: next } };
        }),
      };
    case 'deleteHabit':
      return { ...state, habits: state.habits.filter((h) => h.id !== a.id) };
    case 'patchHabit':
      return { ...state, habits: state.habits.map((h) => (h.id === a.id ? { ...h, ...a.patch } : h)) };
    case 'toggleStep':
      return {
        ...state,
        tasks: state.tasks.map((t) => {
          if (t.id !== a.id || !t.steps) return t;
          const steps = t.steps.map((x, i) => (i === a.i ? { ...x, done: !x.done } : x));
          const all = steps.every((x) => x.done);
          return { ...t, steps, done: all, doneAt: all ? Date.now() : undefined };
        }),
      };
    case 'saveWeekPlan': {
      const rest = (state.weekPlans ?? []).filter((w) => w.week !== a.week).slice(-11);
      return { ...state, weekPlans: [...rest, { week: a.week, goals: a.goals, doneAt: Date.now() }] };
    }
    case 'learn':
      return { ...state, learned: learnFrom(state.learned ?? {}, a.title, a.world) };
    case 'upsertRoutine': {
      const { id, ...rest } = a.r;
      const routines = state.routines ?? [];
      const next = id ? routines.map((r) => (r.id === id ? { ...r, ...rest } : r)) : [...routines, { ...rest, id: uid(), createdAt: Date.now() }];
      return generateRoutines({ ...state, routines: next }, a.today);
    }
    case 'deleteRoutine':
      return { ...state, routines: (state.routines ?? []).filter((r) => r.id !== a.id), tasks: state.tasks.filter((t) => t.routineId !== a.id || t.done) };
    case 'upsertRenewal': {
      const { id, ...rest } = a.r;
      const list = state.renewals ?? [];
      return { ...state, renewals: id ? list.map((r) => (r.id === id ? { ...r, ...rest } : r)) : [...list, { ...rest, id: uid(), createdAt: Date.now() }] };
    }
    case 'deleteRenewal':
      return { ...state, renewals: (state.renewals ?? []).filter((r) => r.id !== a.id) };
    case 'patchSettings':
      return { ...state, settings: { ...state.settings, ...a.patch } };
    case 'setShifts': {
      const events = state.events.filter((e) => !(e.kind === 'shift' && a.dates.includes(e.date)));
      if (!a.shift) return { ...state, events };
      const sh = a.shift;
      return { ...state, events: [...events, ...a.dates.map((date) => ({ id: uid(), title: `משמרת ${sh.name}`, date, hour: sh.start, minute: 0, minutes: (sh.end - sh.start) * 60, kind: 'shift' as const, createdAt: Date.now() }))] };
    }
    case 'replaceGcal': {
      // Keep ids stable per Google event so open sheets and lists don't jump.
      const old = new Map(state.events.filter((e) => e.gid).map((e) => [e.gid!, e]));
      const mine = state.events.filter((e) => !e.gid || e.date < a.from);
      const now = Date.now();
      const incoming = a.events.map((e) => ({ ...e, id: old.get(e.gid!)?.id ?? uid(), createdAt: old.get(e.gid!)?.createdAt ?? now }));
      return { ...state, events: [...mine, ...incoming], settings: a.patch ? { ...state.settings, ...a.patch } : state.settings };
    }
    case 'upsertEvent': {
      const { id, ...rest } = a.e;
      if (id) return { ...state, events: state.events.map((e) => (e.id === id ? { ...e, ...rest } : e)) };
      return { ...state, events: [...state.events, { ...rest, id: uid(), createdAt: Date.now() }] };
    }
    case 'upsertProject': {
      const { id, ...rest } = a.p;
      if (id) return { ...state, projects: state.projects.map((p) => (p.id === id ? { ...p, ...rest } : p)) };
      return { ...state, projects: [...state.projects, { ...rest, id: uid(), createdAt: Date.now() }] };
    }
    case 'deleteProject':
      return { ...state, projects: state.projects.filter((p) => p.id !== a.id), tasks: state.tasks.map((t) => (t.projectId === a.id ? { ...t, projectId: undefined } : t)) };
    case 'upsertPerson': {
      if (a.p.id) return { ...state, people: state.people.map((p) => (p.id === a.p.id ? { ...p, ...a.p } : p)) };
      return { ...state, people: [...state.people, { ...a.p, id: uid(), createdAt: Date.now() }] };
    }
    case 'deletePerson':
      return { ...state, people: state.people.filter((p) => p.id !== a.id), tasks: state.tasks.map((t) => (t.personId === a.id ? { ...t, personId: undefined } : t)) };
    case 'touchPerson':
      return { ...state, people: state.people.map((p) => (p.id === a.id ? { ...p, lastContact: a.date, contacts: Array.from(new Set([...(p.contacts ?? []), a.date])).slice(-120) } : p)) };
    case 'saveSummary':
      return { ...state, summaries: [...state.summaries.filter((x) => x.date !== a.s.date), a.s] };
    case 'applyPreset':
      return { ...state, preset: a.preset, settings: { ...state.settings, features: { ...PRESETS[a.preset], ai: !!state.settings.features.ai } } };
    case 'finishOnboarding':
      return { ...state, onboarded: true, preset: a.preset, sources: a.sources, settings: { ...state.settings, features: { ...PRESETS[a.preset], ai: !!state.settings.features.ai } } };
    case 'deleteEvent':
      return { ...state, events: state.events.filter((e) => e.id !== a.id) };
    case 'toggleFeature':
      return {
        ...state,
        settings: { ...state.settings, features: { ...state.settings.features, [a.key]: !(ON_BY_DEFAULT.includes(a.key) ? state.settings.features[a.key] !== false : state.settings.features[a.key]) } },
      };
  }
}

type Ctx = {
  state: State;
  ready: boolean;
  today: string;
  tomorrow: string;
  dispatch: React.Dispatch<Action>;
};

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, defaultState);
  const [ready, setReady] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const loaded = useRef(false);

  const today = planningDay(now, state.settings.rolloverHour);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          const saved = JSON.parse(raw) as State;
          const base = defaultState();
          dispatch({
            type: 'load',
            state: { ...base, ...saved, events: saved.events ?? [], projects: saved.projects ?? [], summaries: saved.summaries ?? [], settings: { ...base.settings, ...saved.settings, features: { ...base.settings.features, ...saved.settings?.features } } },
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        loaded.current = true;
        setReady(true);
      });
  }, []);

  // Clock tick: keeps the time chip fresh and lets rollover happen while the app stays open.
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (ready) dispatch({ type: 'rollover', today });
  }, [ready, today]);

  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  const value = useMemo(() => ({ state, ready, today, tomorrow: addDays(today, 1), dispatch }), [state, ready, today]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore outside StoreProvider');
  return ctx;
}
