import React, { useEffect, useRef } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { addDays, formatDM, fromKey, hebrewDayLetters } from '../store/dates';
import { loadByDay } from '../store/logic';
import type { State } from '../store/types';
import { T } from './ui';

const GREEN = '#16794A';
const W = 60, GAP = 8;
export const BUSY_AT = 6;

export const dayShort = (k: string, today: string) =>
  k === today ? 'היום' : k === addDays(today, 1) ? 'מחר' : `${hebrewDayLetters[fromKey(k).getDay()]}׳ ${formatDM(k)}`;
const dayLong = (k: string) => `${['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'][fromKey(k).getDay()]} ${formatDM(k)}`;

/** Load of the next `n` days, minus the task being edited (it should not count against its own day). */
export function dayLoads(state: State, today: string, n = 14, skip?: { date?: string }) {
  return loadByDay(state, Array.from({ length: n }, (_, i) => addDays(today, i))).map((d) => (skip?.date && d.key === skip.date ? { ...d, count: Math.max(0, d.count - 1) } : d));
}

/** The picked day is busy: the nearest lighter day ahead (fewest tasks, nearest first). */
export function lighterDay(loads: { key: string; count: number }[], picked: string) {
  const cur = loads.find((d) => d.key === picked);
  if (!cur || cur.count < BUSY_AT) return undefined;
  const ahead = loads.filter((d) => d.key > picked && d.count <= Math.max(2, Math.floor(cur.count / 3)));
  return ahead[0] ?? [...loads].filter((d) => d.key !== picked).sort((a, b) => a.count - b.count)[0];
}

/**
 * Days in a strip you slide sideways (approved 17/12): letter and date, with a thin load bar
 * (green, amber, red). The day suggested when yours is busy carries a small "פנוי" tag.
 */
export function DayStrip({ loads, value, onChange, free, glass }: { loads: { key: string; count: number }[]; value: string; onChange: (k: string) => void; free?: string; glass?: boolean }) {
  const ref = useRef<any>(null);
  const idx = Math.max(0, loads.findIndex((d) => d.key === value));
  // Keep the picked day in view (the strip is flipped for right-to-left, so offsets count from the right).
  useEffect(() => {
    const t = setTimeout(() => ref.current?.scrollTo({ x: Math.max(0, idx - 2) * (W + GAP), animated: true }), 60);
    return () => clearTimeout(t);
  }, [idx]);
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} style={{ transform: [{ scaleX: -1 }], marginHorizontal: -14 }}
      contentContainerStyle={{ gap: GAP, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 2 }} accessibilityRole="radiogroup" accessibilityLabel="יום">
      {loads.map((d) => {
        const on = d.key === value;
        const lvl = d.count >= BUSY_AT ? '#E5484D' : d.count >= 3 ? '#E8A33B' : '#34C77B';
        const k = fromKey(d.key);
        return (
          <Pressable key={d.key} onPress={() => onChange(d.key)} accessibilityRole="radio" accessibilityState={{ checked: on }}
            accessibilityLabel={`${dayLong(d.key)}, ${d.count} משימות`}
            style={[s.day, glass && s.onGlass, on && s.on, { transform: [{ scaleX: -1 }, { scale: on ? 1.04 : 1 }] }]}>
            {free === d.key && !on && <View style={s.tag}><T style={s.tagT}>פנוי</T></View>}
            <T style={[s.letter, on && { color: 'rgba(255,255,255,.7)' }]}>{hebrewDayLetters[k.getDay()]}׳</T>
            <T style={[s.num, on && { color: '#fff' }]}>{k.getDate()}</T>
            <View style={s.track}><View style={[s.fill, { width: `${Math.min(100, 12 + d.count * 11)}%`, backgroundColor: lvl }]} /></View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** One quiet line under the strip: busy today, a lighter day, and a tap to move. */
export function FreeDayLine({ loads, value, today, onMove }: { loads: { key: string; count: number }[]; value: string; today: string; onMove: (k: string) => void }) {
  const cur = loads.find((d) => d.key === value);
  const free = lighterDay(loads, value);
  if (!cur) return null;
  if (!free) return <T style={s.line}>{dayShort(value, today)}: {cur.count === 0 ? 'עוד אין משימות' : `${cur.count} משימות`}</T>;
  return (
    <Pressable onPress={() => onMove(free.key)} accessibilityRole="button" accessibilityLabel={`להעביר ל${dayLong(free.key)}`} style={s.lineRow}>
      <T style={s.line}>
        {dayShort(value, today)} עמוס ({cur.count}). <T style={[s.line, { color: GREEN, fontWeight: '800' }]}>{dayLong(free.key)} כמעט פנוי</T>
        <T style={[s.line, { color: GREEN, fontWeight: '800', textDecorationLine: 'underline' }]}> · להעביר</T>
      </T>
    </Pressable>
  );
}

const web = Platform.OS === 'web';
const s = StyleSheet.create({
  day: { width: W, borderRadius: 18, backgroundColor: '#fff', paddingTop: 8, paddingBottom: 8, alignItems: 'center', gap: 2, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.08)' },
  onGlass: { backgroundColor: web ? 'rgba(255,255,255,0.55)' : '#fff' },
  on: { backgroundColor: '#141418', borderColor: '#141418' },
  letter: { fontSize: 12, color: '#6A6F76', textAlign: 'center' },
  num: { fontSize: 18, fontWeight: '800', textAlign: 'center', fontVariant: ['tabular-nums'] },
  track: { width: 34, height: 5, borderRadius: 3, backgroundColor: '#E8E6E1', overflow: 'hidden', marginTop: 3, flexDirection: 'row-reverse' },
  fill: { height: '100%', borderRadius: 3 },
  tag: { position: 'absolute', top: -9, alignSelf: 'center', backgroundColor: GREEN, borderRadius: 7, paddingHorizontal: 6, paddingVertical: 1, zIndex: 2 },
  tagT: { color: '#fff', fontSize: 10, fontWeight: '800', textAlign: 'center' },
  lineRow: { minHeight: 32, justifyContent: 'center' },
  line: { fontSize: 13, textAlign: 'center', color: '#55525a' },
});
