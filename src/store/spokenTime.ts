/**
 * Times as people say or dictate them in Hebrew, shared by the task, event and habit parsers.
 * "בשעה 8:45", "ב-8.45", "בשעה 8 45", "בשמונה ארבעים וחמש", "בשמונה ורבע", "ברבע לתשע",
 * "בשלוש וחצי בצהריים", "ב-20:45", "בעשר בלילה". The time is cut out of the text so the title keeps
 * only what the task is.
 */

export type DayPart = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night';
export type TakenTime = {
  text: string; hour?: number; minute?: number; part?: DayPart;
  /** hour came with a colon (8:45), not a guess */ exact?: boolean;
  /** 1-11 with no part of the day: could be morning or evening ("ב-8"), so the caller may move it by the clock. */ ambiguous?: boolean;
};

const S = '(?:^|\\s)';
const E = '(?![./:]\\d)(?=$|\\s|[.,!?;:])';

export const HOUR_WORDS: Record<string, number> = {
  'אחת עשרה': 11, 'אחד עשרה': 11, 'אחת-עשרה': 11, 'שתים עשרה': 12, 'שתיים עשרה': 12, 'שתים-עשרה': 12, 'שתיים-עשרה': 12,
  // "בשבע עשרה" is 17:00, not 7:10
  'שלוש עשרה': 13, 'ארבע עשרה': 14, 'חמש עשרה': 15, 'שש עשרה': 16, 'שבע עשרה': 17, 'שמונה עשרה': 18, 'תשע עשרה': 19,
  'עשרים ואחת': 21, 'עשרים ושתיים': 22, 'עשרים ושתים': 22, 'עשרים ושלוש': 23,
  אחת: 1, שתיים: 2, שתים: 2, שלוש: 3, ארבע: 4, חמש: 5, שש: 6, שבע: 7, שמונה: 8, תשע: 9, עשר: 10,
};
const HOUR_W = Object.keys(HOUR_WORDS).sort((a, b) => b.length - a.length).join('|');
const HOUR_TOK = `(\\d{1,2}|${HOUR_W})`;

/** Minute words after an hour, longest first so "ארבעים וחמש" wins over "ארבעים". */
const UNITS: [string, number][] = [
  ['אחת', 1], ['אחד', 1], ['שתיים', 2], ['שתים', 2], ['שניים', 2], ['שלוש(?:ה)?', 3], ['ארבע(?:ה)?', 4], ['חמש(?:ה)?', 5],
  ['שש(?:ה)?', 6], ['שבע(?:ה)?', 7], ['שמונה', 8], ['תשע(?:ה)?', 9],
];
const TENS: [string, number][] = [['עשרים', 20], ['שלושים', 30], ['ארבעים', 40], ['חמישים', 50]];
const MIN_WORDS: [string, number][] = [
  ...TENS.flatMap(([t, tv]) => UNITS.map(([u, uv]) => [`${t}\\s+ו${u}`, tv + uv] as [string, number])),
  ['אחת עשרה', 11], ['שתים עשרה', 12], ['שתיים עשרה', 12], ['שלוש עשרה', 13], ['ארבע עשרה', 14], ['חמש עשרה', 15],
  ['שש עשרה', 16], ['שבע עשרה', 17], ['שמונה עשרה', 18], ['תשע עשרה', 19],
  ...TENS,
  ['רבע', 15], ['חצי', 30], ['עשרה', 10], ['עשר', 10], ['חמישה', 5], ['חמש', 5],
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
  let zero = false;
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
      // "08:45" written with a zero is the morning
      zero = /^0\d/.test(m[1]);
      cut(m);
    }
  }
  // "רבע לתשע", "עשרה ל-9", "עשרים לשמונה", "5 דקות לשש"
  if (out.hour === undefined && (m = t.match(new RegExp(`${S}(?:${LEAD})?(רבע|עשרים|עשרה|עשר|חמישה|חמש|\\d{1,2}\\s*דקות)\\s+ל-?\\s*${HOUR_TOK}${PART_TAIL}${E}`)))) {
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
  // "8 בבוקר", "מחר 9 בערב": a bare number is a time when a part of the day follows it
  if (out.hour === undefined && (m = t.match(new RegExp(`${S}(\\d{1,2})\\s+(${PART_RE})${E}`)))) {
    const h = Number(m[1]);
    if (h >= 1 && h <= 12) { out.part = partOf(m[2]); out.hour = to24(h, out.part, false); out.minute = 0; cut(m); }
  }
  // "בחצות", "עד חצות"
  if (out.hour === undefined && (m = t.match(new RegExp(`${S}ב?חצות(?:\\s+הלילה)?${E}`)))) { out.hour = 0; out.minute = 0; out.part = 'night'; cut(m); }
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
  out.ambiguous = out.hour !== undefined && !out.part && !zero && out.hour >= 1 && out.hour <= 11;
  return out;
}

