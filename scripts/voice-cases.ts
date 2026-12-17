/**
 * Checks how dictated sentences are read: the time goes to the task's time, the title keeps only the task.
 * Run: npx tsx scripts/voice-cases.ts
 */
import { parseQuick } from '../src/store/parse';
import { parseEvent } from '../src/store/parseEvent';
import { parseHabit } from '../src/habits/parseHabit';
import { splitMessage } from '../src/store/router';
import { mergeSegments, withBase } from '../src/components/speechMerge';
import { answer, lineOf, nextAsk, parseRemind, question, startTalk, type Ask, type Talk } from '../src/store/followUp';
import { timeInTitle } from '../src/store/spokenTime';

const today = '2026-12-16'; // Wednesday
const tmr = '2026-12-17';
let bad = 0;
let total = 0;
const hm = (h?: number, m?: number) => (h === undefined ? '-' : `${h}:${String(m ?? 0).padStart(2, '0')}`);
const check = (what: string, got: unknown, want: unknown) => {
  total++;
  if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log(`✗ ${what}\n    got  ${JSON.stringify(got)}\n    want ${JSON.stringify(want)}`); }
};

const tasks: [string, string, string | undefined, string][] = [
  ['תתקשר מחר בשעה 8:45 לג׳וני', 'להתקשר לג׳וני', tmr, '8:45'],
  ['להתקשר לג׳וני מחר ב-8:45', 'להתקשר לג׳וני', tmr, '8:45'],
  ['תתקשר מחר בשעה 08:45 לג׳וני.', 'להתקשר לג׳וני', tmr, '8:45'],
  ['מחר בשמונה ארבעים וחמש להתקשר לג׳וני', 'להתקשר לג׳וני', tmr, '8:45'],
  ['תזכיר לי מחר ברבע לתשע להתקשר לג׳וני', 'להתקשר לג׳וני', tmr, '8:45'],
  ['בשעה 8 45 מחר להתקשר לג׳וני', 'להתקשר לג׳וני', tmr, '8:45'],
  ['תתקשר לג׳וני מחר ב 8 ו 45', 'להתקשר לג׳וני', tmr, '8:45'],
  ['מחר בשעה שמונה וארבעים וחמש דקות להתקשר', 'להתקשר', tmr, '8:45'],
  ['תתקשר מחר בשעה שמונה ורבע לג׳וני', 'להתקשר לג׳וני', tmr, '8:15'],
  ['תזכירי לי מחר ב-8.45 לשלוח מייל לרו״ח', 'לשלוח מייל לרו״ח', tmr, '8:45'],
  ['מחר בשמונה וחצי בבוקר לקנות חלב', 'לקנות חלב', tmr, '8:30'],
  ['בעשרים לשמונה מחר לצאת לעבודה', 'לצאת לעבודה', tmr, '7:40'],
  ['מחר בשעה תשע ועשרים לשלוח הצעת מחיר', 'לשלוח הצעת מחיר', tmr, '9:20'],
  ['להתקשר לג׳וני מחר בשעה 20:45', 'להתקשר לג׳וני', tmr, '20:45'],
  ['תזכיר לי להוציא את הכלב בעוד יומיים בשבע בערב', 'להוציא את הכלב', '2026-12-18', '19:00'],
  ['אני צריך לשלם חשבון חשמל ביום חמישי ב-10', 'לשלם חשבון חשמל', tmr, '10:00'],
  ['תקבע תור לרופא שיניים ביום ראשון בעשר וחצי', 'לקבוע תור לרופא שיניים', '2026-12-20', '10:30'],
  ['משימה חדשה: לסדר את המחסן מחר אחה"צ', 'לסדר את המחסן', tmr, '16:00'],
  ['מחר ב-3 וחצי לאסוף את הילד', 'לאסוף את הילד', tmr, '15:30'],
  ['אל תשכח לקנות פרחים מחר בצהריים', 'לקנות פרחים', tmr, '13:00'],
  ['פגישה עם הספק ב-17.12 בשעה 14:30', 'פגישה עם הספק', tmr, '14:30'],
  ['לקנות 2 חלב מחר', 'לקנות 2 חלב', tmr, '-'],
  ['לקנות מתנה מאחת החנויות מחר', 'לקנות מתנה מאחת החנויות', tmr, '-'],
  ['ללמוד שעה אחת למבחן', 'ללמוד שעה אחת למבחן', undefined, '-'],
  ['לטפל באחת הבעיות בסניף', 'לטפל באחת הבעיות בסניף', undefined, '-'],
  ['להגיש עבודה ב-28 בינואר', 'להגיש עבודה', '2027-01-28', '-'],
  ['לחדש דרכון 3 במרץ בעשר', 'לחדש דרכון', '2027-03-03', '10:00'],
  ['לקנות מתנה ל-20 בדצמבר', 'לקנות מתנה', '2026-12-20', '-'],
];
for (const [s, title, date, time] of tasks) {
  const p = parseQuick(s, today);
  check(`task "${s}"`, [p.title, p.date, hm(p.hour, p.minute)], [title, date, time]);
}

