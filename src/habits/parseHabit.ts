import type { HabitPart } from '../store/types';
import { takeTime } from '../store/spokenTime';

/** What a spoken or typed sentence filled in, e.g. "לנקות את המטבח כל יום שישי בבוקר, תזכיר לי בתשע". */
export type ParsedHabit = {
  name: string;
  days?: number[];
  perWeek?: number;
  everyDay?: boolean;
  target?: number;
  unit?: string;
  part?: HabitPart;
  remindAt?: number;
  anchor?: string;
};

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DAY_RE = DAYS.join('|');
// Hebrew has no \b in JS regexes: a word ends at a space, punctuation or the end.
const END = '(?=$|[\\s,.!?])';
const NUM: Record<string, number> = {
  אחת: 1, אחד: 1, שתיים: 2, שתים: 2, שניים: 2, שלוש: 3, שלושה: 3, ארבע: 4, ארבעה: 4, חמש: 5, חמישה: 5,
  שש: 6, שישה: 6, שבע: 7, שבעה: 7, שמונה: 8, תשע: 9, תשעה: 9, עשר: 10, עשרה: 10,
  'אחת עשרה': 11, 'שתים עשרה': 12, 'שתיים עשרה': 12,
};
const NUM_RE = Object.keys(NUM).sort((a, b) => b.length - a.length).join('|');
const num = (x: string) => (/^\d+$/.test(x) ? Number(x) : NUM[x]);

export function parseHabit(input: string): ParsedHabit {
  let t = ' ' + input.replace(/[״"]/g, '').replace(/\s+/g, ' ').trim() + ' ';
  const out: ParsedHabit = { name: '' };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = t.match(re);
    if (!m) return false;
    fn(m);
    t = t.replace(m[0], ' ');
    return true;
  };

  // Reminder: "תזכיר לי בתשע", "תזכורת ב-21", "תזכיר לי ב-7:30", "בשעה שבע ורבע"
  const rm = t.match(/(?:תזכיר(?:י)? לי|תזכורת|עם תזכורת)\s*(?:ב|ל)?-?\s*/) ?? t.match(/(?=\sבשעה\s)/);
  if (rm && rm.index !== undefined) {
    const rest = t.slice(rm.index + rm[0].length);
    const tt = takeTime(rm[0].trim() ? ` ב${rest.replace(/^\s*(?:בשעה|שעה)\s*/, '')}` : rest);
    if (tt.hour !== undefined) {
      out.remindAt = tt.hour;
      if (tt.part) out.part = tt.part === 'morning' ? 'morning' : tt.part === 'noon' || tt.part === 'afternoon' ? 'noon' : 'evening';
      t = t.slice(0, rm.index) + ' ' + tt.text.replace(/^\s*ב(?=\s|$)/, ' ');
    }
  }

  // Anchor: "אחרי הקפה", "לפני השינה" (up to a comma or the next known phrase)
  take(/\s((?:אחרי|לפני)\s[^,.]+?)(?=,|\.|\s(?:כל|פעם|פעמיים|בכל|ביום|בימי|בבוקר|בצהריים|בערב|תזכיר|תזכורת|בשעה|\d)|\s*$)/, (m) => {
    out.anchor = m[1].trim();
    if (/השינה|לישון|ארוחת ערב|העבודה/.test(out.anchor)) out.part = 'evening';
    if (/קפה|קם|קמים|בוקר|צחצוח/.test(out.anchor)) out.part = 'morning';
  });

  // Part of the day
  take(new RegExp(`\\s(?:ב|כל\\s)?(?:בוקר)${END}`), () => { out.part = 'morning'; })
    || take(new RegExp(`\\s(?:ב|כל\\s)?צהריים${END}`), () => { out.part = 'noon'; })
    || take(new RegExp(`\\s(?:ב|כל\\s)?(?:ערב|לילה)${END}`), () => { out.part = 'evening'; });

  // Fixed days: "כל יום שישי", "בימי שני ורביעי", "ימי חול", "בסופי שבוע"
  take(/\s(?:ב|כל\s)?ימי\s?חול/, () => { out.days = [0, 1, 2, 3, 4]; })
    || take(/\s(?:ב|כל\s)?(?:סופי? שבוע|סופ.?ש)/, () => { out.days = [5, 6]; })
    || take(new RegExp(`\\s(?:כל\\s|ב)?(?:ימי|יום|ביום|בימי)\\s+((?:${DAY_RE})(?:[\\s,-]*ו?(?:${DAY_RE}))*)${END}`), (m) => {
      out.days = DAYS.map((d, i) => (new RegExp(`(^|[\\s,ו-])${d}(?=$|[\\s,ו-])`).test(m[1]) ? i : -1)).filter((i) => i >= 0);
    })
    || take(new RegExp(`\\s(?:כל|ב)\\s?(${DAY_RE})${END}`), (m) => { out.days = [DAYS.indexOf(m[1])]; });

  // Times a week
  if (!out.days)
    take(/\s(?:פעם אחת|פעם)\s(?:ב|כל\s)שבוע/, () => { out.perWeek = 1; })
      || take(/\sפעמיים\s(?:ב|כל\s)שבוע/, () => { out.perWeek = 2; })
      || take(new RegExp(`\\s(\\d|${NUM_RE})\\s(?:פעמים|ימים)\\s(?:ב|כל\\s)שבוע`), (m) => { const n = num(m[1]); if (n >= 1 && n <= 6) out.perWeek = n; else if (n >= 7) out.everyDay = true; })
      || take(/\s(?:כל יום|יומי|כל הימים)(?=$|[\s,.])/, () => { out.everyDay = true; });

  // Times a day: "8 כוסות", "3 פעמים ביום"
  take(new RegExp(`\\s(\\d{1,2}|${NUM_RE})\\s(?:פעמים|פעם)\\s(?:ב|כל\\s)יום`), (m) => { out.target = num(m[1]); })
    || take(new RegExp(`\\s(\\d{1,2}|${NUM_RE})\\s(כוסות|כוס|עמודים|הפסקות|פירות|מנות|סטים)${END}`), (m) => { out.target = num(m[1]); out.unit = m[2] === 'כוס' ? 'כוסות' : m[2]; });
  if (out.target && out.target < 2) { out.target = undefined; out.unit = undefined; }

  // Evening hours said as "בתשע" are usually 21:00
  if (out.remindAt !== undefined) {
    if (out.remindAt < 12 && (out.part === 'evening' || (out.part === 'noon' && out.remindAt < 6) || (!out.part && out.remindAt <= 5))) out.remindAt += 12;
    if (out.remindAt > 23) out.remindAt = undefined;
  }

  out.name = t
    .replace(/^\s*(?:אני\s)?(?:רוצה|צריך|צריכה)?\s*(?:להוסיף\s)?(?:הרגל(?:\sשל|\sחדש)?\s)?/, ' ')
    .replace(/\s+,/g, ',').replace(/(^[\s,]+|[\s,.]+$)/g, '').replace(/\s{2,}/g, ' ').replace(/,\s*,/g, ',')
    .replace(/\s(?:ו|גם)$/, '').trim();
  return out;
}
