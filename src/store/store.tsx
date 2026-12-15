import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { addDays } from './dates';
import { defaultState, planningDay, rollover, uid } from './logic';
import type { CalEvent, Habit, Person, State, Task } from './types';
import type { Priority, World } from '../theme';

const KEY = 'tachlit/state/v1';

type NewTask = { title: string; world: World; priority: Priority; date: string; hour?: number; minutes?: number; personName?: string };

type Action =
  | { type: 'load'; state: State }
  | { type: 'rollover'; today: string }
  | { type: 'addTask'; task: NewTask }
  | { type: 'toggleTask'; id: string }
  | { type: 'moveTask'; id: string; date: string }
  | { type: 'updateTask'; id: string; patch: Partial<Task>; personName?: string }
  | { type: 'deleteTask'; id: string }
  | { type: 'addHabit'; name: string; target: number; unit?: string }
  | { type: 'bumpHabit'; id: string; day: string; delta: number }
  | { type: 'deleteHabit'; id: string }
  | { type: 'toggleFeature'; key: string }
  | { type: 'upsertEvent'; e: Omit<CalEvent, 'id' | 'createdAt'> & { id?: string } }
  | { type: 'deleteEvent'; id: string };

function reducer(state: State, a: Action): State {
  switch (a.type) {
    case 'load':
      return a.state;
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
      const t: Task = {
        id: uid(),
        title: a.task.title.trim(),
        world: a.task.world,
        priority: a.task.priority,
        date: a.task.date,
        hour: a.task.hour,
        minutes: a.task.minutes ?? 30,
        done: false,
        postponed: 0,
        personId,
        createdAt: Date.now(),
      };
      return { ...state, tasks: [...state.tasks, t], people };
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
      return { ...state, people, tasks: state.tasks.map((t) => (t.id === a.id ? { ...t, ...patch } : t)) };
    }
    case 'deleteTask':
      return { ...state, tasks: state.tasks.filter((t) => t.id !== a.id) };
    case 'addHabit': {
      const h: Habit = { id: uid(), name: a.name.trim(), target: Math.max(1, a.target), unit: a.unit, log: {}, createdAt: Date.now() };
      return { ...state, habits: [...state.habits, h] };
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
    case 'upsertEvent': {
      const { id, ...rest } = a.e;
      if (id) return { ...state, events: state.events.map((e) => (e.id === id ? { ...e, ...rest } : e)) };
      return { ...state, events: [...state.events, { ...rest, id: uid(), createdAt: Date.now() }] };
    }
    case 'deleteEvent':
      return { ...state, events: state.events.filter((e) => e.id !== a.id) };
    case 'toggleFeature':
      return {
        ...state,
        settings: { ...state.settings, features: { ...state.settings.features, [a.key]: !state.settings.features[a.key] } },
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
            state: { ...base, ...saved, events: saved.events ?? [], settings: { ...base.settings, ...saved.settings, features: { ...base.settings.features, ...saved.settings?.features } } },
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
