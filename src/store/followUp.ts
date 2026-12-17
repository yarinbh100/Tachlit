import { takeWhen } from './spokenWhen';
import type { DayPart } from './spokenTime';

/**
 * The voice conversation in the plus bubble (16/12): you say the essence ("לזרוק את הזבל"),
 * and only what is missing is asked, one question at a time: when, morning or evening, and a reminder.
 * Everything here runs on the device: the answers are plain words added to what was said and parsed again.
 */
export type Ask = 'when' | 'hour' | 'exact' | 'part' | 'remind';
export type TalkKind = 'task' | 'event';
export type Talk = {
  kind: TalkKind;
  /** What was said first. */
  base: string;
  /** Answers, in a form the parser reads ("18/12/2026", "08:45", "בערב"). */
  adds: string[];
  asked: Ask[];
  /** "בלי תאריך": goes to the inbox. */
  noDate?: boolean;
  /** "בלי שעה" / "לא משנה" to the hour question. */
  noTime?: boolean;
  /** Minutes before to remind; 0 = no reminder. */
  remind?: number;
  /** The day picked on the board before the plus was tapped: the task goes there unless another day is said. */
  day?: string;
};

export const startTalk = (kind: TalkKind, base: string, day?: string): Talk => ({ kind, base: base.trim(), adds: [], asked: [], day });
export const lineOf = (t: Talk) => [t.base, ...t.adds].join(' ').replace(/\s+/g, ' ').trim();

const INBOX = /(^|\s)(לאיסוף|באיסוף|לתיבה)(?=$|\s)/;

/**
 * The next thing to ask, or undefined when nothing is missing. Each question is asked once.
 * 17/12: Yarin wants an exact time, so a task with a day and no hour ("מחר ללכת לקניות") is asked "באיזו שעה?",
 * and a part of the day alone ("בערב") is asked once more for the hour ("באיזו שעה בערב?").
 */
