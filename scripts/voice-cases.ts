/**
 * Checks how dictated sentences are read: the time goes to the task's time, the title keeps only the task.
 * Run: npx tsx scripts/voice-cases.ts
 */
import { parseQuick } from '../src/store/parse';
import { parseEvent } from '../src/store/parseEvent';
import { parseHabit } from '../src/habits/parseHabit';
import { splitMessage } from '../src/store/router';

const today = '2026-12-16'; // Wednesday
const tmr = '2026-12-17';
let bad = 0;
const hm = (h?: number, m?: number) => (h === undefined ? '-' : `${h}:${String(m ?? 0).padStart(2, '0')}`);
const check = (what: string, got: unknown, want: unknown) => {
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

console.log(bad ? `${bad} wrong` : 'all good');
process.exit(bad ? 1 : 0);
