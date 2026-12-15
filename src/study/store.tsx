import AsyncStorage from '../platform/secure';
import React, { createContext, useContext, useEffect, useReducer, useRef } from 'react';
import { uid } from '../store/logic';
import { COURSE_COLORS, defaultStudy, Imported } from './logic';
import type { Course, Exam, Session, StudyState, Topic } from './types';

const KEY = 'tachlit/study/v1';

type A =
  | { type: 'load'; s: StudyState }
  | { type: 'upsertCourse'; c: Partial<Course> & { name: string } }
  | { type: 'delCourse'; id: string }
  | { type: 'upsertExam'; e: Omit<Exam, 'id'> & { id?: string } }
  | { type: 'delExam'; id: string }
  | { type: 'upsertTopic'; t: Omit<Topic, 'id'> & { id?: string } }
  | { type: 'delTopic'; id: string }
  | { type: 'rate'; id: string; mastery: number }
  | { type: 'session'; x: Omit<Session, 'id'> }
  | { type: 'set'; patch: Partial<Pick<StudyState, 'examMode' | 'capWork' | 'capFree' | 'academic'>> }
  | { type: 'import'; data: Imported };

function reducer(s: StudyState, a: A): StudyState {
  switch (a.type) {
    case 'load': return a.s;
    case 'upsertCourse': {
      if (a.c.id && s.courses.some((c) => c.id === a.c.id)) return { ...s, courses: s.courses.map((c) => (c.id === a.c.id ? { ...c, ...a.c } as Course : c)) };
      const c: Course = { credits: 3, target: 85, difficulty: 3, color: COURSE_COLORS[s.courses.length % COURSE_COLORS.length], ...a.c, id: a.c.id ?? uid() } as Course;
      return { ...s, courses: [...s.courses, c] };
    }
    case 'delCourse': return { ...s, courses: s.courses.filter((c) => c.id !== a.id), exams: s.exams.filter((e) => e.courseId !== a.id), topics: s.topics.filter((t) => t.courseId !== a.id) };
    case 'upsertExam': return a.e.id && s.exams.some((e) => e.id === a.e.id) ? { ...s, exams: s.exams.map((e) => (e.id === a.e.id ? { ...e, ...a.e } as Exam : e)) } : { ...s, exams: [...s.exams, { ...a.e, id: uid() }] };
    case 'delExam': return { ...s, exams: s.exams.filter((e) => e.id !== a.id) };
    case 'upsertTopic': return a.t.id && s.topics.some((t) => t.id === a.t.id) ? { ...s, topics: s.topics.map((t) => (t.id === a.t.id ? { ...t, ...a.t } as Topic : t)) } : { ...s, topics: [...s.topics, { ...a.t, id: uid() }] };
    case 'delTopic': return { ...s, topics: s.topics.filter((t) => t.id !== a.id) };
    case 'rate': return { ...s, topics: s.topics.map((t) => (t.id === a.id ? { ...t, mastery: a.mastery } : t)) };
    case 'session': return { ...s, sessions: [...s.sessions.slice(-199), { ...a.x, id: uid() }] };
    case 'set': return { ...s, ...a.patch };
    case 'import': {
      let next = s;
      for (const ic of a.data.courses) {
        if (!ic?.name) continue;
        let c = next.courses.find((x) => x.name.trim() === ic.name.trim());
        if (!c) {
          c = { id: uid(), name: ic.name.trim(), semester: ic.semester, code: ic.code, lecturer: ic.lecturer, noExam: ic.noExam, credits: ic.credits ?? 3, target: 85, difficulty: 3, color: COURSE_COLORS[next.courses.length % COURSE_COLORS.length] };
          next = { ...next, courses: [...next.courses, c] };
        } else if (ic.credits) {
          const id = c.id;
          next = { ...next, courses: next.courses.map((x) => (x.id === id ? { ...x, credits: ic.credits! } : x)) };
        }
        const cid = c.id;
        for (const e of ic.exams ?? []) {
          if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) continue;
          const moed = e.moed === 'b' ? 'b' : 'a';
          const extra = { hour: e.hour, minute: e.minute, minutes: e.minutes, format: e.format, room: e.room };
          Object.keys(extra).forEach((k) => (extra as any)[k] === undefined && delete (extra as any)[k]);
          const same = next.exams.find((x) => x.courseId === cid && x.moed === moed);
          next = same
            ? { ...next, exams: next.exams.map((x) => (x.id === same.id ? { ...x, ...extra, date: e.date, weight: e.weight ?? x.weight } : x)) }
            : { ...next, exams: [...next.exams, { id: uid(), courseId: cid, date: e.date, moed, weight: e.weight ?? 60, ...extra }] };
        }
        for (const t of ic.topics ?? []) {
          if (!t?.name || next.topics.some((x) => x.courseId === cid && x.name === t.name)) continue;
          next = { ...next, topics: [...next.topics, { id: uid(), courseId: cid, name: t.name, weight: t.weight ?? 10, mastery: 2 }] };
        }
      }
      return next;
    }
  }
}

const Ctx = createContext<{ st: StudyState; sd: React.Dispatch<A> } | null>(null);

export function StudyProvider({ children }: { children: React.ReactNode }) {
  const [st, sd] = useReducer(reducer, undefined, defaultStudy);
  const loaded = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw) sd({ type: 'load', s: { ...defaultStudy(), ...JSON.parse(raw) } }); })
      .catch(() => {})
      .finally(() => { loaded.current = true; });
  }, []);
  useEffect(() => { if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(st)).catch(() => {}); }, [st]);
  return <Ctx.Provider value={{ st, sd }}>{children}</Ctx.Provider>;
}

export function useStudy() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useStudy outside StudyProvider');
  return c;
}