/** Filler a dictated reminder starts with, and spoken commands turned into the task itself. */
const LEAD_FILLER = new RegExp('^(?:(?:היי|אוקיי|אוקי|טוב|בבקשה|אממ+|אמ+|אה+|אז|יאללה|רגע|כן)[\\s,]+)*(?:'
  + ['תזכיר(?:י)?\\s+לי', 'תזכורת(?:\\s+ל)?', 'תרשו?ם(?:י)?\\s+לי(?:\\s+משימה)?', 'תרשו?ם(?:י)?', 'תוסיף(?:י)?\\s+לי\\s+משימה', 'תוסיף(?:י)?\\s+משימה',
    'תוסיף(?:י)?\\s+לי', 'תכניס(?:י)?\\s+לי(?:\\s+משימה)?', 'שים\\s+לי\\s+תזכורת', 'שימי\\s+לי\\s+תזכורת', 'תשים(?:י)?\\s+לי\\s+תזכורת',
    'תעשה\\s+לי\\s+תזכורת', 'תעשי\\s+לי\\s+תזכורת', 'תקבע(?:י)?\\s+לי\\s+תזכורת', 'משימה(?:\\s+חדשה)?', 'אני\\s+(?:צריך|צריכה|חייב|חייבת|רוצה)',
    'צריך', 'צריכה', 'חייב', 'חייבת', 'אל\\s+תשכח(?:י)?', 'לא\\s+לשכוח', 'שלא\\s+אשכח'].join('|')
  + ')(?:\\s+ש|\\s*[:,])?\\s*(?:בבקשה\\s+)?');
