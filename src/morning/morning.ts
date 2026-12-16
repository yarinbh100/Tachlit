// One morning screen that reads the night, the calendar, the money and the exams, and picks one thing.
import { addDays, dayKey, fromKey } from '../store/dates';
import { freeWindows, heatByHour, habitScheduled, habitWeek, sortTasks } from '../store/logic';
import type { CalEvent, Habit, State, Task } from '../store/types';
import type { StudyState } from '../study/types';
import { readiness, upcoming } from '../study/logic';
import { habitPaused, waitsForSeason } from '../season/season';
import { bizHidden, bizOf, BIZ } from '../biz/biz';

export type Win = { start: number; end: number };
export type Pick = { task: Task; why: string; score: number };
export type Drop = { kind: 'task'; task: Task; alt: string } | { kind: 'habit'; habit: Habit; alt: string };
export type Morning = {
  sentence: string;
  events: CalEvent[];
  shift?: CalEvent;
  quiet?: Win;
  windows: Win[];
  picks: Pick[];
  drops: Drop[];
  sleep?: { hours: number; goal: number };
  money?: { perDay: number; over: boolean; left: number };
  exam?: { name: string; days: number; ready: number };
  heavy: boolean;
};

const hh = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? '30' : '00'}`;
const days = (a: string, b: string) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 864e5);
const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

export function buildMorning(p: {
  state: State; study: StudyState; today: string; now: Date;
  sleepHours?: number; sleepGoal: number;
  week?: { perDay: number; left: number; ready: boolean };
}): Morning {
  const { state, study, today, now } = p;
  const events = state.events.filter((e) => e.date === today).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  const shift = events.find((e) => e.kind === 'shift');
  const open = state.tasks.filter((t) => !t.done && !t.inbox && t.date <= today && !waitsForSeason(t, state.settings, today) && !bizHidden(t, state, now));
  const todays = state.tasks.filter((t) => t.date === today);
  const heat = heatByHour(todays, events);
  const from = Math.max(7, now.getHours() + (now.getMinutes() > 0 ? 1 : 0));
  const windows = freeWindows(heat, from).filter((w) => w.end > from);
  // The best window: long enough, and earlier beats the evening after a full day.
  const worth = (w: Win) => w.end - w.start - (w.start >= 19 ? 1.5 : 0) - (w.start - from) * 0.05;
  const quiet = [...windows].sort((a, b) => worth(b) - worth(a))[0];
  const busyMin = heat.reduce((a, x) => a + x, 0);
  const shortNight = p.sleepHours !== undefined && p.sleepHours < p.sleepGoal - 0.5;
  const heavy = busyMin >= 8 * 60 || (shortNight && busyMin >= 5 * 60);

  // Exam closest, with how ready the course is.
  const ex = upcoming(study, today)[0];
  const course = ex ? study.courses.find((c) => c.id === ex.courseId) : undefined;
  const exam = ex && course && days(today, ex.date) <= 21 ? { name: course.name, days: days(today, ex.date), ready: readiness(course, study, state.tasks) } : undefined;

  // Score every open task: what can't wait, what keeps slipping, what someone is waiting on, what fits the quiet window.
  const win = quiet ? (quiet.end - quiet.start) * 60 : 60;
  const picks: Pick[] = open.map((t) => {
    let score = t.priority * 3;
    const r: string[] = [];
    if (t.hard) { score += 4; r.push(t.date < today ? 'זה דדליין קשיח, והוא כבר עבר' : 'זה דדליין קשיח להיום'); }
    if (t.courseId && exam && course && t.courseId === course.id) { score += exam.days <= 7 ? 5 : 2; r.push(`המבחן ב${course.name} בעוד ${plural(exam.days, 'יום אחד', 'ימים')}${exam.ready === 0 ? ', ועוד לא התחלת לחזור עליו' : exam.ready < 60 ? `, ואתה על ${exam.ready}% מוכנות` : ''}`); }
    if (t.loop === 'owe') { score += 3; r.push(`${state.people.find((x) => x.id === t.personId)?.name ?? 'מישהו'} מחכה לזה ממך`); }
    if (t.postponed >= 2) { score += Math.min(4, t.postponed); r.push(`נדחה כבר ${t.postponed} פעמים`); }
    if (t.date < today && !t.hard) { score += 1; r.push('נשאר מאתמול'); }
    const b = bizOf(t, state);
    if (b && t.priority >= 1) { score += 1; r.push(`זה של ${BIZ[b].name}`); }
    const fits = t.minutes <= win;
    if (quiet && fits && t.minutes >= 30) { score += 2; r.push(`נכנס בדיוק בחלון שבין ${hh(quiet.start)} ל־${hh(quiet.end)}`); }
    if (!fits) score -= 2;
    if (shift && quiet && quiet.start < shift.hour && fits) r.push('אחרי המשמרת זה כבר לא יקרה');
    return { task: t, score, why: r.length ? r.slice(0, 2).join('. ') + '.' : 'הכי חשוב ממה שפתוח להיום.' };
  }).sort((a, b) => b.score - a.score || sortTasks(a.task, b.task)).slice(0, 3);

  // On a heavy day, offer to let go of what can move without cost.
  const drops: Drop[] = [];
  if (heavy) {
    const light = open.filter((t) => t.date === today && !t.hard && t.priority === 0 && !picks.slice(0, 1).some((x) => x.task.id === t.id)).slice(0, 1);
    for (const t of light) drops.push({ kind: 'task', task: t, alt: `עובר ל${lightDay(state, today)}` });
    const month = today.slice(0, 7);
    const hab = state.habits.filter((h) => !habitPaused(h, state.settings, today) && (h.log[today] ?? 0) < h.target && !h.perWeek && habitScheduled(h, today) && !/(מים|תרופ|ויטמין)/.test(h.name) && (h.freezes ?? []).filter((k) => k.slice(0, 7) === month).length < 2).slice(0, 1);
    for (const h of hab) drops.push({ kind: 'habit', habit: h, alt: 'הרצף נשמר (הקפאה אחת מתוך 2 החודש)' });
    const weekly = state.habits.find((h) => h.perWeek && habitWeek(h, today) >= h.perWeek - 1 && (h.log[today] ?? 0) < h.target);
    if (weekly && drops.length < 2) drops.push({ kind: 'habit', habit: weekly, alt: 'עוד יש לך מספיק ימים השבוע' });
  }

  const sleep = p.sleepHours !== undefined ? { hours: p.sleepHours, goal: p.sleepGoal } : undefined;
  const money = p.week?.ready ? { perDay: p.week.perDay, over: p.week.left < 0, left: p.week.left } : undefined;

  // The one sentence.
  const parts: string[] = [];
  const longDay = shift && shift.minutes >= 7 * 60;
  if (shortNight && longDay) parts.push('לילה קצר ויום ארוך.');
  else if (shortNight) parts.push('לילה קצר, אז היום הולכים על מה שחשוב.');
  else if (longDay) parts.push(`יום ארוך, משמרת עד ${hh(shift.hour + Math.round((shift.minute + shift.minutes) / 60))}.`);
  else if (heavy) parts.push('יום עמוס.');
  else if (!events.length && open.length <= 3) parts.push('יום פתוח.');
  if (quiet && windows.length === 1) parts.push(`יש לך חלון שקט אחד, עד ${hh(quiet.end)}, והוא הולך לדבר אחד.`);
  else if (quiet) parts.push(`הזמן הכי שקט שלך היום הוא בין ${hh(quiet.start)} ל־${hh(quiet.end)}.`);
  else if (open.length) parts.push('אין היום חלון פנוי של שעה, אז בוחרים דבר אחד ועושים אותו בין לבין.');
  if (exam && exam.days <= 7) parts.push(`המבחן ב${exam.name} ${exam.days === 0 ? 'היום' : exam.days === 1 ? 'מחר' : `בעוד ${exam.days} ימים`}.`);
  if (money?.over) parts.push('והשבוע כבר עברת את התקרה.');
  if (!parts.length) parts.push(open.length ? `יש ${open.length} דברים פתוחים. אחד מהם חשוב יותר מכולם.` : 'אין כלום פתוח. יום נקי.');

  return { sentence: parts.join(' '), events, shift, quiet, windows, picks, drops, sleep, money, exam, heavy };
}

/** The lightest of the next 3 days, in words. */
function lightDay(state: State, today: string) {
  const best = lightDayKey(state, today);
  return best === addDays(today, 1) ? 'מחר' : `יום ${['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'][fromKey(best).getDay()]}`;
}

export function lightDayKey(state: State, today: string) {
  const opts = [1, 2, 3].map((n) => addDays(today, n));
  const load = (k: string) => state.tasks.filter((t) => t.date === k && !t.done).reduce((a, t) => a + t.minutes, 0) + state.events.filter((e) => e.date === k).reduce((a, e) => a + e.minutes, 0);
  return opts.sort((a, b) => load(a) - load(b))[0];
}

/** Show the morning screen on the first open of the day, between 4 and 12. */
export const morningDue = (state: State, now: Date) => state.settings.features.morning !== false && state.settings.morningSeen !== dayKey(now) && now.getHours() >= 4 && now.getHours() < 12;
export { hh };
