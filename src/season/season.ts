// "Period mode": one switch that moves habits, budget, reminders and the home screen together.
import { addDays, fromKey } from '../store/dates';
import type { Habit, Season, SeasonKind, Settings, State, Task } from '../store/types';
import type { StudyState } from '../study/types';
import { upcoming } from '../study/logic';

export const SEASONS: Record<SeasonKind, { name: string; color: string; tint: string }> = {
  exams: { name: 'מבחנים', color: '#1E6E8C', tint: '#E1EFF5' },
  shifts: { name: 'משמרות', color: '#2F6FDB', tint: '#E4ECFB' },
  off: { name: 'חופש', color: '#B4501E', tint: '#FBEBDD' },
};

const days = (a: string, b: string) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 864e5);

/** The period in force on this day, if any. */
export function seasonOn(st: Settings, day: string): Season | undefined {
  const s = st.season;
  if (!s || s.ended) return undefined;
  if (day < s.from) return undefined;
  if (s.until && day > s.until) return undefined;
  return s;
}

/** A period whose last day has passed and still waits to be closed. */
export function seasonOver(st: Settings, today: string): Season | undefined {
  const s = st.season;
  return s && !s.ended && s.until && today > s.until ? s : undefined;
}

export function habitPaused(h: Habit, st: Settings, day: string) {
  const s = seasonOn(st, day);
  return !!s && !!s.keep && !s.keep.includes(h.id);
}

/** Tasks that wait for the period to end: shown folded, no reminders. Urgent and hard ones always stay. */
export function waitsForSeason(t: Task, st: Settings, day: string) {
  const s = seasonOn(st, day);
  if (!s || t.done || t.hard || t.priority >= 2) return false;
  if (s.kind === 'exams') return t.world !== 'study' && t.priority === 0;
  if (s.kind === 'off') return t.world === 'work' || t.world === 'study';
  return false;
}

/** Hours a shift takes on this day (for quiet reminders during shift mode). */
export function inShift(state: State, day: string, hour: number) {
  return state.events.some((e) => e.kind === 'shift' && e.date === day && hour >= e.hour && hour < e.hour + Math.ceil((e.minute + e.minutes) / 60));
}

/** Habits worth keeping by default in each period. */
const KEEP: Record<SeasonKind, RegExp> = {
  exams: /(מים|^שינה|לישון|הליכה|חזרה|ללמוד|למידה|תרופ|ויטמין)/,
  shifts: /(מים|^שינה|לישון|תרופ|ויטמין)/,
  off: /(מים|תרופ|ויטמין|הליכה|קריאה)/,
};

export type Ctx = { state: State; study: StudyState; today: string; weekCap: number };

/** A ready period with sensible end date, habits to keep and cap. The person can change each part. */
export function draftSeason(kind: SeasonKind, c: Ctx): Season {
  const { state, study, today } = c;
  let until: string | undefined;
  if (kind === 'exams') {
    const ex = upcoming(study, today).filter((e) => days(today, e.date) <= 120);
    until = ex.length ? ex[ex.length - 1].date : addDays(today, 21);
  } else if (kind === 'shifts') {
    const sh = state.events.filter((e) => e.kind === 'shift' && e.date >= today && e.date <= addDays(today, 30)).map((e) => e.date).sort();
    until = sh.length ? sh[sh.length - 1] : addDays(today, 14);
  } else until = addDays(today, 6);
  const keep = state.habits.filter((h) => KEEP[kind].test(h.name)).map((h) => h.id);
  const cap = c.weekCap > 0
    ? kind === 'exams' ? Math.round((c.weekCap * 0.75) / 10) * 10
      : kind === 'off' ? Math.round((c.weekCap * Math.max(1, days(today, until) + 1)) / 7 / 10) * 10 + Math.round(c.weekCap / 10) * 10
      : c.weekCap
    : undefined;
  return { kind, from: today, until, keep, cap };
}

export type Change = { k: string; from: string; to: string };

