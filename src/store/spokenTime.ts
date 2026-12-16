/**
 * Times as people say or dictate them in Hebrew, shared by the task, event and habit parsers.
 * "בשעה 8:45", "ב-8.45", "בשעה 8 45", "בשמונה ארבעים וחמש", "בשמונה ורבע", "ברבע לתשע",
 * "בשלוש וחצי בצהריים", "ב-20:45", "בעשר בלילה". The time is cut out of the text so the title keeps
 * only what the task is.
 */

export type DayPart = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night';
export type TakenTime = { text: string; hour?: number; minute?: number; part?: DayPart; /** hour came with a colon (8:45), not a guess */ exact?: boolean };

const S = '(?:^|\\s)';
const E = '(?![./:]\\d)(?=$|\\s|[.,!?;:])';

export const HOUR_WORDS: Record<string, number> = {
  'אחת עשרה': 11, 'אחד עשרה': 11, 'אחת-עשרה': 11, 'שתים עשרה': 12, 'שתיים עשרה': 12, 'שתים-עשרה': 12, 'שתיים-עשרה': 12,
  אחת: 1, שתיים: 2, שתים: 2, שלוש: 3, ארבע: 4, חמש: 5, שש: 6, שבע: 7, שמונה: 8, תשע: 9, עשר: 10,
};
const HOUR_W = Object.keys(HOUR_WORDS).sort((a, b) => b.length - a.length).join('|');
const HOUR_TOK = `(\\d{1,2}|${HOUR_W})`;

/** Minute words after an hour, longest first so "ארבעים וחמש" wins over "ארבעים". */
const MIN_WORDS: [string, number][] = [
  ['חמישים וחמש(?:ה)?', 55], ['ארבעים וחמש(?:ה)?', 45], ['שלושים וחמש(?:ה)?', 35], ['עשרים וחמש(?:ה)?', 25],
  ['חמישים', 50], ['ארבעים', 40], ['שלושים', 30], ['עשרים', 20], ['רבע', 15], ['חצי', 30], ['עשרה', 10], ['עשר', 10], ['חמישה', 5], ['חמש', 5],
];
const MIN_RE = MIN_WORDS.map(([w]) => w).join('|');
const minOf = (w: string) => {
  const s = w.replace(/^ו[-\s]?/, '').trim();
  if (/^\d+$/.test(s)) return Number(s);
  return MIN_WORDS.find(([re]) => new RegExp(`^(?:${re})$`).test(s))?.[1];
};
const hourOf = (w: string) => (/^\d+$/.test(w) ? Number(w) : HOUR_WORDS[w]);

const PARTS: [string, DayPart][] = [
  ['לפנות בוקר', 'night'], ['בבוקר', 'morning'], ['בצהריים', 'noon'], ['בצהרים', 'noon'], ['אחה"צ', 'afternoon'], ['אחה״צ', 'afternoon'],
  ['אחרי הצהריים', 'afternoon'], ['אחר הצהריים', 'afternoon'], ['אחר הצהרים', 'afternoon'], ['בערב', 'evening'], ['בלילה', 'night'],
];
const PART_RE = PARTS.map(([w]) => w).join('|');
const partOf = (w?: string) => PARTS.find(([x]) => x === w)?.[1];

/** Default hour for a part of the day said with no time ("מחר בערב"). */
export const PART_HOUR: Record<DayPart, number> = { morning: 9, noon: 13, afternoon: 16, evening: 19, night: 21 };

/** Moves a 12-hour reading to 24 hours by the part of the day; with no part, 1-6 means afternoon. */
function to24(h: number, part: DayPart | undefined, guess: boolean) {
  if (h > 12) return h;
  if (part === 'morning') return h === 12 ? 0 : h;
  if (part === 'noon') return h <= 6 ? h + 12 : h;
  if (part === 'afternoon' || part === 'evening') return h < 12 ? h + 12 : h;
  if (part === 'night') return h >= 6 && h < 12 ? h + 12 : h === 12 ? 0 : h;
  return guess && h >= 1 && h <= 6 ? h + 12 : h;
}

/**
 * Finds a start time in the text and cuts it out. Needs a lead word for bare numbers
 * (ב / בשעה / שעה / מ / תזכיר לי ב) so "2 חלב" is not read as a time.
 */