const msg = 'צריך להתקשר לג׳וני מחר בשעה 8:45 ואז לקנות חלב בערב וגם לשלוח מייל לספק ביום חמישי ב-10:30';
check('voice message split', splitMessage(msg).map((l) => { const p = parseQuick(l, today); return [p.title, hm(p.hour, p.minute)]; }),
  [['להתקשר לג׳וני', '8:45'], ['לקנות חלב', '19:00'], ['לשלוח מייל לספק', '10:30']]);
check('split keeps dates with a dot', splitMessage('לשלם ארנונה ב-17.12. לקנות לחם').length, 2);

const events: [string, string, string, string, number | undefined][] = [
  ['פגישה עם דני מחר בשלוש וחצי בקפה ג׳ו לשעה', 'פגישה עם דני', tmr, '15:30', 60],
  ['אירוע לג׳וני ב-5 בינואר ב-18:00', 'אירוע לג׳וני', '2027-01-05', '18:00', undefined],
  ['תוסיף אירוע ב5 לינואר אירוע לג׳וני', 'אירוע לג׳וני', '2027-01-05', '-', undefined],
  ['יום הולדת לאמא 12 בפברואר בשמונה בערב', 'יום הולדת לאמא', '2027-02-12', '20:00', undefined],
  ['פגישה עם ג׳וני מחר בשעה 8:45', 'פגישה עם ג׳וני', tmr, '8:45', undefined],
  ['משמרת מחר מ-10 עד 18', 'משמרת', tmr, '10:00', 480],
  ['אימון מחר ב-7.15 בבוקר לשעה', 'אימון', tmr, '7:15', 60],
  ['תור לרופא ב-17.12 ברבע לעשר', 'תור לרופא', tmr, '9:45', undefined],
  ['קפה עם נועה מחרתיים בארבע ארבעים וחמש', 'קפה עם נועה', '2026-12-18', '16:45', undefined],
  ['יום הולדת לאבא בתאריך 20/12 בערב', 'יום הולדת לאבא', '2026-12-20', '19:00', undefined],
];
for (const [s, title, date, time, len] of events) {
  const p = parseEvent(s, today);
  check(`event "${s}"`, [p.title, p.date, hm(p.hour, p.minute), p.minutes], [title, date, time, len]);
}

const habits: [string, string, number | undefined][] = [
  ['לנקות את המטבח כל יום שישי בבוקר, תזכיר לי בתשע', 'לנקות את המטבח', 9],
  ['לקרוא 10 עמודים לפני השינה, תזכיר לי ב-22:30', 'לקרוא', 22],
  ['ללכת לחדר כושר בימי שני ורביעי תזכיר לי בשבע בערב', 'ללכת לחדר כושר', 19],
  ['מדיטציה כל בוקר בשעה 7:15', 'מדיטציה', 7],
];
for (const [s, name, at] of habits) {
  const p = parseHabit(s);
  check(`habit "${s}"`, [p.name, p.remindAt], [name, at]);
}