/** What the switch will change, in plain words, from the person's real data. */
export function seasonChanges(s: Season, c: Ctx): Change[] {
  const out: Change[] = [];
  const { state, today } = c;
  const paused = state.habits.filter((h) => !s.keep?.includes(h.id));
  const kept = state.habits.filter((h) => s.keep?.includes(h.id));
  if (state.habits.length) {
    out.push({ k: 'הרגלים', from: `${state.habits.length} הרגלים פעילים`, to: paused.length ? `${kept.length ? `נשארים: ${kept.map((h) => h.name).slice(0, 3).join(', ')}. ` : ''}${paused.length === 1 ? `${paused[0].name} מוקפא` : `${paused.length} מוקפאים`}, והרצף לא נשבר` : 'כל ההרגלים נשארים' });
  }
  if (s.cap) {
    out.push(s.kind === 'off'
      ? { k: 'כסף', from: `תקרה שבועית ${c.weekCap ? c.weekCap.toLocaleString('he-IL') + ' ₪' : 'רגילה'}`, to: `תקציב אחד לכל החופש: ${s.cap.toLocaleString('he-IL')} ₪, עם קצב יומי` }
      : { k: 'כסף', from: `תקרה שבועית ${c.weekCap.toLocaleString('he-IL')} ₪`, to: `${s.cap.toLocaleString('he-IL')} ₪ בשבוע עד סוף התקופה` });
  }
  const open = state.tasks.filter((t) => !t.done && t.date >= today);
  const waitingN = open.filter((t) => waitsForSeason(t, { ...state.settings, season: s }, today)).length;
  const waiting = waitingN === 1 ? 'משימה אחת מחכה' : `${waitingN} משימות מחכות`;
  if (s.kind === 'exams') out.push({ k: 'תזכורות', from: 'כל המשימות', to: `רק לימודים, דחוף וקשיח${waitingN ? `. ${waiting} לסוף התקופה` : ''}` });
  if (s.kind === 'off') out.push({ k: 'תזכורות', from: 'עבודה ולימודים', to: `כבויים. נשארים תרופות, חשבונות, ימי הולדת ודחוף${waitingN ? ` (${waiting} לחזרה)` : ''}` });
  if (s.kind === 'shifts') out.push({ k: 'תזכורות', from: 'בכל שעה', to: 'שקט בזמן משמרת. מה שנפל בזמן הזה מגיע אחרי שהיא נגמרת' });
  if (s.kind === 'exams') out.push({ k: 'מסך הבית', from: 'עבודה ואישי למעלה', to: 'לימודים והמבחן הקרוב למעלה' });
  if (s.kind === 'off') out.push({ k: 'מסך הבית', from: 'משימות עבודה', to: 'רק אישי, ומה שנשאר בתקציב' });
  if (s.kind === 'shifts') out.push({ k: 'לימודים', from: 'תוכנית קבועה', to: 'נכנסת רק לימים ולשעות בלי משמרת' });
  return out;
}

export type SeasonReport = { done: number; doneBefore: number; sleep?: number; sleepBefore?: number; spend: number; spendBefore: number; days: number };

/** The period against the same number of days just before it. */
export function seasonReport(s: Season, end: string, state: State, sleep: { date: string; hours: number }[], spendOn: (from: string, to: string) => number): SeasonReport {
  const n = Math.max(1, days(s.from, end) + 1);
  const pFrom = addDays(s.from, -n), pTo = addDays(s.from, -1);
  const inR = (d: string, a: string, b: string) => d >= a && d <= b;
  const doneIn = (a: string, b: string) => state.tasks.filter((t) => t.done && inR(t.date, a, b)).length;
  const avg = (a: string, b: string) => { const xs = sleep.filter((x) => inR(x.date, a, b)); return xs.length ? xs.reduce((q, x) => q + x.hours, 0) / xs.length : undefined; };
  return { days: n, done: doneIn(s.from, end), doneBefore: doneIn(pFrom, pTo), sleep: avg(s.from, end), sleepBefore: avg(pFrom, pTo), spend: spendOn(s.from, end), spendBefore: spendOn(pFrom, pTo) };
}

/** Offer a period when the data already says one has started. */
export function suggestSeason(state: State, study: StudyState, today: string): SeasonKind | undefined {
  if (state.settings.season && !state.settings.season.ended) return undefined;
  const ex = upcoming(study, today)[0];
  if (ex && days(today, ex.date) <= 10) return 'exams';
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  if (state.events.filter((e) => e.kind === 'shift' && week.includes(e.date)).length >= 4) return 'shifts';
  return undefined;
}
