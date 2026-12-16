import { addDays, fromKey, weekOf } from '../store/dates';
import { addMonths, cycle, fixedMonthly, fixedRemaining, monthKey, pendingCard } from './logic';
import type { MoneyState, Tx } from './types';

/** Day-to-day spending that a weekly cap should cover (not rent, not money moved to savings). */
const isVariable = (t: Tx) => t.kind === 'expense' && t.wallet === 'personal' && t.category !== 'דיור' && t.category !== 'חיסכון והשקעה';
const sum = (xs: Tx[]) => xs.reduce((s, t) => s + t.amount, 0);
const dim = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate();
/** Does a monthly charge on day `day` fall on this date? (day 31 lands on the 30th in a short month) */
const hits = (date: string, day: number) => {
  const d = fromKey(date);
  return d.getDate() === Math.min(day, dim(d.getFullYear(), d.getMonth()));
};

/** Monthly salary: what was set in settings, or the average of the last 3 months of "משכורת" on its usual day. */
export function expectedIncome(m: MoneyState, today: string): { amount: number; day: number; guessed: boolean } | null {
  if (m.salary?.amount) return { ...m.salary, guessed: false };
  const cur = monthKey(today);
  const months = [1, 2, 3].map((i) => addMonths(cur, -i));
  const pay = m.txs.filter((t) => t.kind === 'income' && t.wallet === 'personal' && t.category === 'משכורת' && months.includes(monthKey(t.date)));
  if (!pay.length) return null;
  const per = months.map((mo) => sum(pay.filter((t) => monthKey(t.date) === mo))).filter((v) => v > 0);
  const days = pay.map((t) => Number(t.date.slice(8))).sort((a, b) => a - b);
  return { amount: Math.round(per.reduce((a, b) => a + b, 0) / per.length), day: days[Math.floor(days.length / 2)], guessed: true };
}

/** Everyday spending per day: last 90 days of history, or this cycle so far when history is short. */
export function dailyPace(m: MoneyState, today: string) {
  const from = addDays(today, -90);
  const xs = m.txs.filter((t) => isVariable(t) && t.date > from && t.date <= today);
  if (!xs.length) return 0;
  const first = xs.reduce((a, t) => (t.date < a ? t.date : a), today);
  const span = Math.round((fromKey(today).getTime() - fromKey(first).getTime()) / 864e5) + 1;
  if (span < 7) return 0; // a few days say nothing about a month
  return sum(xs) / span;
}

export type Point = { date: string; bal: number };

/**
 * Bank balance for the next `days` days. Card spending piles up and leaves the account on the
 * billing day; fixed charges and salary hit on their own days; planned gifts count on their date.
 */
export function forecast(m: MoneyState, today: string, days = 30) {
  const pace = dailyPace(m, today);
  const inc = expectedIncome(m, today);
  const fixed = m.fixed.filter((f) => f.wallet === 'personal');
  let bal = m.balance;
  let card = pendingCard(m, today);
  const pts: Point[] = [{ date: today, bal }];
  for (let i = 1; i <= days; i++) {
    const d = addDays(today, i);
    card += pace;
    for (const g of m.gifts) if (g.date === d && !g.given) card += g.budget;
    if (cycle(d, m.billingDay).start === d) { bal -= card; card = 0; }
    for (const f of fixed) if ((!f.until || f.until >= monthKey(d)) && hits(d, f.day)) bal -= f.amount;
    if (inc && hits(d, inc.day)) bal += inc.amount;
    pts.push({ date: d, bal: Math.round(bal) });
  }
  const low = pts.reduce((a, p) => (p.bal < a.bal ? p : a), pts[0]);
  const below = pts.find((p) => p.bal < 0);
  return { pts, low, below, pace, inc, end: pts[pts.length - 1] };
}

/**
 * This week's cap (Sunday to Saturday). With a salary: (salary − fixed − saving) spread over the month.
 * Without one: what is free until the next card charge, spread over the days left.
 */
export function weekly(m: MoneyState, today: string, season?: { kind: string; from: string; until?: string; cap?: number }) {
  const week = weekOf(today);
  const spent = sum(m.txs.filter((t) => isVariable(t) && t.date >= week[0] && t.date <= today));
  const d = fromKey(today);
  const monthDays = dim(d.getFullYear(), d.getMonth());
  const inc = expectedIncome(m, today);
  let cap: number;
  let basis: 'manual' | 'income' | 'balance';
  let basis2: 'season' | undefined;
  if (season?.cap && season.kind !== 'off') { cap = season.cap; basis = 'manual'; basis2 = 'season'; }
  else if (season?.cap && season.kind === 'off') {
    // Time off: one budget for the whole period, spread evenly over its days.
    const n = season.until ? Math.max(1, Math.round((fromKey(season.until).getTime() - fromKey(season.from).getTime()) / 864e5) + 1) : 7;
    cap = (season.cap * 7) / n; basis = 'manual'; basis2 = 'season';
  }
  else if (m.weekCap) { cap = m.weekCap; basis = 'manual'; }
  else if (inc) {
    const forMonth = inc.amount - fixedMonthly(m.fixed.filter((f) => f.wallet === 'personal'), monthKey(today)) - (m.saveMonthly ?? 0);
    cap = (Math.max(0, forMonth) * 7) / monthDays;
    basis = 'income';
  } else {
    // Free until the next charge, counted from the start of this week so the cap stays put all week.
    const c = cycle(today, m.billingDay);
    const free = m.balance - pendingCard(m, today) - fixedRemaining(m, today) - (m.saveMonthly ?? 0) + spent;
    const left = Math.round((fromKey(c.nextCharge).getTime() - fromKey(week[0]).getTime()) / 864e5);
    cap = left > 0 ? (Math.max(0, free) * Math.min(7, left)) / left : 0;
    basis = 'balance';
  }
  cap = Math.round(cap / 10) * 10;
  const daysLeft = 7 - d.getDay(); // including today
  const left = cap - spent;
  return { cap, spent, left, perDay: left > 0 ? left / daysLeft : 0, daysLeft, basis, season: basis2, ready: cap > 0 };
}

/** A card SMS in another currency: the shekel amount is not known until the charge. */
export const fxPending = (t: { source?: string; note?: string }) => t.source === 'sms' && !!t.note;

export const reviewQueue = (m: MoneyState) => m.txs.filter((t) => t.review).sort((a, b) => b.createdAt - a.createdAt);