export function nextAsk(t: Talk, today: string, now?: Date): Ask | undefined {
  const line = lineOf(t);
  const said = takeWhen(line, today, now, t.day);
  const w = { ...said, date: said.date ?? t.day };
  const open = (a: Ask) => !t.asked.includes(a);
  const inbox = t.noDate || INBOX.test(line);
  if (t.kind === 'task') {
    if (open('when') && !inbox && !w.date && w.hour === undefined) return 'when';
    if (open('hour') && !inbox && w.hour === undefined) return 'hour';
  } else {
    if (open('when') && !w.date) return 'when';
    if (open('hour') && w.hour === undefined) return 'hour';
  }
  if (open('exact') && !inbox && !t.noTime && w.partOnly && w.part) return 'exact';
  if (open('part') && w.ambiguous && w.hour !== undefined) return 'part';
  // A reminder is asked only inside a conversation that already started: a full sentence said up front is saved as is.
  if (t.kind === 'task' && open('remind') && t.remind === undefined && w.hour !== undefined && t.asked.length > 0) return 'remind';
  return undefined;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Recorded lines in public/voice/ (BlueTTS, voice "adam", speed 0.86). */
export type Clip = 'when' | 'day' | 'hour' | 'part' | 'remind' | 'done' | 'exact-morning' | 'exact-noon' | 'exact-afternoon' | 'exact-evening' | 'exact-night';
export const CLIPS: Clip[] = ['when', 'day', 'hour', 'part', 'remind', 'done', 'exact-morning', 'exact-noon', 'exact-afternoon', 'exact-evening', 'exact-night'];

const PART_WORD: Record<DayPart, string> = { morning: 'בבוקר', noon: 'בצהריים', afternoon: 'אחר הצהריים', evening: 'בערב', night: 'בלילה' };
const PART_HOURS: Record<DayPart, string[]> = {
  morning: ['8:00', '9:00', '10:00'], noon: ['12:00', '13:00', '14:00'], afternoon: ['15:00', '16:00', '17:00'],
  evening: ['18:00', '19:00', '20:00'], night: ['21:00', '22:00', '23:00'],
};

/** The question, in words (the same words the recording says), quick answers to tap, and its recording. */
export function question(a: Ask, t: Talk, today: string, now?: Date): { text: string; options: string[]; clip: Clip } {
  if (a === 'when') return t.kind === 'task'
    ? { text: 'מתי תרצה לבצע את זה?', options: ['היום', 'מחר', 'בלי תאריך'], clip: 'when' }
    : { text: 'באיזה יום?', options: ['היום', 'מחר'], clip: 'day' };
  if (a === 'hour') return { text: 'באיזו שעה?', options: t.kind === 'task' ? ['בבוקר', 'בצהריים', 'בערב', 'בלי שעה'] : ['בבוקר', 'בצהריים', 'בערב'], clip: 'hour' };
  if (a === 'exact') {
    const part = takeWhen(lineOf(t), today, now, t.day).part ?? 'morning';
    return { text: `באיזו שעה ${PART_WORD[part]}?`, options: [...PART_HOURS[part], 'לא משנה'], clip: `exact-${part}` as Clip };
  }
  if (a === 'part') {
    const w = takeWhen(lineOf(t), today, now, t.day);
    const h = (w.hour ?? 0) % 12 || 12;
    const said = w.minute ? `${h}:${pad(w.minute)}` : `${h}`;
    return { text: `${said} בבוקר או בערב?`, options: ['בבוקר', 'בערב'], clip: 'part' };
  }
  return { text: 'להזכיר לך מראש?', options: ['רבע שעה לפני', 'שעה לפני', 'לא צריך'], clip: 'remind' };
}

const NO = /(^|\s)(לא|בלי|אין|ממש לא|עזוב|אל)(?=$|\s)/;
/** "בלי שעה", "לא משנה": no time, and nothing is added to the name. */
const NO_TIME = /(בלי שעה|אין שעה|לא משנה|לא יודע|לא יודעת|לא חשוב|מתי שבא|מתישהו|לא צריך|כל שעה|סתם)/;

/** Speech sometimes comes with punctuation ("לא, תודה."): read the words only. */
const words = (said: string) => said.replace(/[,!?;״"]+|[.:](?!\d)/g, ' ').replace(/\s+/g, ' ').trim();

/** Minutes before, from a spoken answer ("רבע שעה לפני", "עשר דקות", "לא צריך", "כן", "יום לפני"). */
export function parseRemind(said: string): number {
  const s = words(said);
  if (NO.test(s)) return 0;
  if (/(^|\s)רבע/.test(s)) return 15;
  if (/חצי/.test(s)) return 30;
  if (/שעתיים/.test(s)) return 120;
  if (/(^|\s)(יום|ערב)(\s|$)/.test(s) && !/שע/.test(s)) return 1440;
  const n = s.match(/(\d{1,3})\s*(דק|שע)?/);
  if (n) return /שע/.test(n[2] ?? '') ? Number(n[1]) * 60 : Number(n[1]);
  const nums: Record<string, number> = { חמש: 5, עשר: 10, עשרים: 20, שלושים: 30, ארבעים: 40, 'ארבעים וחמש': 45 };
  const k = Object.keys(nums).sort((a, b) => b.length - a.length).find((w) => new RegExp(`(^|\\s)${w}(\\s|$)`).test(s));
  if (k) return nums[k];
  if (/שעה/.test(s)) return 60;
  return 10;
}

/**
 * What an answer says about when, written the way the parser reads it ("18/12/2026 08:45", "בערב").
 * Only the day and time are kept, so filler ("בערך", "אני חושב") never ends up in the task's name.
 * The clock is used only for "בעוד שעה": a plain hour is moved by the clock once, with the whole line.
 */
function whenWords(said: string, today: string, now?: Date): string {
  let w = takeWhen(said, today, /בעוד/.test(said) ? now : undefined);
  // "שמונה", "8 וחצי": an hour said with no "ב" in front
  if (w.hour === undefined && !w.part) {
    const again = takeWhen(`בשעה ${said}`, today);
    if (again.hour !== undefined) w = { ...again, date: again.date ?? w.date };
  }
  const out: string[] = [];
  if (w.date) { const [y, m, d] = w.date.split('-'); out.push(`${Number(d)}/${Number(m)}/${y}`); }
  if (w.partOnly && w.part) out.push(PART_WORD[w.part]);
  else if (w.hour !== undefined) {
    out.push(`${w.ambiguous ? w.hour : pad(w.hour)}:${pad(w.minute ?? 0)}`);
    if (w.part && w.hour < 12) out.push(PART_WORD[w.part]);
  }
  return out.join(' ');
}

/** Adds an answer to the conversation. */
export function answer(t: Talk, a: Ask, said: string, today: string, now?: Date): Talk {
  const s = words(said);
  const next: Talk = { ...t, adds: [...t.adds], asked: [...t.asked, a] };
  if (!s) return next;
  const add = (x: string) => { if (x) next.adds.push(x); };
  if (a === 'when') {
    if (/(בלי תאריך|לא יודע|לא משנה|מתישהו|אין תאריך)/.test(s) || /^(בלי|לא|אין)$/.test(s)) next.noDate = true;
    else add(whenWords(s, today, now));
  } else if (a === 'hour' || a === 'exact') {
    if (NO_TIME.test(s) || /^(בלי|לא|אין)$/.test(s)) { if (a === 'hour') next.noTime = true; }
    else add(whenWords(s, today, now));
  } else if (a === 'part') {
    add(/בוקר/.test(s) ? 'בבוקר' : /צהר/.test(s) ? 'בצהריים' : /(ערב|לילה|אחר|אחה)/.test(s) ? 'בערב' : '');
  } else {
    next.remind = parseRemind(s);
  }
  return next;
}
