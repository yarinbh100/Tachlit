/**
 * When and where, as people say or dictate them in Hebrew. Shared by the task and event parsers
 * so a sentence is read the same way in every add window. Everything found is cut out of the text,
 * so what is left is only what the task is.
 *
 * Dates: "מחר", "מחרתיים", "הערב", "ביום ראשון הבא", "בשבוע הבא", "בסוף השבוע", "בעוד שבועיים",
 * "בעוד חודש", "5 בינואר", "בחמישה בינואר", "בעשרים ושניים לדצמבר", "ב-1 לחודש", "17/12".
 * Times: everything takeTime reads, plus ranges ("מ-10 עד 12", "בין שלוש לחמש") and
 * relative times ("בעוד שעה", "בעוד 20 דקות", "בעוד חצי שעה").
 * With the clock (now), a time that already passed today moves forward: "ב-8" at 15:00 is 20:00,
 * and "בשעה 14" at 15:00 with no day said is tomorrow.
 */
import { addDays, dayKey, fromKey, HE_MONTHS, monthDayKey } from './dates';
import { HOUR_WORDS, PART_HOUR, takeTime, type DayPart } from './spokenTime';

export type When = {
  text: string;
  date?: string;
  hour?: number;
  minute?: number;
  /** Length, from a range ("מ-10 עד 12"). */
  minutes?: number;
  part?: DayPart;
  /** A 1-11 o'clock said with no part of the day, where both readings are still ahead: worth asking "בבוקר או בערב?". */
  ambiguous?: boolean;
  /** Only a part of the day was said ("מחר בערב"): the hour is a default, worth asking the exact one. */
  partOnly?: boolean;
};

const S = '(?:^|\\s)';
const E = '(?=$|\\s|[.,!?;:])';
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

/** Day numbers said in words, for dates ("בחמישה בינואר", "עשרים ושניים לדצמבר"). */
const DAY_UNITS: [string, number][] = [
  ['אחד', 1], ['אחת', 1], ['שניים', 2], ['שני', 2], ['שתיים', 2], ['שלושה', 3], ['שלוש', 3], ['ארבעה', 4], ['ארבע', 4],
  ['חמישה', 5], ['חמש', 5], ['שישה', 6], ['שש', 6], ['שבעה', 7], ['שבע', 7], ['שמונה', 8], ['תשעה', 9], ['תשע', 9],
];
const DAY_WORDS: Record<string, number> = {};
for (const [w, n] of DAY_UNITS) {
  DAY_WORDS[`עשרים ו${w}`] = 20 + n;
  if (n === 1) DAY_WORDS[`שלושים ו${w}`] = 31;
  // teens: "חמישה עשר", "חמש עשרה", "אחד עשר", "שנים עשר"
  if (n !== 2 || w === 'שניים') DAY_WORDS[`${w} עשר`] = 10 + n;
  DAY_WORDS[`${w} עשרה`] = 10 + n;
}
Object.assign(DAY_WORDS, { 'שנים עשר': 12, 'שתים עשרה': 12, עשרים: 20, שלושים: 30, עשרה: 10, עשר: 10 });
for (const [w, n] of DAY_UNITS) DAY_WORDS[w] ??= n;
const DAY_W = Object.keys(DAY_WORDS).sort((a, b) => b.length - a.length).join('|');
const dayNum = (w: string) => (/^\d+$/.test(w) ? Number(w) : DAY_WORDS[w]);

const HOUR_W = Object.keys(HOUR_WORDS).sort((a, b) => b.length - a.length).join('|');
const hourNum = (w: string) => (/^\d+$/.test(w) ? Number(w) : HOUR_WORDS[w]);

/** Cuts the first match out of the text and hands it over. */
function taker(state: { t: string }) {
  return (re: RegExp, fn: (m: RegExpMatchArray) => boolean | void) => {
    const m = state.t.match(re);
    if (!m) return false;
    if (fn(m) === false) return false;
    state.t = state.t.replace(m[0], ' ');
    return true;
  };
}

