import { dayKey } from '../store/dates';
import type { Tx, Wallet } from './types';

/**
 * Card transaction SMS from Max / Cal / Isracard / Amex / bank cards → a transaction.
 * The iPhone automation forwards each message with "#כסף" in front; a message that clearly
 * looks like a card charge is also accepted without the prefix.
 * The formats differ between issuers and change over time, so this looks for pieces, not a template.
 */
export type SmsTx = {
  amount: number;
  /** ILS unless the message names another currency. */
  currency: string;
  kind: Tx['kind'];
  merchant?: string;
  date: string;
  hour: number;
  card?: string;
  installments?: number;
  /** When the message arrived (ms). */
  at: number;
};

const CUR = String.raw`(ש"ח|ש״ח|ש''ח|שח|₪|ILS|NIS|USD|\$|EUR|€|GBP|£|דולר|יורו)`;
const NUM = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)`;
const curCode = (c: string) => (/USD|\$|דולר/.test(c) ? 'USD' : /EUR|€|יורו/.test(c) ? 'EUR' : /GBP|£/.test(c) ? 'GBP' : 'ILS');
const toNum = (s: string) => Number(s.replace(/,/g, ''));

export function isCardSms(text: string) {
  const t = text.trim();
  if (/^#(כסף|money|עסקה)/i.test(t)) return true;
  return /כרטיס/.test(t) && new RegExp(CUR).test(t) && /(אושר|בוצע|עסקה|חיוב|זיכוי)/.test(t);
}

export function parseCardSms(raw: string, received: Date = new Date()): SmsTx | null {
  const text = raw.replace(/^#(כסף|money|עסקה)\s*/i, '').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  // Not a purchase: declined, blocked, or the monthly statement summary.
  if (/(נדח|סורב|לא אושר|נחסם|חסימ|סך החיובים|החיוב החודשי|סכום החיוב הקרוב|קוד אימות|סיסמ)/.test(text)) return null;

  // Amount: "בסך 38.00 ש"ח", "38 ₪", "₪38", "USD 12.99"
  let amount: number | undefined;
  let currency = 'ILS';
  let after = 0;
  const a1 = new RegExp(`${NUM}\\s*${CUR}`).exec(text);
  const a2 = new RegExp(`${CUR}\\s*${NUM}`).exec(text);
  const a3 = new RegExp(`(?:בסך|סך|סכום(?: של)?|על סך)\\s*:?\\s*${NUM}`).exec(text);
  if (a1 && (!a2 || a1.index <= a2.index)) { amount = toNum(a1[1]); currency = curCode(a1[2]); after = a1.index + a1[0].length; }
  else if (a2) { amount = toNum(a2[2]); currency = curCode(a2[1]); after = a2.index + a2[0].length; }
  else if (a3) { amount = toNum(a3[1]); after = a3.index + a3[0].length; }
  if (!amount || !isFinite(amount) || amount <= 0) return null;

  const kind: Tx['kind'] = /(זיכוי|החזר כספי|בוטלה|ביטול עסקה)/.test(text) ? 'income' : 'expense';

  // Merchant: "בבית העסק X", "בית עסק: X", "אצל X", or right after the amount: "ב-X" / "בX".
  const stop = String.raw`(?=\s*(?:בתאריך|ביום|בשעה|ב-?\d|\d{1,2}[./]\d{1,2}|,|\.(?:\s|$)|;|\n|$|לפרטים|למידע|לבירור|כרטיס|לכרטיס|בסך|סך|על סך|הודעה|ב-?\d+ תשלומים))`;
  let merchant: string | undefined;
  const m1 = new RegExp(String.raw`(?:בבית ה?עסק|בית ה?עסק|בעסק|אצל|ב?סוחר|מ-|מאת)\s*:?\s*-?\s*(.+?)${stop}`).exec(text);
  if (m1) merchant = m1[1];
  else {
    const rest = text.slice(after);
    const m2 = new RegExp(String.raw`^\s*ב\s*-?\s*(.+?)${stop}`).exec(rest);
    if (m2) merchant = m2[1];
  }
  merchant = merchant?.replace(/["'״]+$/g, '').trim();
  if (merchant && (merchant.length < 2 || /^\d+$/.test(merchant))) merchant = undefined;

  // Date in the message (15/12, 15.12.26) else when it was received.
  let date = dayKey(received);
  const d = /(?:^|\D)(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?:\D|$)/.exec(text);
  if (d) {
    const day = Number(d[1]), mon = Number(d[2]);
    let year = d[3] ? Number(d[3]) : received.getFullYear();
    if (year < 100) year += 2000;
    if (day >= 1 && day <= 31 && mon >= 1 && mon <= 12) {
      const dt = new Date(year, mon - 1, day);
      // a date "in the future" without a year is last year's (message about 31/12 read on 1/1)
      if (!d[3] && dt.getTime() - received.getTime() > 2 * 864e5) dt.setFullYear(year - 1);
      if (Math.abs(dt.getTime() - received.getTime()) < 45 * 864e5) date = dayKey(dt);
    }
  }
  const t = /(?:בשעה|שעה)\s*(\d{1,2}):\d{2}/.exec(text);
  const hour = t ? Math.min(23, Number(t[1])) : received.getHours();
  const card = /(?:כרטיס\S*|המסתיים)\s*(?:המסתיים\s*)?(?:ב-?|בספרות\s*)?(\d{4})(?!\d)/.exec(text)?.[1];
  const inst = /(\d{1,2})\s*תשלומים/.exec(text);
  return { at: received.getTime(), amount, currency, kind, merchant, date, hour, card, installments: inst ? Number(inst[1]) : undefined };
}

/** Merchant name → stable key, so "ארומה תל אביב 123" and "ארומה ת"א" learn together. */
export function merchantKey(name?: string) {
  if (!name) return '';
  const drop = new Set(['בע', 'מ', 'בעמ', 'ltd', 'inc', 'com', 'www', 'il', 'co']);
  return name
    .toLowerCase()
    .replace(/[\d"'״׳()*#\-_/.,:]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !drop.has(w))
    .slice(0, 2)
    .join(' ');
}

const ALIASES: [RegExp, string, Wallet?][] = [
  [/wolt|וולט|תן ביס|10bis|משלוח|cibus|סיבוס/i, 'משלוחים'],
  [/שופרסל|רמי לוי|ויקטורי|יוחננוף|אושר עד|טיב טעם|מגה|יינות ביתן|חצי חינם|am:?pm|סופר|מכולת|קרפור|carrefour/i, 'סופר'],
  [/ארומה|קפה|cafe|coffee|מקדונלד|mcdonald|ביג|בורגר|burger|פיצה|pizza|מסעדה|גרג|לנדוור|רולדין|שווארמה|פלאפל|סושי|sushi/i, 'אוכל בחוץ'],
  [/סונול|^פז(?!גז)|פז |דור אלון|דלק|\bten\b|yellow|\bpaz\b|sonol/i, 'דלק'],
  [/פנגו|pango|סלופארק|cellopark|חניה|חניון|מוסך|טסט|ליסינג/i, 'רכב'],
  [/רב.?קו|rav.?kav|רכבת|אגד|דן |מונית|gett|yango|bolt|uber|קורקינט|bird|lime/i, 'תחבורה'],
  [/חברת החשמל|חשמל|מי |תאגיד|ארנונה|עירית|עיריית|סופרגז|אמישראגז|פזגז/i, 'חשבונות'],
  [/סלקום|פרטנר|פלאפון|הוט|hot|yes|בזק|גולן|012|019|רמי לוי תקשורת|we4g|cellcom|partner/i, 'סלולר ואינטרנט'],
  [/netflix|spotify|apple\.com|itunes|icloud|google|youtube|disney|amazon prime|chatgpt|openai|adobe|canva|patreon/i, 'מנויים'],
  [/הראל|מגדל|כלל|הפניקס|מנורה|איילון|ביטוח|ליברה|ווישור|aig/i, 'ביטוח'],
  [/סופר.?פארם|super.?pharm|be |מכבי|כללית|לאומית|מאוחדת|רופא|מרפאה|קופת חולים|אופטיקה|שיניים/i, 'בריאות'],
  [/zara|h&m|קסטרו|fox|פוקס|רנואר|asos|shein|נייקי|nike|adidas|אדידס|terminal x|טרמינל|גולף|אמריקן איגל|ביגוד|נעל/i, 'ביגוד'],
  [/סינמה|יס פלאנט|cinema|קולנוע|הופעה|לאן|eventim|בר |פאב|מועדון|bowling|באולינג/i, 'בילויים'],
  [/אוניברסיט|מכללה|סטימצקי|צומת ספרים|ספרים|קורס|udemy|coursera/i, 'לימודים'],
  [/shopify|שופיפיי/i, 'עסק: שיווק', 'shopify'],
  [/meta|facebook|פייסבוק|instagram|google ads/i, 'עסק: שיווק'],
  [/תפוזים|פרי|שוק סיטונאי/i, 'עסק: חומרי גלם', 'juicelab'],
];

/** Best first guess for a merchant the app has not seen before. */
export function guessCategory(merchant: string | undefined, kind: Tx['kind']): { category: string; wallet: Wallet } {
  if (kind === 'income') return { category: 'החזר', wallet: 'personal' };
  for (const [re, c, w] of ALIASES) if (merchant && re.test(merchant)) return { category: c, wallet: w ?? 'personal' };
  return { category: 'אחר', wallet: 'personal' };
}
