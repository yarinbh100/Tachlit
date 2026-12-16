import type { PersonKind } from './types';

/** What a sentence filled for a new person, e.g. "דנה, ספקית תפוזים, לדבר איתה פעם בשבועיים, 052-1234567". */
export type ParsedPerson = { name: string; kind?: PersonKind; role?: string; phone?: string; contactEvery?: number; birthday?: string; relation?: string };

const S = '(?:^|\\s)';
const E = '(?=$|\\s|[.,!?])';
const FAMILY = 'אמא|אבא|אח|אחות|אחי|אחותי|דוד|דודה|סבא|סבתא|בן דוד|בת דודה|בת דוד|בן דודה|גיסה|גיס|חמות|חמי|בן זוג|בת זוג|אשתי|בעלי';

export function parsePerson(input: string): ParsedPerson {
  let t = ` ${input.replace(/[״"]/g, '').replace(/\s+/g, ' ').trim()} `;
  const out: ParsedPerson = { name: '' };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = t.match(re);
    if (!m) return false;
    fn(m);
    t = t.replace(m[0], ' ');
    return true;
  };

  take(/(?:טלפון|מספר|נייד)?\s*:?\s*(\+?972[-\s]?|0)(\d{1,2})[-\s]?(\d{3})[-\s]?(\d{4})/, (m) => {
    out.phone = `${m[1].startsWith('+') || m[1].startsWith('972') ? '0' : m[1]}${m[2]}-${m[3]}${m[4]}`;
  });
  take(/(?:יום הולדת|יומולדת|נולד(?:ה)?)\s*(?:ב-?|ב)?\s*(\d{1,2})[/.](\d{1,2})/, (m) => (out.birthday = `${m[1]}/${m[2]}`));

  // Keep in touch: "לדבר איתה פעם בשבועיים", "כל חודש"
  const every: [RegExp, number][] = [
    [/(?:פעם\s)?(?:ב|כל\s)שבועיים/, 14], [/(?:פעם\s)?(?:ב|כל\s)שבוע/, 7], [/(?:פעם\s)?(?:ב|כל\s)חודש/, 30],
    [/פעם בחודשיים|כל חודשיים/, 60], [/כל\s(\d{1,3})\sימים/, -1],
  ];
  for (const [re, n] of every) {
    const full = new RegExp(`(?:,\\s*)?(?:(?:לדבר|להתקשר|להיפגש|לדבר איתו|לדבר איתה|לשמור על קשר)(?:\\s(?:איתו|איתה|איתם|אליו|אליה))?\\s)?${re.source}`);
    if (take(full, (m) => (out.contactEvery = n === -1 ? Number(m[1]) : n))) break;
  }

  // Kind
  const fam = t.match(new RegExp(`${S}(${FAMILY})${E}`));
  if (fam) { out.kind = 'family'; out.relation = fam[1]; }
  if (!out.kind) {
    const kinds: [RegExp, PersonKind][] = [
      [/(ספק|ספקית)(?=$|[\s,.])/, 'supplier'], [/(עובד|עובדת)(?=$|[\s,.])/, 'employee'], [/(לקוח|לקוחה)(?=$|[\s,.])/, 'client'],
      [/(חבר|חברה|חבר טוב|חברה טובה)(?=$|[\s,.])/, 'friend'],
    ];
    for (const [re, k] of kinds) if (re.test(t)) { out.kind = k; break; }
  }

  // Name = first chunk; the rest is the role ("ספקית תפוזים", "מנהלת משמרת")
  const chunks = t.split(/,|\s-\s/).map((x) => x.trim()).filter(Boolean);
  if (chunks.length > 1) {
    out.name = chunks[0];
    out.role = chunks.slice(1).join(', ') || undefined;
  } else if (chunks[0]) {
    const w = chunks[0].split(' ');
    // "דנה ספקית תפוזים": the name ends where the kind word starts
    const at = w.findIndex((x) => /^(ה)?(ספק|ספקית|עובד|עובדת|לקוח|לקוחה|חבר|חברה|מנהל|מנהלת)$/.test(x));
    const cut = at > 0 ? at : Math.min(2, w.length);
    out.name = w.slice(0, cut).join(' ');
    out.role = w.slice(cut).join(' ') || undefined;
  }
  if (out.role) out.role = out.role.replace(/^(?:של|ה)\s/, '').trim() || undefined;
  return out;
}
