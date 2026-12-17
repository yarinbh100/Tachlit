import React, { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Chip, Row, T } from '../components/ui';
import { addDays, formatDM, fromKey, hebrewDayLetters } from '../store/dates';
import type { CalEvent } from '../store/types';
import { colors, shadow } from '../theme';
import { DayStrip, FreeDayLine, dayLoads, lighterDay } from '../components/DayStrip';
import { ON_GLASS } from '../components/Sheet';
import { useStore } from '../store/store';
import { loadByDay } from '../store/logic';

const GREEN = '#16794A';
const DAY_START = 8 * 60;
const DAY_END = 22 * 60;
/** A time range kept left to right inside Hebrew text. */
const range = (a: number, b: number) => `\u2066${hm(a)}–${hm(b)}\u2069`;
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export const LENS = [15, 30, 60, 90, 120];
export const lenLabel = (m: number) => (m === 60 ? 'שעה' : m === 90 ? 'שעה וחצי' : m === 120 ? 'שעתיים' : m < 60 ? `${m} דק׳` : `${m / 60} ש׳`);
const lenWord = (m: number) => (m === 60 ? 'לשעה' : m === 90 ? 'לשעה וחצי' : m === 120 ? 'לשעתיים' : `ל־${lenLabel(m)}`);

export const dayName = (k: string, today: string) =>
  k === today ? 'היום' : k === addDays(today, 1) ? 'מחר' : `${hebrewDayLetters[fromKey(k).getDay()]}׳ ${formatDM(k)}`;

type Busy = { s: number; e: number; title: string };
/** Busy blocks of one day, in minutes from midnight, sorted. */
export function busyOn(events: CalEvent[], day: string, skipId?: string): Busy[] {
  return events
    .filter((x) => x.date === day && x.id !== skipId)
    .map((x) => ({ s: x.hour * 60 + x.minute, e: x.hour * 60 + x.minute + (x.minutes || 60), title: x.title }))
    .sort((a, b) => a.s - b.s);
}

/** First free start in [from, until) on a day that fits `len` minutes, on a 15-minute grid. */
function firstFree(busy: Busy[], from: number, until: number, len: number) {
  let t = Math.ceil(from / 15) * 15;
  while (t + len <= until) {
    const clash = busy.find((b) => b.s < t + len && b.e > t);
    if (!clash) return t;
    t = Math.ceil(clash.e / 15) * 15;
  }
  return undefined;
}

export type Slot = { date: string; start: number; why: string };

/** Up to three free times: the next free one, this evening, tomorrow morning (or the next free morning). */
export function suggestSlots(events: CalEvent[], today: string, now: Date, len: number, skipId?: string): Slot[] {
  const out: Slot[] = [];
  const nowMin = now.getHours() * 60 + now.getMinutes() + 15;
  const why = (busy: Busy[], start: number, fallback: string) => {
    const before = [...busy].reverse().find((b) => b.e <= start);
    const after = busy.find((b) => b.s >= start + len);
    if (before && after) return `בין ${before.title} ל${after.title}`;
    if (before) return `אחרי ${before.title}`;
    if (after) return `לפני ${after.title}`;
    return fallback;
  };
  const add = (date: string, start: number | undefined, fallback: string) => {
    if (start === undefined || out.some((o) => o.date === date && Math.abs(o.start - start) < len)) return;
    out.push({ date, start, why: why(busyOn(events, date, skipId), start, fallback) });
  };
  // next free, today or one of the next days
  for (let i = 0; i < 14; i++) {
    const d = addDays(today, i);
    const s = firstFree(busyOn(events, d, skipId), i === 0 ? Math.max(DAY_START, nowMin) : DAY_START + 60, DAY_END, len);
    if (s !== undefined) { add(d, s, 'הזמן הפנוי הבא'); break; }
  }
  // this evening
  const eve = firstFree(busyOn(events, today, skipId), Math.max(19 * 60, nowMin), DAY_END, len);
  add(today, eve, 'הערב פנוי');
  // a free morning
  for (let i = 1; i < 14 && out.length < 3; i++) {
    const d = addDays(today, i);
    const s = firstFree(busyOn(events, d, skipId), 9 * 60, 12 * 60, len);
    if (s !== undefined) { add(d, s, 'בוקר פנוי'); break; }
  }
  // fill up with later free times if something was skipped
  for (let i = 1; i < 14 && out.length < 3; i++) {
    const d = addDays(today, i);
    add(d, firstFree(busyOn(events, d, skipId), 16 * 60, DAY_END, len), 'אחר הצהריים פנוי');
  }
  return out.slice(0, 3);
}

