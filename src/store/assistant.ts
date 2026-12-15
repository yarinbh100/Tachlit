/** Answers short questions about your own data, on the device. */
import { addDays, formatDM, fromKey } from './dates';
import type { State } from './types';
import { words } from './router';

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const hm = (h: number, m = 0) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

export const isQuestion = (t: string) => /\?\s*$/.test(t.trim()) || /^(מה|מתי|כמה|איזה|אילו|האם|יש לי|מי)\s/.test(t.trim());

export type Answer = { title: string; lines: string[] };

export function answer(q: string, s: State, today: string): Answer {
  const t = q.trim();
  // which day?
  let day: string | undefined;
  if (/מחרתיים/.test(t)) day = addDays(today, 2);
  else if (/מחר/.test(t)) day = addDays(today, 1);
  else if (/היום|עכשיו/.test(t)) day = today;
  else {
    const i = DAYS.findIndex((d) => t.includes(d));
    if (i >= 0) day = addDays(today, ((i - fromKey(today).getDay() + 7) % 7) || 7);
  }
  const label = (k: string) => (k === today ? 'היום' : k === addDays(today, 1) ? 'מחר' : `יום ${DAYS[fromKey(k).getDay()]} ${formatDM(k)}`);

  if (/איסוף|תיבה/.test(t)) {
    const inbox = s.tasks.filter((x) => x.inbox && !x.done);
    return { title: inbox.length ? `${inbox.length} פריטים באיסוף` : 'האיסוף ריק', lines: inbox.slice(0, 8).map((x) => x.title) };
  }
  if (/דחוף|חשוב|בוער/.test(t)) {
    const urgent = s.tasks.filter((x) => !x.done && !x.inbox && x.priority >= 1 && x.date && x.date <= addDays(today, 7)).sort((a, b) => b.priority - a.priority || a.date.localeCompare(b.date));
    return { title: urgent.length ? `${urgent.length} דברים חשובים השבוע` : 'אין שום דבר דחוף השבוע', lines: urgent.slice(0, 8).map((x) => `${x.priority === 2 ? '‼️' : '❗'} ${x.title} · ${label(x.date)}`) };
  }
  if (/נדחה|דוחה|דחיתי/.test(t)) {
    const moved = s.tasks.filter((x) => !x.done && x.postponed >= 2).sort((a, b) => b.postponed - a.postponed);
    return { title: moved.length ? 'מה שנדחה הכי הרבה' : 'שום דבר לא נדחה יותר מפעם אחת', lines: moved.slice(0, 6).map((x) => `${x.title} · נדחה ${x.postponed} פעמים`) };
  }
  if (/מתי|כמה זמן|מאז/.test(t)) {
    const ws = words(t.replace(/מתי|כמה זמן|מאז|לאחרונה|עשיתי|הייתי|דיברתי/g, ' '));
    const match = (title: string) => ws.length > 0 && ws.every((w) => title.includes(w));
    const done = s.tasks.filter((x) => x.done && x.doneAt && match(x.title)).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))[0];
    const next = s.tasks.filter((x) => !x.done && match(x.title) && x.date).sort((a, b) => a.date.localeCompare(b.date))[0];
    const ev = s.events.filter((e) => match(e.title) && e.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (!done && !next && !ev) return { title: 'לא מצאתי', lines: ['נסה מילה אחרת, למשל שם של אדם או מקום'] };
    const lines: string[] = [];
    if (done) { const ago = Math.round((Date.now() - (done.doneAt ?? 0)) / 864e5); lines.push(`בוצע ${ago === 0 ? 'היום' : ago === 1 ? 'אתמול' : `לפני ${ago} ימים`}: ${done.title}`); }
    if (next) lines.push(`מתוכנן ${label(next.date)}: ${next.title}`);
    if (ev) lines.push(`אירוע ${label(ev.date)} ב-${hm(ev.hour, ev.minute)}: ${ev.title}`);
    return { title: lines[0].split(':')[0], lines };
  }
  const k = day ?? today;
  const tasks = s.tasks.filter((x) => x.date === k && !x.inbox);
  const open = tasks.filter((x) => !x.done);
  const evs = s.events.filter((e) => e.date === k).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  const min = open.reduce((a, x) => a + x.minutes, 0) + evs.reduce((a, e) => a + e.minutes, 0);
  if (/כמה/.test(t)) return { title: `${label(k)}: ${open.length} משימות פתוחות, ${evs.length} אירועים`, lines: [`בערך ${Math.round(min / 6) / 10} שעות של עבודה`] };
  return {
    title: open.length + evs.length ? `${label(k)}: ${open.length} משימות, ${evs.length} אירועים` : `${label(k)} פנוי`,
    lines: [
      ...evs.map((e) => `📅 ${hm(e.hour, e.minute)} ${e.title}`),
      ...open.sort((a, b) => (a.hour ?? 99) - (b.hour ?? 99) || b.priority - a.priority).slice(0, 10).map((x) => `${x.hour !== undefined ? hm(x.hour) + ' ' : '• '}${x.title}`),
    ],
  };
}