/** Speech quirks before reading: dashes, "ב- 8", "הערב" said for "this evening". */
export function normalizeSpoken(input: string): string {
  return ` ${input} `
    .replace(/[–—]/g, '-')
    .replace(/([בלמ])-\s+(?=\d)/g, '$1-')
    // "ב 5 בינואר", "ב 8": a lone prefix letter belongs to the number after it
    .replace(/(^|\s)([בלמ])\s+(?=\d)/g, '$1$2-')
    .replace(/[״"]/g, '״')
    .replace(/(^|\s)בסופ״ש(?=$|\s|[.,!?])/g, '$1בסוף השבוע')
    .replace(/(^|\s)בסופש(?=$|\s|[.,!?])/g, '$1בסוף השבוע')
    // "בערך בשמונה", "בסביבות שבע", "בדיוק ב-8": the time is the time
    .replace(new RegExp(`(^|\\s)(?:בערך|בסביבות|בסביבת|סביבות|סביב|בדיוק|בקירוב)\\s+(?:ב-?|בשעה\\s+)?(?=\\d|(?:${HOUR_W})(?=$|\\s|[.,!?]))`, 'g'), '$1ב')
    // "בשמונה בבוקר בדיוק", "בשבע בערך"
    .replace(new RegExp(`((?:\\d|בבוקר|בערב|בצהריים|בלילה|וחצי|ורבע|${HOUR_W}))\\s+(?:בדיוק|בערך|בקירוב)(?=$|\\s|[.,!?])`, 'g'), '$1')
    // "הערב", "הלילה", "הבוקר" alone mean today, not "ארוחת הערב" or "אחרי הצהריים"
    .replace(/(^|\s)(?<!ארוחת\s)(?<!ארוחות\s)(?<!אחרי\s)(?<!אחר\s)(הערב|הלילה|הבוקר|הצהריים)(?=$|\s|[.,!?])/g, (_m, a, w) => `${a}היום ב${w.slice(1)}`)
    .replace(/\s+/g, ' ');
}

/**
 * Reads the day and time out of a sentence.
 * `today` is the planning day (it moves to tomorrow late at night); `now` is the real clock.
 * `day` is the day a time without a day belongs to (the day picked on the board); a passed hour moves forward only on today.
 */
export function takeWhen(input: string, today: string, now?: Date, day?: string): When {
  const st = { t: normalizeSpoken(input) };
  const take = taker(st);
  const out: When = { text: '' };
  let ambiguous = false;
  let relative = false;

  // 1) A date with a month name first, so "ב-5 בינואר" is not read as five o'clock
  take(new RegExp(`${S}(?:בתאריך\\s+|ב-?|ל-?|ה-?)?(\\d{1,2}|${DAY_W})\\s*(?:ב|ל|של\\s)?(${HE_MONTHS})${E}`), (m) => {
    const d = monthDayKey(dayNum(m[1]), m[2], today);
    if (!d) return false;
    out.date = d;
  });
  // "ב-1 לחודש", "בעשרים לחודש הבא"
  if (!out.date) take(new RegExp(`${S}(?:ב-?|ה-?)?(\\d{1,2}|${DAY_W})\\s+(?:ל|ב)חודש(\\s+הבא)?${E}`), (m) => {
    const n = dayNum(m[1]);
    if (!n || n > 31) return false;
    const t = fromKey(today);
    let y = t.getFullYear(), mo = t.getMonth() + 1;
    if (m[2] || n < t.getDate()) { mo += 1; if (mo > 12) { mo = 1; y += 1; } }
    out.date = `${y}-${String(mo).padStart(2, '0')}-${String(n).padStart(2, '0')}`;
  });

  // 2) A range: "מ-10 עד 12", "מעשר עד שתיים עשרה", "בין שלוש לחמש", "10-12"
  const HT = `(\\d{1,2}(?::\\d{2})?|${HOUR_W})`;
  take(new RegExp(`${S}(?:בין\\s+(?:ה|השעות\\s+)?|מ-?|משעה\\s+|מהשעה\\s+)${HT}\\s*(?:עד\\s+(?:ה|השעה\\s+)?|ל-?|ו-?|-)\\s*${HT}(?:\\s+(בבוקר|בצהריים|בערב|בלילה|אחה״צ|אחרי הצהריים))?${E}`), (m) => {
    const read = (s: string) => { const [h, mm] = s.split(':'); return { h: hourNum(h), m: Number(mm ?? 0) }; };
    const a = read(m[1]), b = read(m[2]);
    if (a.h === undefined || b.h === undefined || a.h > 23 || b.h > 23 || a.m > 59 || b.m > 59) return false;
    const pm = m[3] && /ערב|לילה|אחה|אחרי|צהריים/.test(m[3]);
    let sh = a.h, eh = b.h;
    if (pm && sh < 12) sh += 12;
    else if (!m[3] && sh >= 1 && sh <= 6) sh += 12;
    while (eh * 60 + b.m <= sh * 60 + a.m && eh < 24) eh += 12;
    if (eh >= 24 && !(eh === 24 && b.m === 0)) return false;
    out.hour = sh; out.minute = a.m;
    out.minutes = eh * 60 + b.m - (sh * 60 + a.m);
  });
  // "עד 18" alone, after a start time said elsewhere ("משמרת מחר ב-10 ... עד 18")
  let endAt: { h: number; m: number } | undefined;
  if (out.hour === undefined) take(new RegExp(`${S}עד\\s*(?:השעה\\s*)?(\\d{1,2})(?::(\\d{2}))?${E}`), (m) => {
    endAt = { h: Number(m[1]), m: Number(m[2] ?? 0) };
  });

  // 3) Relative: "בעוד שעה", "בעוד 20 דקות", "בעוד חצי שעה", "בעוד שעה וחצי", "בעוד 3 שעות"
  if (out.hour === undefined) take(new RegExp(`${S}בעוד\\s+(\\d{1,3}\\s*(?:דקות|דקה|דק׳)|רבע\\s+שעה|חצי\\s+שעה|שעה\\s+וחצי|שעה|שעתיים|\\d{1,2}\\s*שעות|(?:עשר|חמש|עשרים|שלושים|ארבעים)\\s+דקות)${E}`), (m) => {
    if (!now) return false;
    const w = m[1].replace(/\s+/g, ' ');
    const words: Record<string, number> = { 'רבע שעה': 15, 'חצי שעה': 30, 'שעה וחצי': 90, שעה: 60, שעתיים: 120, 'עשר דקות': 10, 'חמש דקות': 5, 'עשרים דקות': 20, 'שלושים דקות': 30, 'ארבעים דקות': 40 };
    const n = words[w] ?? (/שעות/.test(w) ? parseInt(w, 10) * 60 : parseInt(w, 10));
    if (!n || n > 24 * 60) return false;
    const at = new Date(now.getTime() + n * 60000);
    out.date = dayKey(at); out.hour = at.getHours(); out.minute = at.getMinutes();
    relative = true;
  });

  // 4) A clock time: 8:45, בשמונה ארבעים וחמש, רבע לתשע, בערב...
  if (out.hour === undefined) {
    const tm = takeTime(st.t);
    st.t = tm.text;
    if (tm.hour !== undefined) { out.hour = tm.hour; out.minute = tm.minute ?? 0; ambiguous = !!tm.ambiguous; }
    out.part = tm.part;
  } else {
    // a part of the day said apart from the range ("מחר בערב מ-7 עד 9" is rare; just drop the word)
    const tm = takeTime(st.t);
    if (tm.hour === undefined && tm.part) st.t = tm.text;
  }

  // 5) The day
  if (!out.date) {
    take(new RegExp(`${S}(?:ל|ב)?מחרתיים${E}`), () => { out.date = addDays(today, 2); })
      || take(new RegExp(`${S}(?:ל|ב)?מחר${E}`), () => { out.date = addDays(today, 1); })
      || take(new RegExp(`${S}(?:ל|ב)?היום${E}`), () => { out.date = today; })
      || take(new RegExp(`${S}בעוד\\s+(\\d+\\s*(?:ימים|יום|שבועות|חודשים)|יומיים|שבוע|שבועיים|חודש|חודשיים)${E}`), (m) => {
        const w = m[1];
        const n = parseInt(w, 10);
        const days = w === 'יומיים' ? 2 : w === 'שבוע' ? 7 : w === 'שבועיים' ? 14
          : /שבועות/.test(w) ? n * 7 : /ימים|יום/.test(w) ? n : 0;
        if (days) { out.date = addDays(today, days); return; }
        const months = w === 'חודש' ? 1 : w === 'חודשיים' ? 2 : n;
        const d = fromKey(today);
        const target = new Date(d.getFullYear(), d.getMonth() + months, d.getDate());
        // 31/1 + a month is the end of February, not 3/3
        if (target.getDate() !== d.getDate()) target.setDate(0);
        out.date = dayKey(target);
      })
      || take(new RegExp(`${S}(?:ב|ל)?(?:תחילת\\s+)?(?:ה)?שבוע\\s+הבא${E}`), () => {
        const cur = fromKey(today).getDay();
        out.date = addDays(today, 7 - cur);
      })
      || take(new RegExp(`${S}(?:ב|ל)?סוף\\s+(?:ה)?שבוע(?:\\s+הזה)?${E}`), () => {
        const cur = fromKey(today).getDay();
        out.date = addDays(today, cur === 6 ? 0 : (5 - cur + 7) % 7);
      })
      || take(new RegExp(`${S}(?:ב|ל)?חודש\\s+הבא${E}`), () => {
        const d = fromKey(today);
        out.date = dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 1));
      })
      // "לפני שבת" is Friday
      || take(new RegExp(`${S}(?:עד\\s+)?לפני\\s+(?:ה)?שבת${E}`), () => {
        const cur = fromKey(today).getDay();
        out.date = addDays(today, cur === 6 ? 6 : 5 - cur);
      })
      // "ביום שני", "עד יום חמישי", "בחמישי", "לשבת"; a bare "שני" is a number or a name ("לתאם עם שני עובדים", "להתקשר לשני")
      || take(new RegExp(`${S}(?:עד\\s+|עד\\s+ל|ל|ב)?(?:(?:יום\\s+(${DAYS.join('|')}))|(?<=(?:^|\\s)(?:(?:עד\\s+)?ב|עד\\s+))(${DAYS.join('|')})|(?<=(?:^|\\s)ל)(שבת))(\\s+הבא|\\s+הקרוב|\\s+בשבוע\\s+הבא)?${E}`), (m) => {
        const day = m[1] ?? m[2] ?? m[3];
        m = [m[0], day, m[4]] as unknown as RegExpMatchArray;
        const cur = fromKey(today).getDay();
        let n = ((DAYS.indexOf(m[1]) - cur + 7) % 7) || 7;
        if (m[2] && /בשבוע/.test(m[2]) && n < 7 - cur) n += 7;
        out.date = addDays(today, n);
      })
      || take(new RegExp(`${S}(?:בתאריך\\s+|ב-?|ל-?|עד\\s+ה?-?)?(\\d{1,2})[/.](0?[1-9]|1[0-2])(?:[/.](\\d{2}|\\d{4}))?${E}`), (m) => {
        const d = fromKey(today);
        const month = Number(m[2]), day = Number(m[1]);
        if (day < 1 || day > 31) return false;
        let y = m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : d.getFullYear();
        if (!m[3] && (month < d.getMonth() + 1 || (month === d.getMonth() + 1 && day < d.getDate()))) y += 1;
        out.date = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      });
  }

  // A part of the day with no time ("מחר בערב")
  if (out.hour === undefined && out.part) { out.hour = PART_HOUR[out.part]; out.minute = 0; out.partOnly = true; }

  // "ארוחת ערב בשמונה" is eight in the evening
  if (ambiguous && out.hour !== undefined && out.hour < 12 && /(ארוחת ערב|מסיבה|מסיבת|הופעה|בירה עם|דרינק)/.test(input)) { out.hour += 12; ambiguous = false; }

  // An end time said apart: length from the start
  if (endAt && out.hour !== undefined) {
    let eh = endAt.h;
    while (eh * 60 + endAt.m <= out.hour * 60 + (out.minute ?? 0) && eh < 24) eh += 12;
    const len = eh * 60 + endAt.m - (out.hour * 60 + (out.minute ?? 0));
    if (len > 0 && len <= 24 * 60) out.minutes = len;
  }

  // With the clock: a time that already passed today moves forward
  if (now && out.hour !== undefined && !relative) {
    const real = dayKey(now);
    const eff = out.date ?? day ?? today;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const at = out.hour * 60 + (out.minute ?? 0);
    if (eff === real && at <= nowMin) {
      if (ambiguous && (out.hour + 12) * 60 + (out.minute ?? 0) > nowMin) out.hour += 12;
      else if (!out.date) out.date = addDays(real, 1);
    }
  }

  if (ambiguous && out.hour !== undefined && out.hour < 24) {
    // both readings must still be ahead (at 15:00, "היום ב-9" can only be the evening)
    const eff = out.date ?? day ?? today;
    const real = now ? dayKey(now) : today;
    const nowMin = now ? now.getHours() * 60 + now.getMinutes() : 0;
    const am = (out.hour % 12) * 60 + (out.minute ?? 0);
    out.ambiguous = !(eff === real && now && am <= nowMin);
  }
  out.text = st.t;
  return out;
}