// Spoken the way people really dictate, with the clock at Wednesday 16/12 15:00.
const now = new Date(2026, 11, 16, 15, 0);
type Extra = { place?: string; minutes?: number; priority?: number; person?: string };
const spoken: [string, string, string | undefined, string, Extra?][] = [
  ['אממ תזכיר לי בבקשה מחר בשמונה בבוקר להתקשר לאמא', 'להתקשר לאמא', tmr, '8:00'],
  ['אוקיי אז תזכיר לי מחר להתקשר לבנק', 'להתקשר לבנק', tmr, '-'],
  ['תזכיר לי מחר בבוקר שאני צריך להביא את המחשב', 'להביא את המחשב', tmr, '9:00'],
  ['תרשום לי משימה לסדר את המחסן ביום חמישי', 'לסדר את המחסן', tmr, '-'],
  ['שים לי תזכורת לשלם חשבון מים בעוד יומיים', 'לשלם חשבון מים', '2026-12-18', '-'],
  ['תעשה לי תזכורת לקבוע תור לספר', 'לקבוע תור לספר', undefined, '-'],
  ['תתקשרי לאמא מחר בערב', 'להתקשר לאמא', tmr, '19:00'],
  ['תלך מחר לדואר בעשר', 'ללכת לדואר', tmr, '10:00'],
  ['תיקח את הרכב למוסך ביום שני בשמונה בבוקר', 'לקחת את הרכב למוסך', '2026-12-21', '8:00'],
  ['תעדכן את הצוות על המשמרות מחר בשבע וחצי בערב', 'לעדכן את הצוות על המשמרות', tmr, '19:30'],
  // "הערב", "הלילה", relative times
  ['הערב לקנות חלב', 'לקנות חלב', today, '19:00'],
  ['לקנות חלב הערב', 'לקנות חלב', today, '19:00'],
  ['הלילה לשלוח את הדוח', 'לשלוח את הדוח', today, '21:00'],
  ['לבשל ארוחת הערב לילדים', 'לבשל ארוחת הערב לילדים', undefined, '-'],
  ['בעוד שעה להוציא את הכביסה', 'להוציא את הכביסה', today, '16:00'],
  ['בעוד 20 דקות להתקשר לספק', 'להתקשר לספק', today, '15:20'],
  ['בעוד חצי שעה לצאת מהבית', 'לצאת מהבית', today, '15:30'],
  ['בעוד שעתיים לאסוף את הילדים', 'לאסוף את הילדים', today, '17:00'],
  ['בעוד רבע שעה לכבות את התנור', 'לכבות את התנור', today, '15:15'],
  // A time that already passed today moves to the evening, or to tomorrow
  ['היום ב-8 לסגור קופה', 'לסגור קופה', today, '20:00'],
  ['היום בשמונה לסגור קופה', 'לסגור קופה', today, '20:00'],
  ['בשמונה עשרים ושלוש לקחת כדור', 'לקחת כדור', undefined, '20:23'],
  ['להתקשר לספק בשעה 14', 'להתקשר לספק', tmr, '14:00'],
  ['בשתיים עשרה וחצי לאכול צהריים', 'לאכול צהריים', tmr, '12:30'],
  ['לקחת כדור בחצות', 'לקחת כדור', tmr, '0:00'],
  ['מחר ב-8 לפתוח את הסניף', 'לפתוח את הסניף', tmr, '8:00'],
  ['מחר 8 בבוקר לפתוח את הסניף', 'לפתוח את הסניף', tmr, '8:00'],
  ['תזכיר לי ברבע ל 9 בערב לשלוח הודעה', 'לשלוח הודעה', undefined, '20:45'],
  ['להתקשר לספק בשעה שתיים בצהריים', 'להתקשר לספק', undefined, '-14'],
  ['בתשע בערב לשלוח את הסיכום', 'לשלוח את הסיכום', undefined, '21:00'],
  ['מחר בשבע לעבור על המלאי', 'לעבור על המלאי', tmr, '7:00'],
  ['לצאת לריצה מחר בשש וחצי בבוקר', 'לצאת לריצה', tmr, '6:30'],
  // Days
  ['ביום ראשון הבא לשלם ארנונה', 'לשלם ארנונה', '2026-12-20', '-'],
  ['בשבוע הבא לחדש ביטוח רכב', 'לחדש ביטוח רכב', '2026-12-20', '-'],
  ['בסוף השבוע לנקות את הדירה', 'לנקות את הדירה', '2026-12-18', '-'],
  ['בסופ"ש לנקות את הדירה', 'לנקות את הדירה', '2026-12-18', '-'],
  ['בעוד שבועיים לבדוק ציונים', 'לבדוק ציונים', '2026-12-30', '-'],
  ['בעוד חודש לחדש מנוי', 'לחדש מנוי', '2027-01-16', '-'],
  ['בעוד 3 ימים להחזיר ספר לספרייה', 'להחזיר ספר לספרייה', '2026-12-19', '-'],
  ['ב 5 בינואר לשלם מס הכנסה', 'לשלם מס הכנסה', '2027-01-05', '-'],
  ['בחמישה בינואר לשלם מס הכנסה', 'לשלם מס הכנסה', '2027-01-05', '-'],
  ['בעשרים ושניים לדצמבר לקנות מתנה לאמא', 'לקנות מתנה לאמא', '2026-12-22', '-'],
  ['ב-1 לחודש לשלם שכירות', 'לשלם שכירות', '2027-01-01', '-'],
  ['להגיש את העבודה עד יום חמישי', 'להגיש את העבודה', tmr, '-'],
  ['לשלם ביטוח לאומי עד ה-20/12', 'לשלם ביטוח לאומי', '2026-12-20', '-'],
  // Ranges and lengths
  ['מחר מעשר עד שתיים עשרה ללמוד למבחן', 'ללמוד למבחן', tmr, '10:00', { minutes: 120 }],
  ['ללמוד למבחן מחר מ-10 עד 12', 'ללמוד למבחן', tmr, '10:00', { minutes: 120 }],
  ['מחר בין שלוש לחמש לסדר ניירת', 'לסדר ניירת', tmr, '15:00', { minutes: 120 }],
  ['לרוץ מחר בשש בבוקר למשך שעה', 'לרוץ', tmr, '6:00', { minutes: 60 }],
  ['לקרוא מחר בערב למשך 45 דקות', 'לקרוא', tmr, '19:00', { minutes: 45 }],
  // Places
  ['לקנות חלב בסופר', 'לקנות חלב', undefined, '-', { place: 'סופר' }],
  ['להביא מפתחות לסניף בגלילות מחר בתשע', 'להביא מפתחות לסניף', tmr, '9:00', { place: 'גלילות' }],
  ['לקנות פרחים בקניון עזריאלי מחר', 'לקנות פרחים', tmr, '-', { place: 'קניון עזריאלי' }],
  ['להפקיד צ׳ק בבנק מחר בבוקר', 'להפקיד צ׳ק', tmr, '9:00', { place: 'בנק' }],
  ['לאסוף חבילה מהדואר מחר', 'לאסוף חבילה מהדואר', tmr, '-'],
  ['לטפל באחת הבעיות בסניף', 'לטפל באחת הבעיות בסניף', undefined, '-'],
  // Words that only look like a day or a time
  ['לתאם עם עוד שני עובדים', 'לתאם עם עוד שני עובדים', undefined, '-'],
  ['להתקשר לשני מחר', 'להתקשר לשני', tmr, '-'],
  ['ללמוד עוד שעה למבחן', 'ללמוד עוד שעה למבחן', undefined, '-'],
  ['לקרוא פרק אחד בספר', 'לקרוא פרק אחד בספר', undefined, '-'],
  ['לקנות 6 ביצים', 'לקנות 6 ביצים', undefined, '-'],
  ['להחליף מים לפרחים כל יומיים', 'להחליף מים לפרחים כל יומיים', undefined, '-'],
  ['לשלוח לו את המסמך בשבע עשרה', 'לשלוח לו את המסמך', undefined, '17:00'],
  ['לשטוף את הרכב לפני שבת', 'לשטוף את הרכב', '2026-12-18', '-'],
  ['להגיש עד חמישי', 'להגיש', tmr, '-'],
  ['להזמין שולחן לשבת בערב', 'להזמין שולחן', '2026-12-19', '19:00'],
  ['להתקשר לספק ב 8 ו 45 בבוקר', 'להתקשר לספק', tmr, '8:45'],
  // Priority, people, amounts that stay in the title
  ['לשלוח הצעת מחיר דחוף', 'לשלוח הצעת מחיר', undefined, '-', { priority: 2 }],
  ['בדחיפות להתקשר לבנק', 'להתקשר לבנק', undefined, '-', { priority: 2 }],
  ['להתקשר לג\'וני מחר בשמונה', "להתקשר לג'וני", tmr, '8:00', { person: 'ג׳וני' }],
  ['לקנות 3 קילו תפוזים מחר', 'לקנות 3 קילו תפוזים', tmr, '-'],
  ['לשלם 200 שקל לועד הבית מחר', 'לשלם 200 שקל לועד הבית', tmr, '-'],
];
for (const [s, title, date, time, x] of spoken) {
  const p = parseQuick(s, today, ['ג׳וני', 'אמא'], undefined, now);
  // '-14' means "14:00 on whichever day"
  const t = time.startsWith('-') && time.length > 1 ? `${time.slice(1)}:00` : time;
  const got: unknown[] = [p.title, time.startsWith('-') && time.length > 1 ? 'any' : p.date, hm(p.hour, p.minute)];
  const want: unknown[] = [title, time.startsWith('-') && time.length > 1 ? 'any' : date, t];
  if (x) { got.push(Object.fromEntries(Object.keys(x).map((k) => [k, k === 'person' ? p.personName : (p as any)[k]]))); want.push(x); }
  check(`spoken "${s}"`, got, want);
}

