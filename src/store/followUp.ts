import { takeWhen } from './spokenWhen';

/**
 * The voice conversation in the plus bubble (16/12): you say the essence ("לזרוק את הזבל"),
 * and only what is missing is asked, one question at a time: when, morning or evening, and a reminder.
 * Everything here runs on the device: the answers are plain words added to what was said and parsed again.
 */
export type Ask = 'when' | 'hour' | 'part' | 'remind';
export type TalkKind = 'task' | 'event';
export type Talk = {
  kind: TalkKind;
  /** What was said first. */
  base: string;
  /** Answers that are part of the line ("מחר ב-5:45", "בערב"). */
  adds: string[];
  asked: Ask[];
  /** "בלי תאריך": goes to the inbox. */
  noDate?: boolean;
  /** Minutes before to remind; 0 = no reminder. */
  remind?: number;
};

export const startTalk = (kind: TalkKind, base: string): Talk => ({ kind, base: base.trim(), adds: [], asked: [] });
export const lineOf = (t: Talk) => [t.base, ...t.adds].join(' ').replace(/\s+/g, ' ').trim();

const INBOX = /(^|\s)(לאיסוף|באיסוף|לתיבה)(?=$|\s)/;

/** The next thing to ask, or undefined when nothing is missing. Each question is asked once. */
export function nextAsk(t: Talk, today: string, now?: Date): Ask | undefined {
  const line = lineOf(t);
  const w = takeWhen(line, today, now);
  const open = (a: Ask) => !t.asked.includes(a);
  if (t.kind === 'task') {
    if (open('when') && !t.noDate && !w.date && w.hour === undefined && !INBOX.test(line)) return 'when';
  } else {
    if (open('when') && !w.date) return 'when';
    if (open('hour') && w.hour === undefined) return 'hour';
  }
  if (open('part') && w.ambiguous && w.hour !== undefined) return 'part';
  // A reminder is asked only inside a conversation that already started: a full sentence said up front is saved as is.
  if (t.kind === 'task' && open('remind') && t.remind === undefined && w.hour !== undefined && t.asked.length > 0) return 'remind';
  return undefined;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The question, in words, and quick answers to tap. */
export function question(a: Ask, t: Talk, today: string, now?: Date): { text: string; options: string[] } {
  if (a === 'when') return t.kind === 'task' ? { text: 'מתי?', options: ['היום', 'מחר', 'בלי תאריך'] } : { text: 'באיזה יום?', options: ['היום', 'מחר'] };
  if (a === 'hour') return { text: 'באיזו שעה?', options: ['בבוקר', 'בצהריים', 'בערב'] };
  if (a === 'part') {
    const w = takeWhen(lineOf(t), today, now);
    const h = (w.hour ?? 0) % 12 || 12;
    const said = w.minute ? `${h}:${pad(w.minute)}` : `${h}`;
    return { text: `${said} בבוקר או בערב?`, options: ['בבוקר', 'בערב'] };
  }
  return { text: 'להזכיר לך לפני?', options: ['רבע שעה לפני', 'שעה לפני', 'לא צריך'] };
}

const NO = /(^|\s)(לא|בלי|אין|ממש לא|עזוב)(?=$|\s)/;

/** Minutes before, from a spoken answer ("רבע שעה לפני", "עשר דקות", "לא צריך", "כן"). */
export function parseRemind(said: string): number {
  const s = said.trim();
  if (NO.test(s)) return 0;
  if (/רבע/.test(s)) return 15;
  if (/חצי/.test(s)) return 30;
  if (/שעתיים/.test(s)) return 120;
  const n = s.match(/(\d{1,3})\s*(דק|שע)?/);
  if (n) return /שע/.test(n[2] ?? '') ? Number(n[1]) * 60 : Number(n[1]);
  const words: Record<string, number> = { חמש: 5, עשר: 10, עשרים: 20 };
  const k = Object.keys(words).find((w) => new RegExp(`(^|\\s)${w}(\\s|$)`).test(s));
  if (k) return words[k];
  if (/שעה/.test(s)) return 60;
  return 10;
}

/** Adds an answer to the conversation. */
export function answer(t: Talk, a: Ask, said: string): Talk {
  const s = said.trim();
  const next: Talk = { ...t, adds: [...t.adds], asked: [...t.asked, a] };
  if (!s) return next;
  if (a === 'when') {
    if (/(בלי תאריך|לא יודע|לא משנה|מתישהו|אין תאריך)/.test(s) || /^(בלי|לא)$/.test(s)) next.noDate = true;
    else next.adds.push(s);
  } else if (a === 'hour') {
    next.adds.push(/^(ב|ל)/.test(s) || /\d:\d/.test(s) ? s : `בשעה ${s}`);
  } else if (a === 'part') {
    next.adds.push(/בוקר/.test(s) ? 'בבוקר' : /צהר/.test(s) ? 'בצהריים' : /(ערב|לילה|אחר|אחה)/.test(s) ? 'בערב' : s);
  } else {
    next.remind = parseRemind(s);
  }
  return next;
}
