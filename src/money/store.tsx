import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useReducer, useRef } from 'react';
import { uid } from '../store/logic';
import { defaultMoney } from './logic';
import type { Challenge, Fixed, GiftEvent, Holding, Machine, MoneyState, Tx } from './types';

const KEY = 'tachlit/money/v1';

type A =
  | { type: 'load'; s: MoneyState }
  | { type: 'addTx'; tx: Omit<Tx, 'id' | 'createdAt'> }
  | { type: 'delTx'; id: string }
  | { type: 'upsertFixed'; f: Omit<Fixed, 'id'> & { id?: string } }
  | { type: 'delFixed'; id: string }
  | { type: 'upsertHolding'; h: Omit<Holding, 'id'> & { id?: string } }
  | { type: 'delHolding'; id: string }
  | { type: 'upsertGift'; g: Omit<GiftEvent, 'id'> & { id?: string } }
  | { type: 'delGift'; id: string }
  | { type: 'upsertMachine'; m: Omit<Machine, 'id'> & { id?: string } }
  | { type: 'delMachine'; id: string }
  | { type: 'setChallenge'; c?: Challenge }
  | { type: 'set'; patch: Partial<Pick<MoneyState, 'balance' | 'billingDay' | 'cushion' | 'cushionMonths'>> }
  | { type: 'dismiss'; id: string };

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
