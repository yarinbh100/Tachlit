import { addDays, fromKey } from './dates';

/** What a sentence filled for an event, e.g. "פגישה עם דני מחר בשלוש וחצי בקפה ג'ו לשעה". */
export type ParsedEvent = { title: string; date?: string; hour?: number; minute?: number; minutes?: number; place?: string };

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const S = '(?:^|\\s)';
const E = '(?=$|\\s|[.,!?])';
const HOURS: Record<string, number> = {
  'אחת עשרה': 11, 'שתים עשרה': 12, 'שתיים עשרה': 12, אחת: 1, שתיים: 2, שתים: 2, שלוש: 3, ארבע: 4, חמש: 5,
  שש: 6, שבע: 7, שמונה: 8, תשע: 9, עשר: 10,
};
const HOUR_RE = Object.keys(HOURS).sort((a, b) => b.length - a.length).join('|');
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

  // Date
  take(new RegExp(`${S}(?:ל|ב)?מחרתיים${E}`), () => (out.date = addDays(today, 2)))
    || take(new RegExp(`${S}(?:ל|ב)?מחר${E}`), () => (out.date = addDays(today, 1)))
    || take(new RegExp(`${S}(?:ל|ב)?היום${E}`), () => (out.date = today))
    || take(new RegExp(`${S}בעוד\\s+(\\d+|יומיים|שבוע)\\s*(?:ימים)?${E}`), (m) => (out.date = addDays(today, m[1] === 'יומיים' ? 2 : m[1] === 'שבוע' ? 7 : Number(m[1]))))
    || take(new RegExp(`${S}(?:ב?יום\\s+|ב)(${DAYS.join('|')})(?:\\s+הבא)?${E}`), (m) => {
      const cur = fromKey(today).getDay();
      out.date = addDays(today, ((DAYS.indexOf(m[1]) - cur + 7) % 7) || 7);
    })
    || take(new RegExp(`${S}(?:ב-?|ל-?)?(\\d{1,2})[/.](\\d{1,2})${E}`), (m) => {
      const d = fromKey(today);
      const month = Number(m[2]);
      const y = d.getFullYear() + (month < d.getMonth() + 1 ? 1 : 0);
      out.date = `${y}-${String(month).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
    });

  // Part of day, used to place a spoken hour (בשלוש בצהריים = 15:00)
  let pm: boolean | undefined;
  take(new RegExp(`${S}(בבוקר|בצהריים|אחה"צ|אחר הצהריים|בערב|בלילה)${E}`), (m) => {
    pm = m[1] !== 'בבוקר';
    out.hour ??= { בבוקר: 9, בצהריים: 13, 'אחה"צ': 16, 'אחר הצהריים': 16, בערב: 19, בלילה: 21 }[m[1]];
    out.minute ??= 0;
  });
  const setHour = (h: number, min: number, guess: boolean) => {
    if (guess && h >= 1 && h <= 11) {
      if (pm === true && h < 12) h += 12;
      else if (pm === undefined && h <= 6) h += 12; // "בשלוש" with no part of day = 15:00
    }
    if (h <= 23) { out.hour = h; out.minute = min; }
  };
  // "ב-15:30", "בשעה 9", "בשלוש וחצי", "בשבע ורבע", "עד 17:00" (end)
  const endM = t.match(new RegExp(`${S}עד\\s*(?:השעה\\s*)?(\\d{1,2})(?::(\\d{2}))?${E}`));
  if (endM) t = t.replace(endM[0], ' ');
  take(new RegExp(`${S}(?:ב-?|מ-?|בשעה\\s*|משעה\\s*|ב?שעה\\s*)?(\\d{1,2}):(\\d{2})${E}`), (m) => setHour(Number(m[1]), Number(m[2]), false))
    || take(new RegExp(`${S}(?:ב-|מ-?|בשעה\\s*|משעה\\s*|ב)(\\d{1,2})(\\s+וחצי|\\s+ורבע)?${E}`), (m) => setHour(Number(m[1]), m[2]?.includes('חצי') ? 30 : m[2] ? 15 : 0, true))
    || take(new RegExp(`${S}(?:בשעה\\s*|ב|מ)(${HOUR_RE})(\\s+וחצי|\\s+ורבע)?${E}`), (m) => setHour(HOURS[m[1]], m[2]?.includes('חצי') ? 30 : m[2] ? 15 : 0, true));
  if (endM && out.hour !== undefined && out.minutes === undefined) {
    let eh = Number(endM[1]);
    if (eh < out.hour && eh < 12) eh += 12;
    const len = eh * 60 + Number(endM[2] ?? 0) - (out.hour * 60 + (out.minute ?? 0));
    if (len > 0) out.minutes = len;
  }

  out.title = t.replace(/\s{2,}/g, ' ').replace(/(^[\s,]+|[\s,.]+$)/g, '').replace(/\s+(ב|ל|של|עם|עד)$/, '').trim();
  return out;
}
