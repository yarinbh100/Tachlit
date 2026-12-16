import { addDays, fromKey, HE_MONTHS, monthDayKey } from './dates';
import { PART_HOUR, takeTime } from './spokenTime';

/** What a sentence filled for an event, e.g. "פגישה עם דני מחר בשלוש וחצי בקפה ג'ו לשעה". */
export type ParsedEvent = { title: string; date?: string; hour?: number; minute?: number; minutes?: number; place?: string };

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const S = '(?:^|\\s)';
const E = '(?=$|\\s|[.,!?])';
const PLACES = 'קפה|מסעדת|מסעדה|קניון|סניף|משרד|אוניברסיטה|אוניברסיטת|מכללה|מכללת|חדר כושר|חדר|מרפאה|מרפאת|קופת חולים|ספרייה|פארק|בית של|בית ספר|אולם|סטודיו|מספרה|בנק';

export function parseEvent(input: string, today: string): ParsedEvent {
  let t = ` ${input.replace(/[״"]/g, '').replace(/\s+/g, ' ').trim()} `;
  const out: ParsedEvent = { title: '' };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = t.match(re);
    if (!m) return false;
    fn(m);
    t = t.replace(m[0], ' ');
    return true;
  };

  // Place: "בקפה ג'ו", "במשרד", "במקום X", "ליד X", "כתובת X"
  take(new RegExp(`${S}(?:במקום|כתובת|ליד)\\s+([^,.]+?)(?=,|\\.|\\s(?:מחר|היום|ב-?\\d|בשעה|לשעה|לשעתיים|עד)|\\s*$)`), (m) => (out.place = m[1].trim()))
    || take(new RegExp(`${S}ב(?:ה)?((?:${PLACES})(?:\\s+(?!מחר|היום|בשעה|ב[א-ת]|ל[א-ת]|עד|\\d)[^\\s,.]+)?)${E}`), (m) => (out.place = m[1].trim()));

  // Duration: "לשעה", "לשעתיים", "לחצי שעה", "ל-90 דקות", "3 שעות"
  take(new RegExp(`${S}ל?-?(\\d{1,3})\\s*(?:דקות|דק׳|דק')${E}`), (m) => (out.minutes = Number(m[1])))
    || take(new RegExp(`${S}ל?-?(\\d)\\s*שעות${E}`), (m) => (out.minutes = Number(m[1]) * 60))
    || take(new RegExp(`${S}(?:ל|של\\s)?(שעה וחצי|שעתיים|חצי שעה|רבע שעה|שעה)${E}`), (m) => {
      out.minutes = { 'שעה וחצי': 90, שעתיים: 120, 'חצי שעה': 30, 'רבע שעה': 15, שעה: 60 }[m[1]];
    })
    || take(new RegExp(`${S}כל היום${E}`), () => { out.minutes = 480; out.hour ??= 9; out.minute ??= 0; });

  // Date with a month name first, so "ב-5 בינואר" is not read as five o'clock
  take(new RegExp(`${S}(?:בתאריך\\s+|ב-?|ל-?|ה-?)?(\\d{1,2})\\s*(?:ב|ל|של\\s)?(${HE_MONTHS})${E}`), (m) => (out.date = monthDayKey(Number(m[1]), m[2], today)));
  // End time first ("מ-10 עד 18"), then the start time (8:45, בשלוש וחצי, רבע לתשע, בערב)
  const endM = t.match(new RegExp(`${S}עד\\s*(?:השעה\\s*)?(\\d{1,2})(?::(\\d{2}))?${E}`));
  if (endM) t = t.replace(endM[0], ' ');
  const tm = takeTime(t);
  t = tm.text;
  if (tm.hour !== undefined) { out.hour = tm.hour; out.minute = tm.minute ?? 0; }
  else if (tm.part && out.hour === undefined) { out.hour = PART_HOUR[tm.part]; out.minute = 0; }
  // Date
  take(new RegExp(`${S}(?:ל|ב)?מחרתיים${E}`), () => (out.date = addDays(today, 2)))
    || take(new RegExp(`${S}(?:ל|ב)?מחר${E}`), () => (out.date = addDays(today, 1)))
    || take(new RegExp(`${S}(?:ל|ב)?היום${E}`), () => (out.date = today))
    || take(new RegExp(`${S}בעוד\\s+(\\d+|יומיים|שבוע)\\s*(?:ימים)?${E}`), (m) => (out.date = addDays(today, m[1] === 'יומיים' ? 2 : m[1] === 'שבוע' ? 7 : Number(m[1]))))
    || take(new RegExp(`${S}(?:ב?יום\\s+|ב)(${DAYS.join('|')})(?:\\s+הבא)?${E}`), (m) => {
      const cur = fromKey(today).getDay();
      out.date = addDays(today, ((DAYS.indexOf(m[1]) - cur + 7) % 7) || 7);
    })
    || take(new RegExp(`${S}(?:בתאריך\\s+|ב-?|ל-?)?(\\d{1,2})[/.](0?[1-9]|1[0-2])${E}`), (m) => {
      const d = fromKey(today);
      const month = Number(m[2]);
      const y = d.getFullYear() + (month < d.getMonth() + 1 ? 1 : 0);
      out.date = `${y}-${String(month).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
    });

  if (endM && out.hour !== undefined && out.minutes === undefined) {
    let eh = Number(endM[1]);
    if (eh < out.hour && eh < 12) eh += 12;
    const len = eh * 60 + Number(endM[2] ?? 0) - (out.hour * 60 + (out.minute ?? 0));
    if (len > 0) out.minutes = len;
  }

  out.title = t.replace(/\s{2,}/g, ' ').replace(/(^[\s,]+|[\s,.]+$)/g, '').replace(/\s+(ב|ל|של|עם|עד)$/, '').trim();
  // "תוסיף אירוע ... אירוע לג׳וני": drop the command and a repeated "אירוע".
  const bare = out.title.replace(/^(?:תוסיף|תוסיפי|תכניס|תכניסי|תרשום|תרשמי|תקבע|תקבעי|להוסיף|לקבוע)\s+(?:לי\s+)?(?:(?:אירוע|פגישה)\s+(?=(?:אירוע|פגישה)\s))?/, '');
  if (bare) out.title = bare;
  return out;
}