const split: [string, string[]][] = [
  ['לקנות חלב ולהתקשר לאמא', ['לקנות חלב', 'להתקשר לאמא']],
  ['לקנות חלב ולחם', ['לקנות חלב ולחם']],
  ['לקנות חלב וגם לחם', ['לקנות חלב וגם לחם']],
  ['להתקשר לספק מחר ב-9 ואז פגישה עם דני ביום חמישי', ['להתקשר לספק מחר ב-9', 'פגישה עם דני ביום חמישי']],
  ['לשלוח מייל לרו״ח ותזכיר לי גם לקנות מתנה לאמא', ['לשלוח מייל לרו״ח', 'גם לקנות מתנה לאמא']],
];
for (const [s, want] of split) check(`split "${s}"`, splitMessage(s), want);

const spokenEvents: [string, string, string, string, number | undefined, string | undefined][] = [
  ['פגישה עם רואה החשבון במשרד בתל אביב מחר בעשר', 'פגישה עם רואה החשבון', tmr, '10:00', undefined, 'משרד בתל אביב'],
  ['ארוחת ערב עם ההורים במסעדה בנהריה ביום שישי בשמונה', 'ארוחת ערב עם ההורים', '2026-12-18', '20:00', undefined, 'מסעדה בנהריה'],
  ['פגישה בזום עם הספק מחר ב-11', 'פגישה עם הספק', tmr, '11:00', undefined, 'זום'],
  ['תור לרופא שיניים ברחוב הרצל 5 מחר ב-9', 'תור לרופא שיניים', tmr, '9:00', undefined, 'רחוב הרצל 5'],
  ['פגישה עם דני בשמונה', 'פגישה עם דני', today, '20:00', undefined, undefined],
  ['משמרת מחר מ-10 עד 18', 'משמרת', tmr, '10:00', 480, undefined],
  ['משמרת בשבת בין שמונה לארבע', 'משמרת', '2026-12-19', '8:00', 480, undefined],
  ['תוסיף ליומן פגישת צוות ביום ראשון ב-9 למשך שעה', 'פגישת צוות', '2026-12-20', '9:00', 60, undefined],
  ['הופעה הערב', 'הופעה', today, '19:00', undefined, undefined],
  ['שיחה עם הבנק בעוד שעה', 'שיחה עם הבנק', today, '16:00', undefined, undefined],
];
for (const [s, title, date, time, len, place] of spokenEvents) {
  const p = parseEvent(s, today, now);
  check(`spoken event "${s}"`, [p.title, p.date ?? today, hm(p.hour, p.minute), p.minutes, p.place], [title, date, time, len, place]);
}

