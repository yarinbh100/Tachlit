import * as XLSX from 'xlsx';
import { addDays, dayKey } from '../store/dates';
import { guessCategory, merchantKey } from './sms';
import type { MoneyState, Tx, Wallet } from './types';

/**
 * Bank or credit card export (Excel / CSV / the HTML ".xls" some banks give) → transactions, on the device.
 * Every bank and card company names its columns a little differently and puts a few info rows on top,
 * so this finds the header row by its words and maps columns by meaning, not by position.
 */
export type StRow = {
  date: string;
  kind: Tx['kind'];
  /** In shekels, as charged. */
  amount: number;
  merchant?: string;
  card?: string;
  note?: string;
  /** Category column of the file (Cal "ענף", Max "קטגוריה"), when there is one. */
  branch?: string;
  balance?: number;
};

export type Statement = {
  kind: 'bank' | 'card';
  /** Who issued it, when the file says (for the summary line). */
  issuer?: string;
  rows: StRow[];
  /** Bank lines that are the monthly credit card bill: the card's own file or SMS already holds those purchases. */
  cardBills: StRow[];
  /** Balance on the latest line of a bank file. */
  balance?: { amount: number; date: string };
  from?: string;
  until?: string;
};

const has = (re: RegExp) => (h: string) => re.test(h);
const COLS = {
  date: [/תאריך (עסקה|רכישה|ביצוע|הפעולה|פעולה)/, /^תאריך$/, /^תאריך(?!.*(ערך|חיוב))/],
  merchant: [/שם בית ה?עסק|בית ה?עסק|שם העסק|שם הספק/, /תיאור|פרטים|הפעולה|סוג תנועה|תנועה|אופן הפעולה/],
  charged: [/סכום (ה)?חיוב|סכום בש"?ח|סכום החיוב|סכום לחיוב/, /^סכום$/, /סכום/],
  original: [/סכום (העסקה|עסקה)( מקורי)?|סכום מקור|סכום קנייה/],
  currency: [/מטבע (מקור|עסקה|העסקה)/],
  debit: [/^חובה|בחובה/],
  credit: [/^זכות|בזכות/],
  balance: [/יתרה/],
  extra: [/סוג עסקה|הערות|הערה|פירוט נוסף|פרטים נוספים/],
  card: [/4 ספרות|ספרות אחרונות|מספר כרטיס|^כרטיס/],
  branch: [/ענף|קטגוריה/],
};

const norm = (v: unknown) => String(v ?? '').replace(/[‎‏‪-‮]/g, '').replace(/\s+/g, ' ').trim();

function num(v: unknown): number | undefined {
  if (typeof v === 'number') return isFinite(v) ? v : undefined;
  let s = norm(v);
  if (!s) return undefined;
  const neg = /^\(.*\)$/.test(s) || /-/.test(s.replace(/\d-\d/g, ''));
  s = s.replace(/[^\d.,]/g, '');
  if (!s) return undefined;
  // "1.234,56" (rare) vs "1,234.56"
  if (/,\d{1,2}$/.test(s) && !/\.\d/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  return isFinite(n) ? (neg ? -n : n) : undefined;
}

function date(v: unknown): string | undefined {
  if (v instanceof Date && !isNaN(v.getTime())) {
    // date cells come back near midnight, sometimes a few seconds early: round to the nearest day
    return dayKey(new Date(v.getTime() + 12 * 3600e3));
  }
  if (typeof v === 'number' && v > 30000 && v < 80000) {
    const p = XLSX.SSF.parse_date_code(v);
    if (p) return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
  }
  const s = norm(v);
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return ok(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/.exec(s);
  if (m) return ok(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  return undefined;
}
function ok(y: number, mo: number, d: number) {
  if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return undefined;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function pick(head: string[], list: RegExp[], not: number[] = []) {
  for (const re of list) {
    const i = head.findIndex((h, k) => !not.includes(k) && re.test(h));
    if (i >= 0) return i;
  }
  return -1;
}

const CARD_BILL = /כאל|cal\b|ויזה|visa|ישראכרט|isracard|מקס|\bmax\b|לאומי ?קארד|אמריקן|אמקס|amex|דיינרס|diners|מסטרקארד|mastercard|כרטיס(י)? ?אשראי|חיוב כרטיס|חיוב לכרטיס/i;
const ISSUERS: [RegExp, string][] = [
  [/כאל|cal-online|cal\b/i, 'כאל'], [/מקס|\bmax\b/i, 'מקס'], [/ישראכרט|isracard/i, 'ישראכרט'], [/אמריקן|amex/i, 'אמריקן אקספרס'],
  [/מזרחי|טפחות|mizrahi/i, 'מזרחי טפחות'], [/הפועלים|poalim/i, 'בנק הפועלים'], [/לאומי|leumi/i, 'בנק לאומי'], [/דיסקונט|discount/i, 'דיסקונט'],
];

/** Rows of every sheet. */
export function readBook(buf: ArrayBuffer | Uint8Array): unknown[][][] {
  const wb = XLSX.read(buf instanceof Uint8Array ? buf : new Uint8Array(buf), { type: 'array', cellDates: true, codepage: 1255, raw: true });
  return wb.SheetNames.map((n) => XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[n], { header: 1, raw: true, defval: '' }));
}

export function parseStatement(sheets: unknown[][][]): Statement | null {
  for (const rows of sheets) {
    const st = parseSheet(rows);
    if (st && st.rows.length + st.cardBills.length) return st;
  }
  return null;
}

function parseSheet(rows: unknown[][]): Statement | null {
  const top = rows.slice(0, 40);
  const hi = top.findIndex((r) => {
    const h = r.map(norm);
    return h.some(has(/תאריך/)) && h.some(has(/סכום|חובה|זכות/)) && h.filter(Boolean).length >= 3;
  });
  if (hi < 0) return null;
  const head = rows[hi].map(norm);
  const c = {
    date: pick(head, COLS.date),
    merchant: -1,
    charged: -1,
    original: pick(head, COLS.original),
    currency: pick(head, COLS.currency),
    debit: pick(head, COLS.debit),
    credit: pick(head, COLS.credit),
    balance: pick(head, COLS.balance),
    card: pick(head, COLS.card),
    branch: pick(head, COLS.branch),
  };
  const extras = head.map((h, i) => (COLS.extra.some((re) => re.test(h)) ? i : -1)).filter((i) => i >= 0);
  c.merchant = pick(head, COLS.merchant, extras);
  c.charged = pick(head, COLS.charged, [c.original, c.balance, c.debit, c.credit]);
  if (c.date < 0 || (c.charged < 0 && c.debit < 0 && c.credit < 0 && c.original < 0)) return null;

  const blob = rows.slice(0, hi).flat().map(norm).join(' ');
  const bank = c.debit >= 0 || c.credit >= 0 || c.balance >= 0;
  const issuer = ISSUERS.find(([re]) => re.test(blob))?.[1];
  const out: Statement = { kind: bank ? 'bank' : 'card', issuer, rows: [], cardBills: [] };
  const card: string | undefined = /(\d{4})(?!\d)/.exec(/(?:כרטיס|המסתיים|ספרות)[^\d]{0,20}\d{4}/.exec(blob)?.[0] ?? '')?.[1];

  const seq: StRow[] = [];
  for (const r of rows.slice(hi + 1)) {
    const d = date(r[c.date]);
    if (!d) continue; // totals, sub-headers, blank lines
    const merchant = c.merchant >= 0 ? norm(r[c.merchant]) || undefined : undefined;
    const extra = extras.map((i) => norm(r[i])).join(' ');
    let signed: number | undefined;
    if (c.debit >= 0 || c.credit >= 0) {
      const dr = c.debit >= 0 ? Math.abs(num(r[c.debit]) ?? 0) : 0;
      const cr = c.credit >= 0 ? Math.abs(num(r[c.credit]) ?? 0) : 0;
      signed = dr ? dr : cr ? -cr : undefined;
    } else {
      signed = c.charged >= 0 ? num(r[c.charged]) : undefined;
      if (signed === undefined && c.original >= 0) signed = num(r[c.original]); // pending charge: no billed amount yet
      // a bank file with one signed column: minus is money out
      if (signed !== undefined && bank) signed = -signed;
    }
    if (!signed) continue;
    const refund = /זיכוי|החזר|ביטול/.test(extra + ' ' + (merchant ?? ''));
    let kind: Tx['kind'] = signed > 0 ? 'expense' : 'income';
    if (!bank && refund && signed > 0) kind = 'income';
    const amount = Math.round(Math.abs(signed) * 100) / 100;

    const notes: string[] = [];
    const inst = /תשלום\s*(\d+)\s*(?:מתוך|מ-?)\s*(\d+)/.exec(extra);
    if (inst) notes.push(`תשלום ${inst[1]} מתוך ${inst[2]}`);
    const cur = c.currency >= 0 ? norm(r[c.currency]) : '';
    const orig = c.original >= 0 ? norm(r[c.original]) : '';
    const fx = cur && !/₪|ש"?ח|ils|nis|שקל/i.test(cur) ? cur : /\$|usd/i.test(orig) ? 'USD' : /€|eur/i.test(orig) ? 'EUR' : /£|gbp/i.test(orig) ? 'GBP' : '';
    if (fx && orig) notes.push(`${Math.abs(num(orig) ?? 0)} ${fx}`);
    const rowCard = c.card >= 0 ? /(\d{4})(?!\d)/.exec(norm(r[c.card]))?.[1] : undefined;
    const row: StRow = {
      date: d, kind, amount, merchant, card: rowCard ?? card,
      note: notes.join(', ') || undefined,
      branch: c.branch >= 0 ? norm(r[c.branch]) || undefined : undefined,
      balance: c.balance >= 0 ? num(r[c.balance]) : undefined,
    };
    seq.push(row);
    if (bank && kind === 'expense' && merchant && CARD_BILL.test(merchant)) out.cardBills.push(row);
    else out.rows.push(row);
  }
  const all = [...out.rows, ...out.cardBills];
  if (!all.length) return out;
  const days = all.map((r) => r.date).sort();
  out.from = days[0];
  out.until = days[days.length - 1];
  if (bank) {
    const withBal = seq.filter((r) => r.balance !== undefined);
    // banks list newest first or oldest first: take the newest line either way
    const desc = withBal.length > 1 && withBal[0].date > withBal[withBal.length - 1].date;
    const last = desc ? withBal[0] : withBal[withBal.length - 1];
    if (last) out.balance = { amount: last.balance!, date: last.date };
  }
  return out;
}

/** Cal / Max category names → ours. */
const BRANCH: [RegExp, string][] = [
  [/מזון|סופר|מכולת|מרכולים/, 'סופר'], [/מסעד|בתי קפה|מזון מהיר|אוכל/, 'אוכל בחוץ'], [/דלק|תחנות/, 'דלק'],
  [/רכב|תחבורה|חניה/, 'רכב'], [/תקשורת|סלולר|ספקי אינטרנט/, 'סלולר ואינטרנט'], [/ביטוח/, 'ביטוח'], [/רפואה|בריאות|פארם|קופות חולים/, 'בריאות'],
  [/הלבשה|ביגוד|אופנה|הנעלה/, 'ביגוד'], [/פנאי|בילוי|תרבות|מופעים/, 'בילויים'], [/חשמל|מים|גז|עירי|ארנונה/, 'חשבונות'],
  [/חינוך|ספרים|לימוד/, 'לימודים'], [/מתנות/, 'מתנות'],
];

export type ImportPlan = {
  add: Omit<Tx, 'id'>[];
  /** Charges already in the app (typed, from SMS, or an earlier file). */
  dup: number;
  /** Foreign-currency SMS charges that now get their shekel amount. */
  fix: { id: string; patch: Partial<Tx> }[];
};

/** What importing would do: skip what is already there, learn categories, flag only what it can't place. */
export function planImport(m: MoneyState, rows: StRow[], wallet?: Wallet, now = Date.now()): ImportPlan {
  const used = new Set<string>();
  const plan: ImportPlan = { add: [], dup: 0, fix: [] };
  for (const r of rows) {
    const key = merchantKey(r.merchant);
    const near = (t: Tx, days: number) => t.date >= addDays(r.date, -days) && t.date <= addDays(r.date, days);
    const same = m.txs.find((t) => !used.has(t.id) && t.kind === r.kind && Math.abs(t.amount - r.amount) < 0.01 && near(t, t.source === 'file' ? 0 : 2)
      && (t.source !== 'file' || merchantKey(t.merchant) === key));
    if (same) { used.add(same.id); plan.dup++; continue; }
    const foreign = m.txs.find((t) => !used.has(t.id) && t.source === 'sms' && t.note && key && merchantKey(t.merchant) === key && near(t, 4));
    if (foreign) {
      used.add(foreign.id);
      plan.fix.push({ id: foreign.id, patch: { amount: r.amount, note: undefined, review: !m.learned?.[key] } });
      continue;
    }
    const known = key ? m.learned?.[key] : undefined;
    const fromBranch = r.branch ? BRANCH.find(([re]) => re.test(r.branch!))?.[1] : undefined;
    const salary = r.kind === 'income' && /משכורת|שכר/.test(r.merchant ?? '');
    const g = known ?? (salary ? { category: 'משכורת', wallet: 'personal' as Wallet } : fromBranch && r.kind === 'expense' ? { category: fromBranch, wallet: guessCategory(r.merchant, r.kind).wallet } : guessCategory(r.merchant, r.kind));
    plan.add.push({
      createdAt: now, source: 'file', kind: r.kind, amount: r.amount, date: r.date, hour: 12,
      merchant: r.merchant, card: r.card, note: r.note,
      category: g.category, wallet: wallet ?? g.wallet,
      review: !known && !salary && g.category === 'אחר',
    });
  }
  return plan;
}

