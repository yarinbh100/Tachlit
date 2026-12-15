import { academicNow } from './academic';
import { addDays, fromKey } from '../store/dates';
import type { CalEvent, State as Main, Task } from '../store/types';
import type { Course, Exam, Session, StudyState, Topic } from './types';
import type { NewTask } from '../store/store';

export const COURSE_COLORS = ['#1E9C7A', '#7A55C8', '#2F6FDB', '#E07A2E', '#D9485F', '#0e7c66', '#B5651D'];
export const RED = '#D9485F', YEL = '#E0A82E', GRN = '#1E9C7A';

export const defaultStudy = (): StudyState => ({ courses: [], exams: [], topics: [], sessions: [], examMode: 'auto', capWork: 150, capFree: 300 });

export function daysBetween(a: string, b: string) {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86400000);
}

/** Upcoming exams (moed a first, moed b only as backup), soonest first. */
export function upcoming(s: StudyState, today: string): Exam[] {
  return s.exams.filter((e) => e.date >= today && e.moed === 'a').sort((a, b) => a.date.localeCompare(b.date));
}

/** Hours of review a course deserves: 3 per credit, more if it is hard for me or the target is high. */
export function hoursNeeded(c: Course) {
  return Math.round(c.credits * 3 * (1 + (c.difficulty - 3) * 0.15) * (c.target >= 85 ? 1.15 : 1));
}

export function studiedMinutes(courseId: string, s: StudyState, tasks: Task[]) {
  const fromTasks = tasks.filter((t) => t.courseId === courseId && t.done).reduce((a, t) => a + t.minutes, 0);
  const fromTimer = s.sessions.filter((x) => x.courseId === courseId).reduce((a, x) => a + x.actual, 0);
  return Math.max(fromTasks, fromTimer);
}

/** Readiness %: half time invested vs. needed, half self-rated mastery (when topics exist). */
export function readiness(c: Course, s: StudyState, tasks: Task[]) {
  const time = Math.min(100, (studiedMinutes(c.id, s, tasks) / 60 / Math.max(1, hoursNeeded(c))) * 100);
  const tops = s.topics.filter((t) => t.courseId === c.id);
  if (!tops.length) return Math.round(time);
  const w = tops.reduce((a, t) => a + (t.weight || 1), 0);
  const mastery = tops.reduce((a, t) => a + (t.weight || 1) * ((t.mastery - 1) / 4) * 100, 0) / w;
  return Math.round(time * 0.5 + mastery * 0.5);
}

/** Topics worth the most per hour: big share of the exam and weak mastery. */
export function weakTopics(courseId: string, s: StudyState): Topic[] {
  return s.topics.filter((t) => t.courseId === courseId && t.mastery < 4).sort((a, b) => b.weight * (5 - b.mastery) - a.weight * (5 - a.mastery));
}

export const readyColor = (p: number) => (p >= 70 ? GRN : p >= 45 ? YEL : RED);

/** Peak focus hours learned from the timer: hours where sessions run closest to (or past) the plan. Needs 3+ sessions. */
export function peakHours(sessions: Session[]): number[] {
  if (sessions.length < 3) return [];
  const by = new Map<number, { score: number; n: number }>();
  for (const x of sessions) {
    const v = by.get(x.hour) ?? { score: 0, n: 0 };
    v.score += Math.min(1.3, x.actual / Math.max(1, x.planned));
    v.n += 1;
    by.set(x.hour, v);
  }
  return [...by.entries()].map(([h, v]) => ({ h, s: v.score / v.n + Math.min(v.n, 5) * 0.03 })).sort((a, b) => b.s - a.s).slice(0, 3).map((x) => x.h);
}

/** Block length learned from the timer (average real focus), 45 minutes until there is data. */
export function blockMinutes(sessions: Session[]) {
  const last = sessions.slice(-8);
  if (last.length < 3) return 45;
  const avg = last.reduce((a, x) => a + x.actual, 0) / last.length;
  return Math.max(25, Math.min(90, Math.round(avg / 5) * 5));
}