// What the browser hands over: repeated results (Chrome on Android), overlaps, and text kept across a restart
const merges: [string[], string][] = [
  [['להתקשר', 'להתקשר לג׳וני', 'להתקשר לג׳וני מחר בשעה 8:45'], 'להתקשר לג׳וני מחר בשעה 8:45'],
  [['להתקשר לג׳וני', ' מחר בשעה 8:45'], 'להתקשר לג׳וני מחר בשעה 8:45'],
  [['להתקשר לג׳וני מחר', 'לג׳וני מחר בשעה 8:45'], 'להתקשר לג׳וני מחר בשעה 8:45'],
  [['לקנות חלב', 'לקנות חלב'], 'לקנות חלב'],
  [['תזכיר לי ב- 8', ' לקנות חלב'], 'תזכיר לי ב-8 לקנות חלב'],
  [['', '  ', 'מחר'], 'מחר'],
];
for (const [segs, want] of merges) check(`merge ${JSON.stringify(segs)}`, mergeSegments(segs), want);
check('restart keeps what was said', withBase('להתקשר לג׳וני מחר', 'בשעה 8:45'), 'להתקשר לג׳וני מחר בשעה 8:45');

// The voice conversation: only what is missing is asked, and the answers finish the sentence
const talkNow = new Date(2026, 11, 16, 10, 0);
const run = (kind: 'task' | 'event', first: string, replies: string[]) => {
  let t: Talk = startTalk(kind, first);
  const asked: Ask[] = [];
  for (const r of replies) { const a = nextAsk(t, today, talkNow); if (!a) break; asked.push(a); t = answer(t, a, r, today, talkNow); }
  const q = parseQuick(lineOf(t), today, [], undefined, talkNow);
  return { asked, more: nextAsk(t, today, talkNow) ?? null, date: t.noDate ? '' : q.date ?? today, time: hm(q.hour, q.minute), remind: t.remind ?? null, title: q.title };
};
check('talk: trash, tomorrow 5:45, evening, quarter', run('task', 'לזרוק את הזבל', ['מחר ב-5:45', 'בערב', 'רבע שעה לפני']), { asked: ['when', 'part', 'remind'], more: null, date: tmr, time: '17:45', remind: 15, title: 'לזרוק את הזבל' });
check('talk: all said up front asks nothing', run('task', 'לזרוק את הזבל מחר ב-17:45', []), { asked: [], more: null, date: tmr, time: '17:45', remind: null, title: 'לזרוק את הזבל' });
check('talk: no date', run('task', 'לקנות חלב', ['בלי תאריך']), { asked: ['when'], more: null, date: '', time: '-', remind: null, title: 'לקנות חלב' });
check('talk: morning', run('task', 'להתקשר לספק מחר ב-9', ['בבוקר', 'לא צריך']), { asked: ['part', 'remind'], more: null, date: tmr, time: '9:00', remind: 0, title: 'להתקשר לספק' });
// 17/12: a day with no hour asks the hour; a part of the day alone asks the exact hour
check('talk: tomorrow shopping asks the hour', run('task', 'מחר ללכת לקניות', ['בשש בערב', 'לא צריך']), { asked: ['hour', 'remind'], more: null, date: tmr, time: '18:00', remind: 0, title: 'ללכת לקניות' });
check('talk: "אני רוצה מחר ללכת לקניות"', run('task', 'אני רוצה מחר ללכת לקניות', ['17:30', 'רבע שעה לפני']), { asked: ['hour', 'remind'], more: null, date: tmr, time: '17:30', remind: 15, title: 'ללכת לקניות' });
check('talk: a day then the hour', run('task', 'לקנות חלב', ['מחר', 'בשמונה', 'בבוקר', 'לא']), { asked: ['when', 'hour', 'part', 'remind'], more: null, date: tmr, time: '8:00', remind: 0, title: 'לקנות חלב' });
check('talk: evening asks which hour', run('task', 'מחר ללכת לקניות', ['בערב', '19:00', 'שעה לפני']), { asked: ['hour', 'exact', 'remind'], more: null, date: tmr, time: '19:00', remind: 60, title: 'ללכת לקניות' });
check('talk: evening, said "שמונה"', run('task', 'מחר ללכת לקניות', ['בערב', 'שמונה', 'לא']), { asked: ['hour', 'exact', 'remind'], more: null, date: tmr, time: '20:00', remind: 0, title: 'ללכת לקניות' });
check('talk: evening, said "שבע וחצי"', run('task', 'מחר ללכת לקניות', ['בערב', 'שבע וחצי', 'לא']).time, '19:30');
check('talk: "מחר בערב" up front asks which hour', run('task', 'מחר בערב לקנות מתנה', ['20:00', 'לא']), { asked: ['exact', 'remind'], more: null, date: tmr, time: '20:00', remind: 0, title: 'לקנות מתנה' });
check('talk: morning, "לא משנה" keeps 9', run('task', 'מחר ללכת לקניות', ['בבוקר', 'לא משנה', 'לא']), { asked: ['hour', 'exact', 'remind'], more: null, date: tmr, time: '9:00', remind: 0, title: 'ללכת לקניות' });
check('talk: "בלי שעה" leaves no time and nothing in the name', run('task', 'מחר ללכת לקניות', ['בלי שעה']), { asked: ['hour'], more: null, date: tmr, time: '-', remind: null, title: 'ללכת לקניות' });
check('talk: "לא משנה" to the hour', run('task', 'מחר ללכת לקניות', ['לא משנה']), { asked: ['hour'], more: null, date: tmr, time: '-', remind: null, title: 'ללכת לקניות' });
check('talk: filler in an answer stays out of the name', run('task', 'מחר ללכת לקניות', ['בערך בשש בערב', 'לא']), { asked: ['hour', 'remind'], more: null, date: tmr, time: '18:00', remind: 0, title: 'ללכת לקניות' });
check('talk: filler in the day answer', run('task', 'לקנות חלב', ['מחר אני חושב', '22:15', 'לא']), { asked: ['when', 'hour', 'remind'], more: null, date: tmr, time: '22:15', remind: 0, title: 'לקנות חלב' });
check('talk: day and hour in one answer', run('task', 'לקנות חלב', ['מחר בשבע בערב', 'לא']), { asked: ['when', 'remind'], more: null, date: tmr, time: '19:00', remind: 0, title: 'לקנות חלב' });
check('talk: punctuation from speech', run('task', 'לקנות חלב', ['מחר.', 'בשבע בערב.', 'לא, תודה.']), { asked: ['when', 'hour', 'remind'], more: null, date: tmr, time: '19:00', remind: 0, title: 'לקנות חלב' });
check('talk: "08:45" with a zero is the morning', run('task', 'לקנות חלב', ['מחר', '08:45', 'לא']), { asked: ['when', 'hour', 'remind'], more: null, date: tmr, time: '8:45', remind: 0, title: 'לקנות חלב' });
check('talk: inbox asks no hour', run('task', 'לקנות חלב לאיסוף', []).asked, []);
check('talk: in an hour', run('task', 'מחר להתקשר לבנק', ['בעוד שעה', 'לא']).time, '11:00');
check('talk: "שמונה" alone at 10:00, tomorrow, asks morning or evening', run('task', 'מחר לקנות חלב', ['שמונה', 'בערב', 'לא']), { asked: ['hour', 'part', 'remind'], more: null, date: tmr, time: '20:00', remind: 0, title: 'לקנות חלב' });
check('talk: event evening asks which hour', run('event', 'פגישה עם דני מחר', ['בערב', '20:00']).asked, ['hour', 'exact']);
{
  const t = answer(startTalk('task', 'מחר ללכת לקניות'), 'hour', 'בערב', today, talkNow);
  const q = question('exact', t, today, talkNow);
  check('question: which hour in the evening', [q.text, q.options, q.clip], ['באיזו שעה בערב?', ['18:00', '19:00', '20:00', 'לא משנה'], 'exact-evening']);
  const t2 = answer(startTalk('task', 'מחר ללכת לקניות'), 'hour', 'בבוקר', today, talkNow);
  check('question: which hour in the morning', question('exact', t2, today, talkNow).clip, 'exact-morning');
  check('question: hour options for a task', question('hour', startTalk('task', 'x'), today).options, ['בבוקר', 'בצהריים', 'בערב', 'בלי שעה']);
  check('question: when, as recorded', question('when', startTalk('task', 'x'), today).text, 'מתי תרצה לבצע את זה?');
  check('question: remind, as recorded', question('remind', startTalk('task', 'x'), today).text, 'להזכיר לך מראש?');
}
check('talk: event asks day and hour', run('event', 'פגישה עם דני', ['ביום ראשון', 'ב-14:00']).asked, ['when', 'hour']);
for (const [said, min] of [['רבע שעה לפני', 15], ['שעה לפני', 60], ['עשר דקות', 10], ['לא צריך', 0], ['כן', 10], ['חצי שעה', 30], ['20 דקות לפני', 20], ['לא, תודה', 0], ['לא.', 0], ['יום לפני', 1440], ['שלושים דקות', 30], ['ארבעים וחמש דקות', 45], ['שעתיים לפני', 120]] as [string, number][]) check(`remind "${said}"`, parseRemind(said), min);