/** Places for events, and for errands ("לקנות חלב בסופר"). */
const EVENT_PLACES = 'קפה|בית קפה|מסעדת|מסעדה|קניון|סניף|משרד|משרדי|אוניברסיטה|אוניברסיטת|מכללה|מכללת|חדר כושר|חדר|מרפאה|מרפאת|קופת חולים|ספרייה|פארק|בית של|בית ספר|אולם|סטודיו|מספרה|בנק|מלון|בר|פאב|קולנוע|תיאטרון|מגרש|בריכה|ים|חוף';
const ERRAND_PLACES = 'סופרמרקט|סופר פארם|סופר-פארם|סופר|מכולת|שוק|קניון|דואר|סניף הדואר|בנק|מוסך|פארם|בית מרקחת|מרפאה|מרפאת|קופת חולים|ספרייה|חדר כושר|מספרה|איקאה|אייקאה|רמי לוי|שופרסל|ויקטורי|יוחננוף';
const ONLINE: Record<string, string> = { זום: 'זום', טימס: 'Teams', 'גוגל מיט': 'Google Meet', מיט: 'Google Meet' };
export const CITIES = 'תל אביב|תל-אביב|ירושלים|חיפה|נהריה|הרצליה|גלילות|רמת גן|גבעתיים|פתח תקווה|פתח תקוה|ראשון לציון|ראשל״צ|חולון|בת ים|רעננה|כפר סבא|הוד השרון|נתניה|באר שבע|אשדוד|אשקלון|רחובות|מודיעין|עכו|כרמיאל|קריית שמונה|צפת|טבריה|עפולה|נצרת|אילת|רמת השרון|קיסריה|חדרה|יבנה|נס ציונה|לוד|רמלה|ראש העין|קריית אתא|קריית ביאליק|קריית מוצקין|הקריות|יקנעם|זכרון יעקב|שוהם|אור יהודה|בני ברק|גבעת שמואל|קריית אונו|רמת אביב|יפו|מעלות|שלומי|הגליל';
const STOP_NAME = '(?!מחר|היום|בשעה|ב[א-ת]|ל[א-ת]|עד|עם|את|ו[א-ת]|\\d)';

