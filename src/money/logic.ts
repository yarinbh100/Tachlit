import { addDays, dayKey, fromKey } from '../store/dates';
import type { Fixed, MoneyState, Tx } from './types';

export const defaultMoney = (): MoneyState => ({
  version: 1, txs: [], fixed: [], holdings: [], gifts: [], machines: [],
  billingDay: 10, balance: 0, cushion: 0, cushionMonths: 4, dismissed: [],
});

export const ils = (n: number) => `${Math.round(n).toLocaleString('he-IL')} ₪`;
export const monthKey = (key: string) => key.slice(0, 7);
export function addMonths(month: string, n: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export const monthLabel = (month: string) => ['ינו', 'פבר', 'מרץ', 'אפר', 'מאי', 'יוני', 'יולי', 'אוג', 'ספט', 'אוק', 'נוב', 'דצמ'][Number(month.slice(5)) - 1];

/** Billing cycle containing `today`: from billingDay of one month to the day before billingDay of the next. */
export function cycle(today: string, billingDay: number) {
  const d = fromKey(today);
  const startMonth = d.getDate() >= billingDay ? new Date(d.getFullYear(), d.getMonth(), billingDay) : new Date(d.getFullYear(), d.getMonth() - 1, billingDay);
  const start = dayKey(startMonth);
  const next = dayKey(new Date(startMonth.getFullYear(), startMonth.getMonth() + 1, billingDay));
  return { start, end: addDays(next, -1), nextCharge: next };
}

const sum = (xs: Tx[]) => xs.reduce((s, t) => s + t.amount, 0);
export const expenses = (txs: Tx[]) => txs.filter((t) => t.kind === 'expense');
export const incomes = (txs: Tx[]) => txs.filter((t) => t.kind === 'income');
export const inMonth = (txs: Tx[], month: string) => txs.filter((t) => monthKey(t.date) === month);

export function monthTotals(txs: Tx[], month: string, wallet?: string) {
  const m = inMonth(txs, month).filter((t) => !wallet || t.wallet === wallet);
  return { income: sum(incomes(m)), expense: sum(expenses(m)) };
}

export function fixedMonthly(fixed: Fixed[], month?: string) {
  return fixed.filter((f) => !f.until || !month || f.until >= month).reduce((s, f) => s + f.amount, 0);
}

/** Card charges in the current cycle that have not been debited yet (expenses on the card since cycle start). */
export function pendingCard(m: MoneyState, today: string) {
  const c = cycle(today, m.billingDay);
  return sum(expenses(m.txs).filter((t) => t.date >= c.start && t.date <= today && t.wallet === 'personal' && t.category !== 'דיור'));
}

/** Fixed charges still to come before the next billing date. */
export function fixedRemaining(m: MoneyState, today: string) {
  const d = fromKey(today);
  const c = cycle(today, m.billingDay);
  const end = fromKey(c.nextCharge);
  return m.fixed
    .filter((f) => f.wallet === 'personal')
    .filter((f) => {
      // next occurrence of day f.day after today
      const occ = new Date(d.getFullYear(), d.getMonth(), f.day);
      if (occ <= d) occ.setMonth(occ.getMonth() + 1);
      return occ <= end;
    })
    .reduce((s, f) => s + f.amount, 0);
}

/** "Free for real": balance minus card charges waiting minus fixed charges still to come in this cycle. */
export function freeForReal(m: MoneyState, today: string) {
  const pending = pendingCard(m, today);
  const fixedLeft = fixedRemaining(m, today);
  return { free: m.balance - pending - fixedLeft, pending, fixedLeft };
}

/** Average monthly spending over the last 3 full months (falls back to fixed costs when there is no history). */
export function avgMonthlySpend(m: MoneyState, today: string) {
  const cur = monthKey(today);
  const months = [1, 2, 3].map((i) => addMonths(cur, -i));
  const vals = months.map((mo) => monthTotals(m.txs, mo, 'personal').expense).filter((v) => v > 0);
  if (!vals.length) return Math.max(fixedMonthly(m.fixed.filter((f) => f.wallet === 'personal')), 1);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function safetyMonths(m: MoneyState, today: string) {
  return m.cushion / avgMonthlySpend(m, today);
}

/** Surplus suggested for investing this month: income - spend so far - fixed still to come - cushion top-up. */
export function investSuggestion(m: MoneyState, today: string) {
  const month = monthKey(today);
  const { income, expense } = monthTotals(m.txs, month, 'personal');
  const fixedLeft = fixedRemaining(m, today);
  const avg = avgMonthlySpend(m, today);
  const cushionGap = Math.max(0, m.cushionMonths * avg - m.cushion);
  const surplus = income - expense - fixedLeft;
  const toCushion = Math.min(Math.max(0, surplus), cushionGap);
  return { income, expense, fixedLeft, toCushion, invest: Math.max(0, surplus - toCushion), cushionGap };
}

export function byCategory(txs: Tx[]) {
  const map: Record<string, number> = {};
  for (const t of expenses(txs)) map[t.category] = (map[t.category] ?? 0) + t.amount;
  return map;
}

/** Spend per weekday x hour-band (6 bands of 3h from 8). */
export function heatGrid(txs: Tx[]) {
  const g = Array.from({ length: 7 }, () => Array(6).fill(0));
  for (const t of expenses(txs)) {
    const band = Math.min(5, Math.max(0, Math.floor((t.hour - 8) / 3)));
    g[fromKey(t.date).getDay()][band] += t.amount;
  }
  return g;
}

/** Quick text entry: "45 דלק", "שילמתי 120 על סופר", "קיבלתי 3000 משכורת", "1200 מכונה גוגל" */
export function parseQuick(text: string, cats: readonly string[]): { amount: number; kind: Tx['kind']; category: string; merchant?: string; wallet: Tx['wallet'] } | null {
  const m = text.replace(/,/g, '').match(/(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const amount = parseFloat(m[1]);
  const isIncome = /קיבלתי|הכנסה|משכורת|נכנס|שילם לי|החזיר לי/.test(text);
  const rest = text.replace(m[1], '').replace(/שילמתי|קיבלתי|על|ב-|₪|שקל(ים)?/g, ' ').replace(/\s+/g, ' ').trim();
  const aliases: Record<string, string> = {
    'דלק': 'דלק', 'סונול': 'דלק', 'פז': 'דלק', 'דור אלון': 'דלק', 'סופר': 'סופר', 'שופרסל': 'סופר', 'רמי לוי': 'סופר', 'ויקטורי': 'סופר',
    'וולט': 'משלוחים', 'wolt': 'משלוחים', 'משלוח': 'משלוחים', 'תן ביס': 'משלוחים', 'מסעדה': 'אוכל בחוץ', 'קפה': 'אוכל בחוץ', 'ארוחה': 'אוכל בחוץ',
    'חניה': 'רכב', 'טסט': 'רכב', 'מוסך': 'רכב', 'רכבת': 'תחבורה', 'אוטובוס': 'תחבורה', 'מונית': 'תחבורה', 'גט': 'תחבורה',
    'חשמל': 'חשבונות', 'מים': 'חשבונות', 'ארנונה': 'חשבונות', 'גז': 'חשבונות', 'שכירות': 'דיור', 'ביטוח': 'ביטוח',
    'מתנה': 'מתנות', 'חתונה': 'מתנות', 'בגדים': 'ביגוד', 'נעליים': 'ביגוד', 'סרט': 'בילויים', 'בר': 'בילויים', 'רופא': 'בריאות', 'תרופות': 'בריאות',
    'תפוזים': 'עסק: חומרי גלם', 'טכנאי': 'עסק: שירות ותחזוקה', 'פרסום': 'עסק: שיווק', 'ספרים': 'לימודים', 'שכר לימוד': 'לימודים',
    'משכורת': 'משכורת', 'לקוח': 'הכנסה מלקוח', 'החזר': 'החזר',
  };
  let category = 'אחר';
  for (const [k, v] of Object.entries(aliases)) if (rest.toLowerCase().includes(k)) { category = v; break; }
  if (category === 'אחר') for (const c of cats) if (rest.includes(c)) { category = c; break; }
  const wallet: Tx['wallet'] = /juice|ג'וס|ג׳וס|מכונה|תפוזים/i.test(text) ? 'juicelab' : /shopify|שופיפיי/i.test(text) ? 'shopify' : 'personal';
  return { amount, kind: isIncome ? 'income' : 'expense', category, merchant: rest || undefined, wallet };
}

export type Insight = { id: string; level: 'red' | 'yellow' | 'green'; text: string; task?: { title: string; world: 'work' | 'personal' } };

/** Fixed rules; AI weekly analysis comes later. Each insight can become a task. */
export function insights(m: MoneyState, today: string): Insight[] {
  const out: Insight[] = [];
  const month = monthKey(today);
  const prev = addMonths(month, -1);
  const d = fromKey(today);

  // duplicate charge: same amount & merchant within 1 day
  const ex = expenses(m.txs).filter((t) => t.date >= addDays(today, -30));
  for (let i = 0; i < ex.length; i++)
    for (let j = i + 1; j < ex.length; j++) {
      const a = ex[i], b = ex[j];
      if (a.amount === b.amount && a.merchant && a.merchant === b.merchant && Math.abs(fromKey(a.date).getTime() - fromKey(b.date).getTime()) <= 864e5)
        out.push({ id: `dup-${a.id}-${b.id}`, level: 'red', text: `חיוב כפול אפשרי: ${a.merchant} ${ils(a.amount)} פעמיים`, task: { title: `לבדוק חיוב כפול ב${a.merchant}`, world: 'personal' } });
    }

  // category over last month by 20%+ (projected to month end)
  const dayOfMonth = d.getDate();
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const cur = byCategory(inMonth(m.txs, month).filter((t) => t.wallet === 'personal'));
  const last = byCategory(inMonth(m.txs, prev).filter((t) => t.wallet === 'personal'));
  for (const [c, v] of Object.entries(cur)) {
    const proj = (v / dayOfMonth) * daysInMonth;
    if (last[c] && dayOfMonth >= 7 && proj > last[c] * 1.2 && proj - last[c] > 100)
      out.push({ id: `cat-${month}-${c}`, level: 'yellow', text: `${c}: בקצב של ${ils(proj)} החודש, לעומת ${ils(last[c])} בחודש שעבר`, task: { title: `לבדוק הוצאות ${c}`, world: 'personal' } });
  }

  // fixed charge in next 3 days / price change / commitment ending
  for (const f of m.fixed) {
    const occ = new Date(d.getFullYear(), d.getMonth(), f.day);
    if (occ < d) occ.setMonth(occ.getMonth() + 1);
    const days = Math.round((occ.getTime() - d.getTime()) / 864e5);
    if (days <= 3) out.push({ id: `fx-${f.id}-${dayKey(occ)}`, level: 'green', text: `${f.name} (${ils(f.amount)}) יורד בעוד ${days === 0 ? 'היום' : days + ' ימים'}` });
    if (f.prevAmount && f.amount > f.prevAmount)
      out.push({ id: `fxup-${f.id}-${f.amount}`, level: 'red', text: `${f.name} עלה מ-${ils(f.prevAmount)} ל-${ils(f.amount)}`, task: { title: `להשוות הצעות: ${f.name}`, world: 'personal' } });
    if (f.until && f.until <= addMonths(month, 1))
      out.push({ id: `fxend-${f.id}`, level: 'yellow', text: `ההתחייבות ל${f.name} מסתיימת ב-${f.until}`, task: { title: `להחליט על חידוש ${f.name}`, world: 'personal' } });
  }

  // unpaid Juice Lab clients: income tagged with machine expected monthly but missing this month after the 15th
  if (dayOfMonth > 15)
    for (const mc of m.machines) {
      const paidPrev = m.txs.some((t) => t.kind === 'income' && t.machineId === mc.id && monthKey(t.date) === prev);
      const paidNow = m.txs.some((t) => t.kind === 'income' && t.machineId === mc.id && monthKey(t.date) === month);
      if (paidPrev && !paidNow)
        out.push({ id: `unpaid-${mc.id}-${month}`, level: 'red', text: `${mc.name} עוד לא שילם החודש`, task: { title: `גבייה: ${mc.name}`, world: 'work' } });
    }

  // cushion
  const sm = safetyMonths(m, today);
  if (m.cushion > 0 && sm < m.cushionMonths)
    out.push({ id: `cushion-${month}`, level: 'yellow', text: `כרית הביטחון מכסה ${sm.toFixed(1)} חודשים מתוך יעד ${m.cushionMonths}` });

  // invest suggestion late in month
  const inv = investSuggestion(m, today);
  if (dayOfMonth >= 20 && inv.invest >= 200)
    out.push({ id: `inv-${month}`, level: 'green', text: `נשאר עודף של ${ils(inv.invest)} אחרי הכרית. להעביר להשקעה?`, task: { title: `להעביר ${ils(inv.invest)} לחשבון ההשקעות`, world: 'personal' } });

  // gifts coming in 10 days
  for (const g of m.gifts)
    if (g.date >= today && g.date <= addDays(today, 10) && !g.given)
      out.push({ id: `gift-${g.id}`, level: 'green', text: `${g.title} ב-${g.date.slice(8)}/${g.date.slice(5, 7)}: תקציב מתנה ${ils(g.budget)}`, task: { title: `מתנה: ${g.title}`, world: 'personal' } });

  return out.filter((i) => !m.dismissed.includes(i.id));
}