// 17/12: every way Yarin may say it. The time goes to the time, the name keeps only what the task is.
const phrasings: [string, string, string, string][] = [
  ['מחר ללכת לקניות בשש בערב', 'ללכת לקניות', tmr, '18:00'],
  ['אני רוצה מחר ללכת לקניות בשש', 'ללכת לקניות', tmr, '18:00'],
  ['אני רוצה ללכת מחר לקניות בשעה שש בערב', 'ללכת לקניות', tmr, '18:00'],
  ['ללכת לקניות מחר בשעה 18:00', 'ללכת לקניות', tmr, '18:00'],
  ['ללכת לקניות מחר ב-6 בערב', 'ללכת לקניות', tmr, '18:00'],
  ['מחר בערב בשבע ללכת לקניות', 'ללכת לקניות', tmr, '19:00'],
  ['מחר בסביבות שבע בערב ללכת לקניות', 'ללכת לקניות', tmr, '19:00'],
  ['מחר בערך בשמונה ללכת לקניות', 'ללכת לקניות', tmr, '8:00'],
  ['מחר בשעה שמונה בבוקר בדיוק להתקשר למוסך', 'להתקשר למוסך', tmr, '8:00'],
  ['תרשום לי לקנות חלב היום בחמש', 'לקנות חלב', today, '17:00'],
  ['תכניס לי משימה להתקשר לאמא בשמונה בערב', 'להתקשר לאמא', today, '20:00'],
  ['שים לי תזכורת לשלם ארנונה ביום ראשון בעשר בבוקר', 'לשלם ארנונה', '2026-12-20', '10:00'],
  ['תזכיר לי בעוד חצי שעה להוציא את הכביסה', 'להוציא את הכביסה', today, '10:30'],
  ['תזכיר לי בעוד שעה וחצי לצאת מהבית', 'לצאת מהבית', today, '11:30'],
  ['להגיש את העבודה עד יום חמישי בשתיים בצהריים', 'להגיש את העבודה', tmr, '14:00'],
  ['ביום שישי בבוקר לנקות את הבית', 'לנקות את הבית', '2026-12-18', '9:00'],
  ['לנקות את הבית ביום שישי בתשע וחצי', 'לנקות את הבית', '2026-12-18', '9:30'],
  ['מחרתיים בשתיים ועשרים להתקשר לבנק', 'להתקשר לבנק', '2026-12-18', '14:20'],
  ['תתקשר לרואה החשבון מחר ברבע לעשר', 'להתקשר לרואה החשבון', tmr, '9:45'],
  ['לאסוף את הילדים היום בארבע ורבע', 'לאסוף את הילדים', today, '16:15'],
  ['ב-22:30 לקחת כדור', 'לקחת כדור', today, '22:30'],
  ['לקחת כדור ב 22 30', 'לקחת כדור', today, '22:30'],
  ['לקחת כדור בעשר וחצי בלילה', 'לקחת כדור', today, '22:30'],
  ['להתקשר לדני בשעה 11', 'להתקשר לדני', today, '11:00'],
  ['לשלוח מייל ללקוח מחר בבוקר', 'לשלוח מייל ללקוח', tmr, '9:00'],
  ['לשלוח מייל ללקוח מחר בצהריים', 'לשלוח מייל ללקוח', tmr, '13:00'],
  ['לשלוח מייל ללקוח מחר אחרי הצהריים', 'לשלוח מייל ללקוח', tmr, '16:00'],
  ['לקבוע פגישה עם יוסי בשבוע הבא', 'לקבוע פגישה עם יוסי', '2026-12-20', '-'],
  ['לקנות 2 חלב ו-3 לחמים מחר', 'לקנות 2 חלב ו-3 לחמים', tmr, '-'],
  ['אוניברסיטת בר אילן מחר 08:45', 'אוניברסיטת בר אילן', tmr, '8:45'],
  ['הרצאה באוניברסיטה מחר בשמונה ארבעים וחמש', 'הרצאה באוניברסיטה', tmr, '8:45'],
  ['אל תשכח מחר בשבע וחצי להוציא את הכלב', 'להוציא את הכלב', tmr, '7:30'],
  ['לבדוק את המלאי בסניף מחר בעשר', 'לבדוק את המלאי בסניף', tmr, '10:00'],
  ['ללמוד למבחן היום מ-4 עד 6', 'ללמוד למבחן', today, '16:00'],
  ['לסיים את המצגת עד מחר בשתיים עשרה', 'לסיים את המצגת', tmr, '12:00'],
  ['לבדוק בדיוק כמה עולה הביטוח', 'לבדוק בדיוק כמה עולה הביטוח', today, '-'],
];
for (const [s, title, date, time] of phrasings) {
  const p = parseQuick(s, today, [], undefined, talkNow);
  check(`phrasing "${s}"`, [p.title, p.date ?? today, hm(p.hour, p.minute)], [title, date, time]);
}
check('talk: "בערך בשבע בערב" as the answer', run('task', 'מחר ללכת לקניות', ['בערך בשבע בערב', 'לא']), { asked: ['hour', 'remind'], more: null, date: tmr, time: '19:00', remind: 0, title: 'ללכת לקניות' });
check('talk: "אחרי הצהריים" as the answer asks which hour', run('task', 'מחר ללכת לקניות', ['אחרי הצהריים', '16:30', 'לא']), { asked: ['hour', 'exact', 'remind'], more: null, date: tmr, time: '16:30', remind: 0, title: 'ללכת לקניות' });

