import type { Priority, World } from '../theme';
import { route } from './router';
import { cleanTitle } from './spokenTime';
import { takePlace, takeWhen } from './spokenWhen';

export type Parsed = {
  title: string;
  date?: string;
  hour?: number;
  minute?: number;
  minutes?: number;
  world?: World;
  priority?: Priority;
  personName?: string;
  /** Where, when it is clearly a place ("בסופר", "ברחוב הרצל 5", "בתל אביב"). */
  place?: string;
  /** Why the router picked this section. */
  why?: string;
  /** "באיסוף" / "לאיסוף" said: goes to the inbox. */
  inbox?: boolean;
};

const WORLD_TAGS: Record<string, World> = { עבודה: 'work', אישי: 'personal', לימודים: 'study', פיתוח: 'dev' };
const WORLD_WORDS: [RegExp, World][] = [
  [/(משמרת|חנות|סניף|ספק|עובד|לקוח|מלאי|ספירה|הזמנה|juice|ג'וס|מכונה|רלף|מותג)/i, 'work'],
  [/(מבחן|מטלה|הרצאה|תרגיל|סמינר|סילבוס|ציון|מרצה)/, 'study'],
  [/(לקרוא ספר|פודקאסט|קורס אונליין|ללמוד אנגלית|מדיטציה|לכתוב יומן)/, 'dev'],
];

/** Hebrew word boundary: start/end or a non-letter. */
const B = '(?:^|\\s)';
const E = '(?=$|\\s|[.,!?])';

/**
 * Free-text quick add, rule-based (no AI): "להתקשר ליוסי מחר ב-10 #עבודה !!" becomes
 * title, tomorrow, 10:00, work, top priority, person Yossi.
 * With `now`, relative times work ("בעוד שעה") and a time that already passed today moves forward.
 */
export function parseQuick(input: string, today: string, people: string[] = [], learned?: Record<string, Partial<Record<string, number>>>, now?: Date, day?: string): Parsed {
  let t = ` ${input.trim()} `;
  const out: Parsed = { title: '' };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = t.match(re);
    if (m) {
      fn(m);
      t = t.replace(m[0], ' ');
    }
  };

  take(new RegExp(`${B}(לאיסוף|באיסוף|לתיבה)${E}`), () => (out.inbox = true));

  // Priority
  take(/!!+/, () => (out.priority = 2));
  if (out.priority === undefined) take(/!/, () => (out.priority = 1));
  take(new RegExp(`${B}(דחוף מאוד|דחוף|בדחיפות|קריטי|asap|ASAP|הכי חשוב)${E}`), () => (out.priority = 2));
  if (out.priority === undefined) take(new RegExp(`${B}(חשוב מאוד|בהקדם האפשרי|בהקדם|חשוב)${E}`), (m) => (out.priority = m[1] === 'חשוב מאוד' ? 2 : 1));

  // World tag
  take(/#(\S+)/, (m) => {
    const k = Object.keys(WORLD_TAGS).find((w) => m[1].startsWith(w));
    if (k) out.world = WORLD_TAGS[k];
  });

  // Person: @name
  take(/@(\S+)/, (m) => (out.personName = m[1]));

  // Day and time (also ranges "מ-10 עד 12" and "בעוד שעה"), before durations so "בעוד 20 דקות" stays a time
  const when = takeWhen(t, today, now, day);
  t = when.text;
  out.date = when.date;
  if (when.hour !== undefined) { out.hour = when.hour; out.minute = when.minute ?? 0; }
  if (when.minutes) out.minutes = when.minutes;

  // Duration: "45 דקות", "למשך שעה", "של חצי שעה"
  if (out.minutes === undefined) take(new RegExp(`${B}(?:(?:ל|ב)משך\\s+|של\\s+)?(\\d{1,3})\\s*(דק(?:ות|׳|')?|ד׳)${E}`), (m) => (out.minutes = Number(m[1])));
  if (out.minutes === undefined) take(new RegExp(`${B}(?:(?:ל|ב)משך\\s+)?(\\d)\\s*שעות${E}`), (m) => (out.minutes = Number(m[1]) * 60));
  if (out.minutes === undefined) take(new RegExp(`${B}(?:(?:ל|ב)משך\\s+|של\\s+)?(שעתיים|שעה וחצי|חצי שעה|רבע שעה)${E}`), (m) => {
    out.minutes = { שעתיים: 120, 'שעה וחצי': 90, 'חצי שעה': 30, 'רבע שעה': 15 }[m[1]];
  });
  if (out.minutes === undefined) take(new RegExp(`${B}(?:ל|ב)משך\\s+שעה${E}`), () => (out.minutes = 60));

  // Where
  const pl = takePlace(t, 'task');
  t = pl.text;
  out.place = pl.place;

  // Known person mentioned with a Hebrew prefix (ל/ עם / את)
  if (!out.personName) {
    const geresh = (x: string) => x.replace(/['׳`’]/g, '׳');
    const said = geresh(t);
    for (const name of people) {
      const re = new RegExp(`${B}(?:ל|ו|ש|עם\\s+|את\\s+)?${geresh(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${E}`);
      if (re.test(said)) {
        out.personName = name;
        break;
      }
    }
  }

  out.title = cleanTitle(t);
  if (!out.world) {
    const r = route(out.title, learned);
    out.world = r?.world ?? WORLD_WORDS.find(([re]) => re.test(out.title))?.[1];
    out.why = r?.why;
  } else out.why = 'לפי התגית';
  return out;
}
