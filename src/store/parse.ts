import { addDays, fromKey } from './dates';
import type { Priority, World } from '../theme';
import { route } from './router';

export type Parsed = {
  title: string;
  date?: string;
  hour?: number;
  minutes?: number;
  world?: World;
  priority?: Priority;
  personName?: string;
  /** Why the router picked this section. */
  why?: string;
  /** "באיסוף" / "לאיסוף" said: goes to the inbox. */
  inbox?: boolean;
};

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const WORLD_TAGS: Record<string, World> = { עבודה: 'work', אישי: 'personal', לימודים: 'study', פיתוח: 'dev' };
const WORLD_WORDS: [RegExp, World][] = [
  [/(משמרת|חנות|סניף|ספק|עובד|לקוח|מלאי|ספירה|הזמנה|juice|ג'וס|מכונה|רלף|מותג)/i, 'work'],
  [/(מבחן|מטלה|הרצאה|תרגיל|סמינר|סילבוס|ציון|מרצה)/, 'study'],
  [/(לקרוא ספר|פודקאסט|קורס אונליין|ללמוד אנגלית|מדיטציה|לכתוב יומן)/, 'dev'],
];

/** Hours as they are spoken: "בעשר", "בשלוש". */
const SPOKEN: Record<string, number> = { 'אחת עשרה': 11, 'שתים עשרה': 12, 'שתיים עשרה': 12, אחת: 1, שתיים: 2, שתים: 2, שלוש: 3, ארבע: 4, חמש: 5, שש: 6, שבע: 7, שמונה: 8, תשע: 9, עשר: 10 };
const SPOKEN_RE = Object.keys(SPOKEN).sort((a, b) => b.length - a.length).join('|');

/** Hebrew word boundary: start/end or a non-letter. */
const B = '(?:^|\\s)';
const E = '(?=$|\\s|[.,!?])';

/**
 * Free-text quick add, rule-based (no AI): "להתקשר ליוסי מחר ב-10 #עבודה !!" becomes
 * title, tomorrow, 10:00, work, top priority, person Yossi.
 */
export function parseQuick(input: string, today: string, people: string[] = [], learned?: Record<string, Partial<Record<string, number>>>): Parsed {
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
  take(new RegExp(`${B}(דחוף|דחוף מאוד)${E}`), () => (out.priority = 2));
  if (out.priority === undefined) take(new RegExp(`${B}חשוב${E}`), () => (out.priority = 1));

  // World tag
  take(/#(\S+)/, (m) => {
    const k = Object.keys(WORLD_TAGS).find((w) => m[1].startsWith(w));
    if (k) out.world = WORLD_TAGS[k];
  });

  // Person: @name
  take(/@(\S+)/, (m) => (out.personName = m[1]));

  // Duration
  take(new RegExp(`${B}(\\d{1,3})\\s*(דק(?:ות|׳|')?|ד׳)${E}`), (m) => (out.minutes = Number(m[1])));
  if (out.minutes === undefined) take(new RegExp(`${B}(?:של\\s+)?(שעתיים|שעה וחצי|חצי שעה|רבע שעה)${E}`), (m) => {
    out.minutes = { שעתיים: 120, 'שעה וחצי': 90, 'חצי שעה': 30, 'רבע שעה': 15 }[m[1]];
  });

  // Date
  take(new RegExp(`${B}(?:ל|ב)?מחרתיים${E}`), () => (out.date = addDays(today, 2)));
  if (!out.date) take(new RegExp(`${B}(?:ל|ב)?מחר${E}`), () => (out.date = addDays(today, 1)));
  if (!out.date) take(new RegExp(`${B}(?:ל|ב)?היום${E}`), () => (out.date = today));
  if (!out.date) take(new RegExp(`${B}בעוד\\s+(\\d+|יומיים|שבוע)\\s*(ימים)?${E}`), (m) => {
    const n = m[1] === 'יומיים' ? 2 : m[1] === 'שבוע' ? 7 : Number(m[1]);
    out.date = addDays(today, n);
  });
  if (!out.date) take(new RegExp(`${B}(?:ב?יום\\s+|ב)?(${DAYS.join('|')})${E}`), (m) => {
    const target = DAYS.indexOf(m[1]);
    const cur = fromKey(today).getDay();
    out.date = addDays(today, ((target - cur + 7) % 7) || 7);
  });
  if (!out.date) take(new RegExp(`${B}(?:ב-?|ל-?)?(\\d{1,2})[/.](\\d{1,2})${E}`), (m) => {
    const d = fromKey(today);
    let y = d.getFullYear();
    const month = Number(m[2]);
    if (month < d.getMonth() + 1) y += 1;
    out.date = `${y}-${String(month).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
  });

  // Hour
  take(new RegExp(`${B}(?:ב-?|בשעה\\s+)?(\\d{1,2}):(\\d{2})${E}`), (m) => (out.hour = Number(m[1])));
  if (out.hour === undefined) take(new RegExp(`${B}(?:ב-|בשעה\\s+|ב)(\\d{1,2})${E}`), (m) => {
    const h = Number(m[1]);
    if (h <= 23) out.hour = h >= 1 && h <= 6 ? h + 12 : h;
  });
  if (out.hour === undefined) take(new RegExp(`${B}(?:בשעה\\s+|ב)(${SPOKEN_RE})(\\s+וחצי)?(?:\\s+(בבוקר|בערב|בלילה|בצהריים))?${E}`), (m) => {
    let h = SPOKEN[m[1]];
    if (m[3] ? m[3] !== 'בבוקר' && h < 12 : h >= 1 && h <= 6) h += 12;
    out.hour = h;
  });
  if (out.hour === undefined) take(new RegExp(`${B}(בבוקר|בצהריים|אחה"צ|אחר הצהריים|בערב|בלילה)${E}`), (m) => {
    out.hour = { בבוקר: 9, בצהריים: 13, 'אחה"צ': 16, 'אחר הצהריים': 16, בערב: 19, בלילה: 21 }[m[1]];
  });

  // Known person mentioned with a Hebrew prefix (ל/ עם / את)
  if (!out.personName) {
    for (const name of people) {
      const re = new RegExp(`${B}(?:ל|ו|ש|עם\\s+|את\\s+)?${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${E}`);
      if (re.test(t)) {
        out.personName = name;
        break;
      }
    }
  }

  out.title = t.replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim().replace(/[\s,.]+$/, '').replace(/\s+(עד|עד ל|עד יום|ל|ב|של|עם)$/, '').trim();
  if (!out.world) {
    const r = route(out.title, learned);
    out.world = r?.world ?? WORLD_WORDS.find(([re]) => re.test(out.title))?.[1];
    out.why = r?.why;
  } else out.why = 'לפי התגית';
  return out;
}