export type TakenPlace = { text: string; place?: string };

/**
 * Finds where: "בקפה ג׳ו", "במשרד בתל אביב", "בזום", "ברחוב הרצל 5", "ליד הבית", "בתל אביב".
 * kind 'task' only takes clear errand places so "לטפל באחת הבעיות בסניף" stays as said.
 */
export function takePlace(input: string, kind: 'task' | 'event'): TakenPlace {
  const st = { t: ` ${input} ` };
  const take = taker(st);
  let place: string | undefined;
  const city = `(?:\\s+ב(${CITIES}))?`;
  // explicit: "במקום X", "בכתובת X", "ליד X", "ברחוב X 5"
  take(new RegExp(`${S}(?:במקום|בכתובת|כתובת|ליד)\\s+([^,.]+?)(?=,|\\.|\\s(?:מחר|מחרתיים|היום|ב-?\\d|בשעה|לשעה|לשעתיים|עד|ביום|בעוד)|\\s*$)`), (m) => { place = m[1].trim(); })
    || take(new RegExp(`${S}ב?(רחוב|שדרות|שד׳)\\s+([א-ת׳'"\\-]+(?:\\s+[א-ת׳'"\\-]+)?)(?:\\s+(\\d{1,4}))?${city}${E}`), (m) => {
      if (/^(מחר|היום)$/.test(m[2])) return false;
      place = [m[1], m[2], m[3]].filter(Boolean).join(' ') + (m[4] ? ` ב${m[4]}` : '');
    })
    || take(new RegExp(`${S}ב(${Object.keys(ONLINE).join('|')})${E}`), (m) => { place = ONLINE[m[1]]; })
    || take(new RegExp(`${S}ב(?:ה)?((?:${kind === 'event' ? EVENT_PLACES : ERRAND_PLACES})(?:\\s+${STOP_NAME}[^\\s,.]+)?)${city}${E}`), (m) => {
      // "בבית של אמא" keeps the name; "בסניף" alone is not a place for a task
      place = m[1].trim() + (m[2] ? ` ב${m[2]}` : '');
    })
    || take(new RegExp(`${S}ב(${CITIES})${E}`), (m) => { place = m[1]; });
  return { text: st.t, place };
}