/** Spoken commands ("תתקשר", "תתקשרי") turned into the task itself ("להתקשר"). */
const VERBS: Record<string, string> = {
  תתקשר: 'להתקשר', תקנה: 'לקנות', תשלח: 'לשלוח', תבדוק: 'לבדוק', תזמין: 'להזמין', תכתוב: 'לכתוב', תשלם: 'לשלם', תסדר: 'לסדר',
  תאסוף: 'לאסוף', תקבע: 'לקבוע', תחזיר: 'להחזיר', תגיד: 'להגיד', תדבר: 'לדבר', תענה: 'לענות', תכין: 'להכין', תביא: 'להביא',
  תוציא: 'להוציא', תנקה: 'לנקות', תעשה: 'לעשות', תזכיר: 'להזכיר', תשאל: 'לשאול', תלך: 'ללכת', תיסע: 'לנסוע', תסע: 'לנסוע',
  תיקח: 'לקחת', תקח: 'לקחת', תעדכן: 'לעדכן', תסיים: 'לסיים', תתחיל: 'להתחיל', תפגוש: 'לפגוש', תלמד: 'ללמוד', תגיש: 'להגיש',
  תחדש: 'לחדש', תבטל: 'לבטל', תעביר: 'להעביר', תמלא: 'למלא', תאשר: 'לאשר', תתאם: 'לתאם', תטפל: 'לטפל', תצלם: 'לצלם',
  תבקש: 'לבקש', תודיע: 'להודיע', תמצא: 'למצוא', תארגן: 'לארגן', תסגור: 'לסגור', תפתח: 'לפתוח', תחפש: 'לחפש', תבשל: 'לבשל',
  תתקן: 'לתקן', תירשם: 'להירשם', תקרא: 'לקרוא', תכבס: 'לכבס', תשטוף: 'לשטוף', תוריד: 'להוריד', תעלה: 'להעלות', תאכל: 'לאכול',
  תרוץ: 'לרוץ', תתאמן: 'להתאמן', תצא: 'לצאת', תחזור: 'לחזור', תשים: 'לשים', תכניס: 'להכניס', תשמור: 'לשמור', תדפיס: 'להדפיס',
  תחליף: 'להחליף', תנסה: 'לנסות', תשתה: 'לשתות', תמחק: 'למחוק', תאסוף_: 'לאסוף', תפקיד: 'להפקיד', תמשוך: 'למשוך', תעבור: 'לעבור',
  תכתבי: 'לכתוב', תבדקי: 'לבדוק', תשלחי: 'לשלוח', תקני: 'לקנות', תעני: 'לענות', תעשי: 'לעשות', תנקי: 'לנקות', תאספי: 'לאסוף',
  תקחי: 'לקחת', תיקחי: 'לקחת', תלכי: 'ללכת', תסעי: 'לנסוע', תיסעי: 'לנסוע', תצאי: 'לצאת', תקראי: 'לקרוא', תלמדי: 'ללמוד',
  תשטפי: 'לשטוף', תסגרי: 'לסגור', תפתחי: 'לפתוח', תפגשי: 'לפגוש', תמשכי: 'למשוך', תעברי: 'לעבור', תכבסי: 'לכבס', תרוצי: 'לרוץ',
  לתקשר: 'להתקשר',
};
// Feminine "תי" forms of the regular ones: תתקשרי, תזמיני, תסדרי...
for (const [k, v] of Object.entries({ ...VERBS })) if (!k.endsWith('י') && !k.includes('_') && !VERBS[`${k}י`]) VERBS[`${k}י`] = v;
delete VERBS['תאסוף_'];

/** Every infinitive a task usually starts with, to split "לקנות חלב ולהתקשר לאמא" into two. */
export const INFINITIVES = new Set([...Object.values(VERBS), 'להתקשר', 'לקנות', 'לשלוח', 'לבדוק', 'לצאת', 'לחזור', 'לגהץ', 'לקפל', 'לתלות', 'לסגור', 'להירשם', 'לזמן', 'לברר', 'לחשוב', 'להתכונן', 'לסכם', 'להזמין', 'לשלם']);

/** Cleans a task title: drops "תזכיר לי" and the like, and turns "תתקשר" into "להתקשר". */
export function cleanTitle(s: string): string {
  let t = s.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 2; i++) t = t.replace(LEAD_FILLER, '').trim();
  const [first, ...rest] = t.split(' ');
  if (VERBS[first]) t = [VERBS[first], ...rest].join(' ');
  return t.replace(/\s+,/g, ',').replace(/^[\s,.:\-]+|[\s,.:\-]+$/g, '').replace(/\s+(עד|עד ל|עד יום|ל|ב|של|עם|ו|גם|את)$/, '').trim();
}

/**
 * A clock time typed or left inside a title ("אוניברסיטת בר אילן 08:45", "פגישה בשעה 14:30").
 * Only a written clock time (with ":" or "בשעה 8.30") counts, so "לקנות 2 חלב" or "ב-3 ילדים" stay as written.
 * Returns the title without the time, and the time, so it can go to the time field.
 */
export function timeInTitle(title: string): { title: string; hour?: number; minute?: number } {
  const tm = takeTime(title);
  if (tm.hour === undefined || !tm.exact) return { title };
  const rest = tm.text.replace(/\s+/g, ' ').trim();
  // "08:00 - 16:00": a range is left for the person to read
  if (/\d{1,2}:\d{2}/.test(rest) || /^[-–]|[-–]$/.test(rest)) return { title };
  const clean = rest.replace(/\s+(בשעה|שעה|ב|ב-|ל|ל-|עד|מ|מ-)$/, '').replace(/^[\s,.:\-–]+|[\s,.:\-–]+$/g, '').trim();
  if (!clean) return { title };
  return { title: clean, hour: tm.hour, minute: tm.minute ?? 0 };
}