/** A thin bar of the day 08:00 to 22:00: busy in grey, the picked time in green. Right = morning. */
export function DayBar({ busy, start, len }: { busy: Busy[]; start?: number; len: number }) {
  const span = DAY_END - DAY_START;
  const pos = (s: number, e: number) => {
    const a = Math.max(DAY_START, s), b = Math.min(DAY_END, e);
    return b <= a ? null : { right: `${((a - DAY_START) / span) * 100}%` as const, width: `${((b - a) / span) * 100}%` as const };
  };
  const pick = start !== undefined ? pos(start, start + len) : null;
  return (
    <View style={s.bar} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {busy.map((b, i) => { const p = pos(b.s, b.e); return p ? <View key={i} style={[s.barBusy, p]} /> : null; })}
      {pick && <View style={[s.barPick, pick]} />}
    </View>
  );
}

const ITEM = 40;
/** A scroll wheel that snaps to rows. Five rows show, the middle one is picked. */
export function Wheel<V>({ items, value, onChange, flex = 1, label, rows = 5, itemH = ITEM, dim }: { items: { v: V; t: string }[]; value: V; onChange: (v: V) => void; flex?: number; label: string; rows?: 3 | 5; itemH?: number; dim?: boolean }) {
  const ITEM_H = itemH, pad = (rows - 1) / 2;
  const ref = useRef<any>(null);
  const idx = Math.max(0, items.findIndex((i) => i.v === value));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const settling = useRef(false);
  useEffect(() => {
    settling.current = true;
    ref.current?.scrollTo({ y: idx * ITEM_H, animated: true });
    const t = setTimeout(() => { settling.current = false; }, 350);
    return () => clearTimeout(t);
  }, [idx]);
  const onScroll = (y: number) => {
    if (settling.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const i = Math.min(items.length - 1, Math.max(0, Math.round(y / ITEM_H)));
      if (items[i] && items[i].v !== value) onChange(items[i].v);
      else ref.current?.scrollTo({ y: i * ITEM_H, animated: true });
    }, 120);
  };
  return (
    <View style={{ flex, height: ITEM_H * rows, opacity: dim ? 0.45 : 1 }} accessibilityLabel={label} accessibilityValue={{ text: items[idx]?.t }}>
      <ScrollView ref={ref} showsVerticalScrollIndicator={false} snapToInterval={ITEM_H} decelerationRate="fast" scrollEventThrottle={16}
        onScroll={(ev) => onScroll(ev.nativeEvent.contentOffset.y)} contentContainerStyle={{ paddingVertical: ITEM_H * pad }}>
        {items.map((it, i) => {
          const d = Math.abs(i - idx);
          return (
            <Pressable key={String(it.v)} onPress={() => onChange(it.v)} style={[s.item, { height: ITEM_H }]} accessibilityRole="button" accessibilityLabel={it.t}>
              <T style={{ fontSize: d === 0 ? 22 : 17, fontWeight: d === 0 ? '800' : '500', color: d === 0 ? colors.ink : d === 1 ? '#6E6B75' : '#8A8791', fontVariant: ['tabular-nums'] }}>{it.t}</T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Pick a time: how long first, then free times from the calendar, then wheels that follow the pick. */
export function TimePick({ date, hour, minute, minutes, onChange, events, today, skipId, green }: {
  date?: string; hour?: number; minute?: number; minutes?: number; events: CalEvent[]; today: string; skipId?: string;
  onChange: (p: { date?: string; hour?: number; minute?: number; minutes?: number }) => void;
  green?: { date?: boolean; hour?: boolean; minutes?: boolean };
}) {
  const len = minutes || 60;
  const slots = React.useMemo(() => suggestSlots(events, today, new Date(), len, skipId), [events, today, len, skipId]);
  const d = date ?? today;
  const h = hour ?? 9;
  const m = minute ?? 0;
  const start = hour !== undefined ? h * 60 + m : undefined;
  const busy = busyOn(events, d, skipId);
  const clash = start !== undefined ? busy.find((b) => b.s < start + len && b.e > start) : undefined;
  const lbl = (on: boolean | undefined, t: string) => <T style={[s.label, on && { color: GREEN }]}>{t}</T>;

  const { state } = useStore();
  const loads = dayLoads(state, today, 30);
  if (!loads.some((x) => x.key === d)) loads.unshift(...loadByDay(state, [d]));
  const hourItems = Array.from({ length: 24 }, (_, i) => ({ v: i, t: String(i).padStart(2, '0') }));
  const mins = Array.from({ length: 12 }, (_, i) => i * 5);
  if (!mins.includes(m)) mins.push(m), mins.sort((a, b) => a - b);
  const minItems = mins.map((x) => ({ v: x, t: String(x).padStart(2, '0') }));

  return (
    <View style={{ gap: 8 }}>
      {lbl(green?.minutes, 'כמה זמן')}
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {LENS.map((x) => <Chip key={x} label={lenLabel(x)} active={len === x} onPress={() => onChange({ minutes: x })} />)}
        {!LENS.includes(len) && <Chip label={lenLabel(len)} active />}
      </Row>
      {slots.length > 0 && (
        <>
          {lbl(false, `פנוי אצלך ביומן, ${lenWord(len)}`)}
          <View style={s.card}>
            {slots.map((sl, i) => {
              const on = date === sl.date && start === sl.start;
              return (
                <Pressable key={sl.date + sl.start} onPress={() => onChange({ date: sl.date, hour: Math.floor(sl.start / 60), minute: sl.start % 60 })}
                  accessibilityRole="radio" accessibilityState={{ checked: on }}
                  style={[s.slot, i > 0 && s.slotLine, on && s.slotOn, i === 0 && s.top, i === slots.length - 1 && s.bottom]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T style={s.slotT}>{dayName(sl.date, today)} {range(sl.start, sl.start + len)}</T>
                    <T style={s.slotWhy} numberOfLines={1}>{sl.why}</T>
                    <DayBar busy={busyOn(events, sl.date, skipId)} start={sl.start} len={len} />
                  </View>
                  <View style={[s.radio, on && s.radioOn]}>{on && <T style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>✓</T>}</View>
                </Pressable>
              );
            })}
          </View>
          <Row style={{ gap: 10, marginVertical: 2 }}>
            <View style={s.rule} /><T style={{ fontSize: 12, color: colors.muted }}>או זמן אחר</T><View style={s.rule} />
          </Row>
        </>
      )}
      {lbl(green?.date || green?.hour, 'מתי')}
      <View>
        <DayStrip loads={loads} value={d} onChange={(v) => onChange({ date: v, hour: h, minute: m })} free={lighterDay(loads, d)?.key} glass />
        <FreeDayLine loads={loads} value={d} today={today} onMove={(v) => onChange({ date: v, hour: h, minute: m })} />
      </View>
      <View style={[s.card, s.wheels, ON_GLASS]}>
        <View style={s.band} pointerEvents="none" />
        <Row style={{ justifyContent: 'center', gap: 6 }}>
          <Wheel label="דקות" rows={3} itemH={36} items={minItems} value={m} onChange={(v) => onChange({ date: d, hour: h, minute: v })} />
          <T style={{ fontSize: 20, fontWeight: '800' }}>:</T>
          <Wheel label="שעה" rows={3} itemH={36} items={hourItems} value={h} onChange={(v) => onChange({ date: d, hour: v, minute: m })} />
        </Row>
      </View>
      {start !== undefined && (
        <T style={[s.sum, clash && { color: '#B0331F' }]}>
          {dayName(d, today)}, {range(start, start + len)}{clash ? ` · נופל על ${clash.title}` : busy.length ? ' · הזמן פנוי' : ''}
        </T>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '700', color: '#55525a', marginTop: 4, textAlign: 'right' },
  card: { backgroundColor: '#fff', borderRadius: 18, ...shadow },
  slot: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10 },
  slotLine: { borderTopWidth: 1, borderTopColor: '#EFEDE7' },
  slotOn: { backgroundColor: '#F2FAF5' },
  top: { borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  bottom: { borderBottomLeftRadius: 18, borderBottomRightRadius: 18 },
  slotT: { fontSize: 15, fontWeight: '800', textAlign: 'right' },
  slotWhy: { fontSize: 12, color: '#5F5C66', textAlign: 'right' },
  radio: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: '#DAD7CF', alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: GREEN, borderColor: GREEN },
  bar: { height: 6, borderRadius: 3, backgroundColor: '#EFEDE7', marginTop: 4, position: 'relative' },
  barBusy: { position: 'absolute', top: 0, bottom: 0, backgroundColor: '#B9B6BE', borderRadius: 3 },
  barPick: { position: 'absolute', top: -2, bottom: -2, backgroundColor: '#1E8A4C', borderRadius: 4 },
  rule: { flex: 1, height: 1, backgroundColor: '#DAD7CF' },
  wheels: { paddingHorizontal: 40, position: 'relative', overflow: 'hidden', borderRadius: 22 },
  band: { position: 'absolute', left: 40, right: 40, top: 36, height: 36, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.05)' },
  item: { height: ITEM, alignItems: 'center', justifyContent: 'center' },
  sum: { textAlign: 'center', fontSize: 15, fontWeight: '700' },
});
