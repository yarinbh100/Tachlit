import { addDays, dayKey } from '../store/dates';
import { habitScheduled, habitWeek } from '../store/logic';
import type { State } from '../store/types';
import { habitPaused, inShift, seasonOn, waitsForSeason } from '../season/season';
import { bizOf, bizQuietNow } from '../biz/biz';
import { habitBody } from './habitText';

export type Item = { at: string; title: string; body: string; tag: string };

const at = (date: string, h: number, m = 0, minusMin = 0) => {
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m - minusMin);
};
const hm2 = (h: number, m = 0) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const ddmm = (k: string) => k.split('-').reverse().slice(0, 2).join('/');
/** "רבע שעה", "שעה", "10 דקות" */
export const aheadText = (min: number) => min === 15 ? 'רבע שעה' : min === 30 ? 'חצי שעה' : min === 60 ? 'שעה' : min === 120 ? 'שעתיים' : min === 1440 ? 'יום' : min % 60 === 0 ? `${min / 60} שעות` : `${min} דקות`;
const many = (n: number, one: string, word: string) => (n === 1 ? one : `${n} ${word}`);
/** A reminder that would fall in the past (the item was added at the last minute) goes out at the start time instead. */
const orAt = (d: Date, start: Date, now: Date) => (d <= now && start > now ? start : d);


/** Next 7 days of reminders, built on the device. Health items stay generic: no medicine names leave the phone. */
export function buildSchedule(s: State, medTimes: string[], now = new Date()): Item[] {
  const today = dayKey(now);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const inRange = (d: Date) => d > now && d.getTime() < now.getTime() + 7 * 864e5;
  const out: Item[] = [];
  const push = (d: Date, title: string, body: string, tag: string) => inRange(d) && out.push({ at: d.toISOString(), title, body, tag });
  const f = s.settings.features;

  for (const t of s.tasks) {
    if (t.done || t.hour == null || !days.includes(t.date)) continue;
    if (waitsForSeason(t, s.settings, t.date)) continue;
    if (t.remindBefore === 0) continue;
    const before = t.remindBefore ?? 10;
    const start = at(t.date, t.hour, t.minute ?? 0);
    let d = orAt(at(t.date, t.hour, t.minute ?? 0, before), start, now);
    let body = d === start ? `עכשיו, ב-${hm2(t.hour, t.minute ?? 0)}` : before === 1440 ? `מחר ב-${hm2(t.hour, t.minute ?? 0)}` : `בעוד ${aheadText(before)}, ב-${hm2(t.hour, t.minute ?? 0)}`;
    // Business stays quiet after hours; shift mode holds reminders until the shift ends.
    if (bizOf(t, s) && t.priority < 2 && !t.hard && bizQuietNow(s, d)) continue;
    if (seasonOn(s.settings, t.date)?.kind === 'shifts' && inShift(s, t.date, t.hour)) {
      const sh = s.events.find((e) => e.kind === 'shift' && e.date === t.date && t.hour! >= e.hour);
      if (sh) {
        d = at(t.date, sh.hour + Math.ceil((sh.minute + sh.minutes) / 60), 0);
        body = `היה ל-${hm2(t.hour, t.minute ?? 0)}, באמצע המשמרת`;
      }
    }
    push(d, t.title, `${body}${t.place ? ` · ${t.place}` : ''}`, `task-${t.id}`);
  }
  for (const e of s.events) {
    if (!days.includes(e.date)) continue;
    const start = at(e.date, e.hour, e.minute);
    const d = orAt(at(e.date, e.hour, e.minute, 15), start, now);
    const when = d === start ? `מתחיל עכשיו, ב-${hm2(e.hour, e.minute)}` : `מתחיל בעוד 15 דקות, ב-${hm2(e.hour, e.minute)}`;
    push(d, e.title, `${when}${e.place ? ` · ${e.place}` : ''}`, `ev-${e.id}`);
  }
  if (f.habits !== false)
    for (const h of s.habits) {
      if (h.remindAt == null) continue;
      for (const day of days) {
        if ((h.log[day] ?? 0) >= h.target || habitPaused(h, s.settings, day)) continue;
        // a few-times-a-week habit stops reminding once the week's goal is met
        if (h.perWeek && habitWeek(h, day) >= h.perWeek) continue;
        if (!habitScheduled(h, day)) continue;
        push(at(day, h.remindAt), h.name, habitBody(h, day), `habit-${h.id}-${day}`);
      }
    }
  for (const r of s.renewals ?? []) {
    const ahead = Math.max(0, r.remindDays || 0);
    const remind = addDays(r.due, -ahead);
    const soon = ahead === 1 ? `מחר (${ddmm(r.due)})` : ahead <= 14 ? `בעוד ${ahead} ימים (${ddmm(r.due)})` : `ב-${ddmm(r.due)}`;
    // with no days ahead, the reminder on the day itself is enough
    if (ahead > 0 && days.includes(remind)) push(at(remind, 9), `לחדש: ${r.name}`, `התוקף נגמר ${soon}`, `ren-${r.id}`);
    if (days.includes(r.due)) push(at(r.due, 9), `${r.name}: התוקף נגמר היום`, 'כדאי לחדש עוד היום', `ren-${r.id}-due`);
  }
  if (f.health !== false) for (const day of days)
    for (const tm of medTimes) {
      const [h, m] = tm.split(':').map(Number);
      if (!isNaN(h)) push(at(day, h, m || 0), 'תרופה', `הגיע הזמן לתרופה של ${hm2(h, m || 0)}`, `med-${day}-${tm}`);
    }
  for (const day of days) {
    const open = s.tasks.filter((t) => t.date === day && !t.done && !waitsForSeason(t, s.settings, day)).length;
    const evs = s.events.filter((e) => e.date === day).length;
    const tasksTxt = many(open, 'משימה אחת', 'משימות');
    const evTxt = many(evs, 'אירוע אחד', 'אירועים');
    const morning =
      open && evs ? `יש היום ${tasksTxt} ו${evs === 1 ? '' : '-'}${evTxt} ביומן. במה מתחילים?`
      : open ? `יש ${tasksTxt} להיום. במה מתחילים?`
      : evs ? `אין משימות להיום. ביומן: ${evTxt}`
      : 'היום פנוי. מה הכי חשוב?';
    push(at(day, 8), 'בוקר טוב', morning, `morning-${day}`);
    if (f.summary !== false) push(at(day, 21), 'סיכום ערב', 'מה הלך היום, ומה עובר למחר?', `eve-${day}`);
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(0, 300);
}

