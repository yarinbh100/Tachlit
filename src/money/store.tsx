import AsyncStorage from '../platform/secure';
import React, { createContext, useContext, useEffect, useReducer, useRef } from 'react';
import { uid } from '../store/logic';
import { defaultMoney } from './logic';
import { fxPending } from './forecast';
import { guessCategory, merchantKey, type SmsTx } from './sms';
import type { Challenge, Fixed, GiftEvent, Holding, Machine, MoneyState, Tx } from './types';

const KEY = 'tachlit/money/v1';

type A =
  | { type: 'load'; s: MoneyState }
  | { type: 'addTx'; tx: Omit<Tx, 'id' | 'createdAt'> }
  | { type: 'delTx'; id: string }
  | { type: 'smsTx'; tx: SmsTx }
  | { type: 'fixTx'; id: string; patch: Partial<Omit<Tx, 'id'>> }
  | { type: 'categorize'; id: string; category: string; wallet?: Tx['wallet'] }
  | { type: 'upsertFixed'; f: Omit<Fixed, 'id'> & { id?: string } }
  | { type: 'delFixed'; id: string }
  | { type: 'upsertHolding'; h: Omit<Holding, 'id'> & { id?: string } }
  | { type: 'delHolding'; id: string }
  | { type: 'upsertGift'; g: Omit<GiftEvent, 'id'> & { id?: string } }
  | { type: 'delGift'; id: string }
  | { type: 'upsertMachine'; m: Omit<Machine, 'id'> & { id?: string } }
  | { type: 'delMachine'; id: string }
  | { type: 'setChallenge'; c?: Challenge }
  | { type: 'set'; patch: Partial<Pick<MoneyState, 'balance' | 'billingDay' | 'cushion' | 'cushionMonths' | 'salary' | 'weekCap' | 'saveMonthly'>> }
  | { type: 'dismiss'; id: string }
  | { type: 'importTxs'; add: Omit<Tx, 'id'>[]; fix: { id: string; patch: Partial<Tx> }[]; balance?: number };

function upsert<T extends { id: string }>(list: T[], item: Omit<T, 'id'> & { id?: string }, map?: (old: T | undefined, n: T) => T): T[] {
  if (item.id && list.some((x) => x.id === item.id)) return list.map((x) => (x.id === item.id ? (map ? map(x, { ...x, ...item } as T) : ({ ...x, ...item } as T)) : x));
  return [...list, { ...item, id: uid() } as T];
}

function reducer(s: MoneyState, a: A): MoneyState {
  switch (a.type) {
    case 'load': return a.s;
    case 'addTx': {
      const tx: Tx = { ...a.tx, id: uid(), createdAt: Date.now() };
      return { ...s, txs: [...s.txs, tx] };
    }
    case 'delTx': return { ...s, txs: s.txs.filter((t) => t.id !== a.id) };
    case 'smsTx': {
      const p = a.tx;
      // Already typed by hand that day, or the same message forwarded twice: skip.
      const dup = s.txs.some((t) => t.kind === p.kind && Math.abs(t.amount - p.amount) < 0.01 && t.date === p.date && (t.source !== 'sms' ? true : merchantKey(t.merchant) === merchantKey(p.merchant) && Math.abs(t.createdAt - p.at) < 120_000));
      if (dup) return s;
      const key = merchantKey(p.merchant);
      const known = key ? s.learned?.[key] : undefined;
      const guess = known ?? guessCategory(p.merchant, p.kind);
      const foreign = p.currency !== 'ILS';
      const tx: Tx = {
        id: uid(), createdAt: p.at, source: 'sms', kind: p.kind, amount: p.amount, date: p.date, hour: p.hour,
        merchant: p.merchant, card: p.card, installments: p.installments && p.installments > 1 ? p.installments : undefined,
        category: guess.category, wallet: guess.wallet,
        note: foreign ? `${p.amount} ${p.currency}, הסכום בשקלים יתעדכן בחיוב` : undefined,
        review: !known || foreign,
      };
      return { ...s, txs: [...s.txs, tx] };
    }
    case 'fixTx': return { ...s, txs: s.txs.map((t) => (t.id === a.id ? { ...t, ...a.patch } : t)) };
    case 'categorize': {
      const t0 = s.txs.find((t) => t.id === a.id);
      if (!t0) return s;
      const key = merchantKey(t0.merchant);
      const wallet = a.wallet ?? t0.wallet;
      const learned = key ? { ...s.learned, [key]: { category: a.category, wallet } } : s.learned;
      // One answer covers every waiting charge from the same place.
      const txs = s.txs.map((t) => (t.id === a.id || (key && t.review && merchantKey(t.merchant) === key && !fxPending(t)) ? { ...t, category: a.category, wallet, review: false } : t));
      return { ...s, txs, learned };
    }
    case 'upsertFixed':
      // remember the old amount so a price rise can be flagged
      return { ...s, fixed: upsert(s.fixed, a.f, (old, n) => (old && old.amount !== n.amount ? { ...n, prevAmount: old.amount } : n)) };
    case 'delFixed': return { ...s, fixed: s.fixed.filter((x) => x.id !== a.id) };
    case 'upsertHolding': return { ...s, holdings: upsert(s.holdings, a.h, (old, n) => (old && old.value !== n.value ? { ...n, prevValue: old.value } : n)) };
    case 'delHolding': return { ...s, holdings: s.holdings.filter((x) => x.id !== a.id) };
    case 'upsertGift': return { ...s, gifts: upsert(s.gifts, a.g) };
    case 'delGift': return { ...s, gifts: s.gifts.filter((x) => x.id !== a.id) };
    case 'upsertMachine': return { ...s, machines: upsert(s.machines, a.m) };
    case 'delMachine': return { ...s, machines: s.machines.filter((x) => x.id !== a.id) };
    case 'setChallenge': return { ...s, challenge: a.c };
    case 'set': return { ...s, ...a.patch };
    case 'importTxs': {
      const fix = new Map(a.fix.map((f) => [f.id, f.patch]));
      const txs = s.txs.map((t) => (fix.has(t.id) ? { ...t, ...fix.get(t.id) } : t));
      return { ...s, txs: [...txs, ...a.add.map((t) => ({ ...t, id: uid() }))], ...(a.balance !== undefined ? { balance: a.balance } : {}) };
    }
    case 'dismiss': return { ...s, dismissed: [...s.dismissed, a.id] };
  }
}

const Ctx = createContext<{ m: MoneyState; md: React.Dispatch<A> } | null>(null);

export function MoneyProvider({ children }: { children: React.ReactNode }) {
  const [m, md] = useReducer(reducer, undefined, defaultMoney);
  const loaded = useRef(false);
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw) md({ type: 'load', s: { ...defaultMoney(), ...JSON.parse(raw) } }); })
      .catch(() => {})
      .finally(() => { loaded.current = true; });
  }, []);
  useEffect(() => { if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(m)).catch(() => {}); }, [m]);
  return <Ctx.Provider value={{ m, md }}>{children}</Ctx.Provider>;
}

export function useMoney() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useMoney outside MoneyProvider');
  return c;
}