export function examModeOn(s: StudyState, today: string) {
  if (s.examMode !== 'auto') return s.examMode === 'on';
  const next = upcoming(s, today)[0];
  const ac = academicNow(s.academic, today);
  if (ac && 'inExams' in ac && ac.daysToExams !== undefined && ac.daysToExams <= 7) return true;
  return !!next && daysBetween(today, next.date) <= 7;
}

/** Hours already taken on a day by events and timed tasks. */
function busyHours(day: string, events: CalEvent[], tasks: Task[]) {
  const busy = new Set<number>();
  for (const e of events.filter((e) => e.date === day)) {
    const start = e.hour, end = e.hour + Math.ceil((e.minute + e.minutes) / 60);
    for (let h = start; h < end; h++) busy.add(h);
  }
  for (const t of tasks.filter((t) => t.date === day && t.hour != null && !t.auto)) {
    for (let h = t.hour!; h < t.hour! + Math.max(1, Math.ceil(t.minutes / 60)); h++) busy.add(h);
  }
  return busy;
}

/**
 * Rebuilds the next 7 days of study blocks: each course gets time by what it still needs, weighted by how close its exam is;
 * blocks go only into free hours (around events, shifts and timed tasks), peak hours first, within the daily cap.
 */
export function planWeek(s: StudyState, main: Main, today: string, rolloverHour: number): NewTask[] {
  const exams = upcoming(s, today);
  if (!exams.length) return [];
  const block = blockMinutes(s.sessions);
  const peaks = peakHours(s.sessions);
  const pref = [...peaks, 20, 21, 18, 9, 10, 17, 19, 11, 16, 8, 12, 13, 14, 15].filter((h, i, a) => a.indexOf(h) === i && h < rolloverHour);
  const remaining = new Map<string, number>();
  for (const e of exams) {
    const c = s.courses.find((c) => c.id === e.courseId);
    if (!c || remaining.has(c.id)) continue;
    remaining.set(c.id, Math.max(0, hoursNeeded(c) * 60 - studiedMinutes(c.id, s, main.tasks)));
  }
  const out: NewTask[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(today, i);
    const busy = busyHours(day, main.events, main.tasks);
    const working = busy.size >= 4;
    let cap = working ? s.capWork : s.capFree;
    if (i === 0) cap = Math.min(cap, block * 2);
    const hours = pref.filter((h) => !busy.has(h) && (i > 0 || h > new Date().getHours()));
    for (const h of hours) {
      if (cap < block * 0.8) break;
      // urgency: minutes still needed / days left until that course's exam (exam day itself excluded)
      let best: { id: string; score: number } | undefined;
      for (const [id, need] of remaining) {
        if (need <= 0) continue;
        const ex = exams.find((e) => e.courseId === id)!;
        const left = daysBetween(day, ex.date);
        if (left <= 0) continue;
        const score = need / left;
        if (!best || score > best.score) best = { id, score };
      }
      if (!best) break;
      const c = s.courses.find((c) => c.id === best!.id)!;
      const ex = exams.find((e) => e.courseId === c.id)!;
      const dayBefore = daysBetween(day, ex.date) === 1;
      const topic = weakTopics(c.id, s)[out.filter((t) => t.courseId === c.id).length % Math.max(1, weakTopics(c.id, s).length)];
      out.push({
        title: dayBefore ? `${c.name}: חזרה קלה ודף נוסחאות` : `${c.name}: ${topic ? topic.name : 'חזרה'}`,
        world: 'study', priority: dayBefore ? 1 : 2 - Math.min(2, Math.floor(daysBetween(day, ex.date) / 10)) as 0 | 1 | 2,
        date: day, hour: h, minutes: block, courseId: c.id, auto: true,
      });
      remaining.set(c.id, remaining.get(c.id)! - block);
      cap -= block;
      busy.add(h);
    }
  }
  return out;
}

export type Brief = { title: string; text: string; color: string };