// A clock time left in a task's name goes to its time (the edit window, and tasks already saved that way)
const titled: [string, string, string][] = [
  ['אוניברסיטת בר אילן 08:45', 'אוניברסיטת בר אילן', '8:45'],
  ['פגישה בשעה 14:30', 'פגישה', '14:30'],
  ['להתקשר בשעה 8.30 לאמא', 'להתקשר לאמא', '8:30'],
  ['לצאת ב 10:00', 'לצאת', '10:00'],
  ['הרצאה 9:15 בערב', 'הרצאה', '21:15'],
  ['לקנות 2 חלב', 'לקנות 2 חלב', '-'],
  ['ב-17.12 לשלם', 'ב-17.12 לשלם', '-'],
  ['משמרת 08:00-16:00', 'משמרת 08:00-16:00', '-'],
  ['משמרת 08:00 - 16:00', 'משמרת 08:00 - 16:00', '-'],
  ['08:45', '08:45', '-'],
  ['לקנות 3 ביצים', 'לקנות 3 ביצים', '-'],
];
for (const [s, title, time] of titled) { const x = timeInTitle(s); check(`title time "${s}"`, [x.title, hm(x.hour, x.minute)], [title, time]); }

// 17/12: a day picked on the board before the plus counts as the day: only the hour is asked, not "when".
const mon = '2026-12-21';
check('picked day, no day said', nextAsk(startTalk('task', 'לזרוק את הזבל', mon), today), 'hour');
check('no picked day, no day said', nextAsk(startTalk('task', 'לזרוק את הזבל'), today), 'when');
check('picked day, hour said', nextAsk(startTalk('task', 'לזרוק את הזבל ב-9 בבוקר', mon), today), undefined);
// At 11:00, "ב-8 בבוקר" on a picked Monday stays Monday 8:00 (it moves to tomorrow only when the day is today).
const at11 = new Date(2026, 11, 16, 11, 0);
{ const p = parseQuick('לקנות חלב ב-8 בבוקר', today, [], undefined, at11, mon); check('picked day, passed hour', [p.date, hm(p.hour, p.minute)], [undefined, '8:00']); }
{ const p = parseQuick('לקנות חלב ב-8 בבוקר', today, [], undefined, at11); check('no picked day, passed hour', [p.date, hm(p.hour, p.minute)], [tmr, '8:00']); }
{ const p = parseQuick('לקנות חלב מחר', today, [], undefined, at11, mon); check('picked day, other day said', p.date, tmr); }
check('picked day, event', nextAsk(startTalk('event', 'פגישה עם דני', mon), today), 'hour');

console.log(bad ? `${bad} of ${total} wrong` : `all good (${total})`);
process.exit(bad ? 1 : 0);