export function takeTime(input: string): TakenTime {
  let t = ` ${input} `;
  const out: TakenTime = { text: t };
  const cut = (m: RegExpMatchArray) => { t = t.replace(m[0], ' '); };
  const LEAD = 'ו?(?:בשעה|משעה|שעה|ב-|ב|מ-|מ)\\s*';
  const PART_TAIL = `(?:\\s+(${PART_RE}))?`;

  let m: RegExpMatchArray | null;
  // 8:45, 08:45, 8.45 (dot only after a lead word), with an optional part of day
  if ((m = t.match(new RegExp(`${S}(?:${LEAD})?(\\d{1,2}):(\\d{2})${PART_TAIL}${E}`)))
    || (m = t.match(new RegExp(`${S}${LEAD}(\\d{1,2})\\.(\\d{2})${PART_TAIL}${E}`)))) {
    const h = Number(m[1]), min = Number(m[2]);
    // "ב-17.12" is a date; a dot time needs "שעה" or minutes past 12
    const dot = !m[0].includes(':');
    if (h <= 23 && min < 60 && (!dot || min > 12 || /שעה/.test(m[0]))) {
      out.part = partOf(m[3]);
      out.hour = out.part ? to24(h, out.part, false) : h;
      out.minute = min;
      out.exact = true;
      cut(m);
    }
  }
  // "רבע לתשע", "עשרה ל-9", "עשרים לשמונה", "5 דקות לשש"
  if (out.hour === undefined && (m = t.match(new RegExp(`${S}(?:${LEAD})?(רבע|עשרים|עשרה|עשר|חמישה|חמש|\\d{1,2}\\s*דקות)\\s+ל-?${HOUR_TOK}${PART_TAIL}${E}`)))) {
    const before = /^\d/.test(m[1]) ? parseInt(m[1], 10) : minOf(m[1]) ?? 15;
    const h = hourOf(m[2]);
    if (h !== undefined && h >= 1 && h <= 12 && before < 60) {
      out.part = partOf(m[3]);
      const h24 = to24(h, out.part, true);
      out.hour = (h24 + 23) % 24;
      out.minute = 60 - before;
      cut(m);
    }
  }
  // "בשמונה ארבעים וחמש", "בשמונה וארבעים וחמש דקות", "ב-8 ו-45", "בשעה 8 45", "בשלוש וחצי", "בשבע ורבע", "בעשר"
  // Spoken hours need "ב" or "בשעה" ("מאחת החנויות" and "שעה אחת" are not times), and not a plural after ("באחת הבעיות").
  const WORD_LEAD = 'ו?(?:בשעה\\s*|ב)';
  const DIGIT_LEAD = 'ו?(?:בשעה|משעה|ב-|ב|מ-|מ)\\s*';
  const TOK = `(?:${DIGIT_LEAD}(\\d{1,2})|${WORD_LEAD}(${HOUR_W})(?!\\s+ה[א-ת]+(?:ים|ות)${E}))`;
  if (out.hour === undefined && (m = t.match(new RegExp(
    `${S}${TOK}(?:\\s+(ו[-\\s]?(?:${MIN_RE})|(?:${MIN_RE})|ו[-\\s]?\\d{1,2}|\\d{2}))?(?:\\s+דקות)?${PART_TAIL}${E}`)))) {
    const h = hourOf(m[1] ?? m[2]);
    const min = m[3] ? minOf(m[3]) : 0;
    if (h !== undefined && h <= 23 && min !== undefined && min < 60) {
      out.part = partOf(m[4]);
      out.hour = to24(h, out.part, true);
      out.minute = min;
      cut(m);
    }
  }
  // A part of the day alone: "מחר בערב"
  if ((m = t.match(new RegExp(`${S}(${PART_RE})${E}`)))) {
    const p = partOf(m[1]);
    if (out.hour === undefined && p) { out.part = p; cut(m); }
    else if (p && !out.part) {
      // "8:45 ... בערב" said apart from the time
      out.part = p;
      if (out.hour !== undefined) out.hour = to24(out.hour, p, !out.exact);
      cut(m);
    }
  }
  out.text = t;
  return out;
}

/** Filler a dictated reminder starts with, and spoken commands turned into the task itself. */
const LEAD_FILLER = /^(?:(?:היי|אוקיי|טוב|בבקשה)[\s,]+)*(?:תזכיר(?:י)?\s+לי|תזכורת|תרשום\s+לי|תרשמי\s+לי|תרשום|תוסיף\s+לי\s+משימה|תוסיף\s+משימה|תוסיף\s+לי|משימה(?:\s+חדשה)?|אני\s+צריך|אני\s+צריכה|צריך|צריכה|אל\s+תשכח|לא\s+לשכוח)(?:\s+ש|\s*[:,])?\s*/;
const VERBS: Record<string, string> = {
  תתקשר: 'להתקשר', תתקשרי: 'להתקשר', תקנה: 'לקנות', תקני: 'לקנות', תשלח: 'לשלוח', תשלחי: 'לשלוח', תבדוק: 'לבדוק', תבדקי: 'לבדוק',
  תזמין: 'להזמין', תזמיני: 'להזמין', תכתוב: 'לכתוב', תכתבי: 'לכתוב', תשלם: 'לשלם', תשלמי: 'לשלם', תסדר: 'לסדר', תסדרי: 'לסדר',
  תאסוף: 'לאסוף', תאספי: 'לאסוף', תקבע: 'לקבוע', תקבעי: 'לקבוע', תחזיר: 'להחזיר', תחזירי: 'להחזיר', תגיד: 'להגיד', תגידי: 'להגיד',
  תדבר: 'לדבר', תדברי: 'לדבר', תענה: 'לענות', תעני: 'לענות', תכין: 'להכין', תכיני: 'להכין', תביא: 'להביא', תביאי: 'להביא',
  לתקשר: 'להתקשר', תוציא: 'להוציא', תוציאי: 'להוציא', תנקה: 'לנקות', תנקי: 'לנקות', תעשה: 'לעשות', תעשי: 'לעשות', תזכיר: 'להזכיר', תשאל: 'לשאול', תשאלי: 'לשאול',
};

/** Cleans a task title: drops "תזכיר לי" and the like, and turns "תתקשר" into "להתקשר". */
export function cleanTitle(s: string): string {
  let t = s.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 2; i++) t = t.replace(LEAD_FILLER, '').trim();
  const [first, ...rest] = t.split(' ');
  if (VERBS[first]) t = [VERBS[first], ...rest].join(' ');
  return t.replace(/\s+,/g, ',').replace(/^[\s,.:\-]+|[\s,.:\-]+$/g, '').replace(/\s+(עד|עד ל|עד יום|ל|ב|של|עם|ו|גם|את)$/, '').trim();
}
