import { takePlace, takeWhen } from './spokenWhen';

/** What a sentence filled for an event, e.g. "פגישה עם דני מחר בשלוש וחצי בקפה ג'ו לשעה". */
export type ParsedEvent = { title: string; date?: string; hour?: number; minute?: number; minutes?: number; place?: string };

const S = '(?:^|\\s)';
const E = '(?=$|\\s|[.,!?])';

/** With `now`, "בעוד שעה" works and a time that already passed today moves forward ("בשמונה" at 15:00 is 20:00). */
export function parseEvent(input: string, today: string, now?: Date, day?: string): ParsedEvent {
  let t = ` ${input.replace(/[״"]/g, '').replace(/\s+/g, ' ').trim()} `;
  const out: ParsedEvent = { title: '' };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = t.match(re);
    if (!m) return false;
    fn(m);
    t = t.replace(m[0], ' ');
    return true;
  };

  // Place: "בקפה ג'ו", "במשרד בתל אביב", "בזום", "ברחוב הרצל 5", "במקום X", "ליד X"
  const pl = takePlace(t, 'event');
  t = pl.text;
  out.place = pl.place;

  // Day and time, also ranges ("מ-10 עד 18") and "בעוד שעה"; before durations so "בעוד 20 דקות" stays a time
  const when = takeWhen(t, today, now, day);
  t = when.text;
  out.date = when.date;
  if (when.hour !== undefined) { out.hour = when.hour; out.minute = when.minute ?? 0; }
  if (when.minutes) out.minutes = when.minutes;

  // Duration: "לשעה", "לשעתיים", "לחצי שעה", "ל-90 דקות", "3 שעות", "למשך שעה"
  if (out.minutes === undefined) {
    take(new RegExp(`${S}(?:(?:ל|ב)משך\\s+)?ל?-?(\\d{1,3})\\s*(?:דקות|דק׳|דק')${E}`), (m) => (out.minutes = Number(m[1])))
      || take(new RegExp(`${S}(?:(?:ל|ב)משך\\s+)?ל?-?(\\d)\\s*שעות${E}`), (m) => (out.minutes = Number(m[1]) * 60))
      || take(new RegExp(`${S}(?:(?:ל|ב)משך\\s+|ל|של\\s)?(שעה וחצי|שעתיים|חצי שעה|רבע שעה|שעה)${E}`), (m) => {
        out.minutes = { 'שעה וחצי': 90, שעתיים: 120, 'חצי שעה': 30, 'רבע שעה': 15, שעה: 60 }[m[1]];
      })
      || take(new RegExp(`${S}כל היום${E}`), () => { out.minutes = 480; out.hour ??= 9; out.minute ??= 0; });
  }

  out.title = t.replace(/\s{2,}/g, ' ').replace(/(^[\s,]+|[\s,.]+$)/g, '').replace(/\s+(ב|ל|של|עם|עד)$/, '').trim();
  // "תוסיף אירוע ... אירוע לג׳וני": drop the command and a repeated "אירוע".
  const bare = out.title
    .replace(/^(?:(?:אממ+|אה+|אוקיי|טוב|אז|יאללה)\s+)*/, '')
    .replace(/^(?:תוסיף|תוסיפי|תכניס|תכניסי|תרשום|תרשמי|תקבע|תקבעי|להוסיף|לקבוע|שים|שימי|תשים|תשימי)\s+(?:לי\s+)?(?:(?:ביומן|ליומן)\s+)?(?:(?:אירוע|פגישה)\s+(?=(?:אירוע|פגישה)\s))?/, '');
  if (bare) out.title = bare;
  return out;
}