/** Morning briefing: rule-based, runs on the device. */
export function briefing(s: StudyState, main: Main, today: string): Brief[] {
  const out: Brief[] = [];
  const exams = upcoming(s, today);
  const first = exams[0];
  const course = (id: string) => s.courses.find((c) => c.id === id);
  if (first && course(first.courseId)) {
    const c = course(first.courseId)!;
    const w = weakTopics(c.id, s)[0];
    out.push({ title: 'הכי חשוב', text: w ? `${w.name} ב${c.name}. שווה כ-${w.weight}% מהמבחן ואתה ב-${w.mastery}/5.` : `${c.name}: המבחן בעוד ${daysBetween(today, first.date)} ימים.`, color: RED });
  }
  const todays = main.tasks.filter((t) => t.date === today && t.world === 'study' && !t.done);
  const busy = main.events.filter((e) => e.date === today);
  const peaks = peakHours(s.sessions);
  out.push({
    title: 'היום',
    text: todays.length
      ? `${todays.length} בלוקים, ${Math.round(todays.reduce((a, t) => a + t.minutes, 0) / 6) / 10} שעות.${busy.length ? ` עקפתי ${busy.length} אירועים.` : ''}${peaks.length ? ` הראשון בשעת שיא (${peaks[0]}:00).` : ''}`
      : 'אין בלוקים היום. אפשר לבנות תוכנית לשבוע בלחיצה.',
    color: GRN,
  });
  const close = exams.find((e, i) => exams[i + 1] && daysBetween(e.date, exams[i + 1].date) <= 3);
  const due = main.tasks.filter((t) => t.world === 'study' && !t.done && !t.auto && t.date >= today && t.priority === 2).sort((a, b) => a.date.localeCompare(b.date))[0];
  if (close) {
    const n = exams[exams.indexOf(close) + 1];
    out.push({ title: 'שים לב', text: `${course(close.courseId)?.name} ו${course(n.courseId)?.name} במרחק ${daysBetween(close.date, n.date)} ימים. כדאי להתחיל את השני כבר עכשיו.`, color: YEL });
  } else if (due) {
    out.push({ title: 'שים לב', text: `${due.title} עד ${due.date.slice(8)}/${due.date.slice(5, 7)}.`, color: YEL });
  } else if (examModeOn(s, today)) {
    out.push({ title: 'שבוע מבחנים', text: 'הסתרתי משימות לא דחופות במסך היום.', color: YEL });
  }
  return out;
}

/** The grade I need on the exam to reach the target, given the coursework average and the exam's weight. */
export function requiredExam(c: Course, examWeight: number) {
  const w = Math.max(1, examWeight) / 100;
  const cw = c.coursework ?? c.target;
  return Math.round((c.target - (1 - w) * cw) / w);
}

export function weightedAverage(courses: Course[]) {
  const done = courses.filter((c) => c.grade != null);
  const cr = done.reduce((a, c) => a + c.credits, 0);
  return cr ? Math.round((done.reduce((a, c) => a + c.grade! * c.credits, 0) / cr) * 10) / 10 : undefined;
}

/** Prompt for the Claude app: turns a syllabus / exam table / screenshot into JSON this app imports. */
export const CLAUDE_PROMPT = `קרא את הקובץ המצורף (סילבוס, לוח מבחנים או צילום מסך מאפליקציית המכללה) והחזר JSON בלבד, בלי טקסט נוסף, במבנה הזה:
{"courses":[{"name":"שם הקורס","credits":3,"exams":[{"date":"YYYY-MM-DD","moed":"a","weight":60}],"topics":[{"name":"נושא","weight":20}],"assignments":[{"title":"מטלה 1","date":"YYYY-MM-DD","weight":10}]}]}
weight של מבחן = אחוז מהציון הסופי. weight של נושא = הערכה כמה מהמבחן הוא שווה (לפי שעות בסילבוס). moed: "a" או "b". אם חסר מידע, השמט את השדה.`;

export type Imported = { courses: { name: string; credits?: number; exams?: { date: string; moed?: 'a' | 'b'; weight?: number; hour?: number; minute?: number; minutes?: number; format?: string; room?: string }[]; semester?: string; code?: string; lecturer?: string; noExam?: boolean; topics?: { name: string; weight?: number }[]; assignments?: { title: string; date: string; weight?: number }[] }[] };

export function parseImport(text: string): Imported | undefined {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return;
  try {
    const j = JSON.parse(m[0]);
    if (!Array.isArray(j.courses)) return;
    return j;
  } catch { return; }
}
