import React, { useState } from 'react';
import { useQuick } from '../components/quick';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ring } from '../components/Ring';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, formatDM, fromKey, weekOf } from '../store/dates';
import { packLine, packs, type PackHabit } from '../habits/packs';
import { daysLabel, habitDue, habitOk, habitScheduled, habitWeek } from '../store/logic';
import { FreqCard, NameWithMic } from '../habits/HabitBits';
import { parseHabit } from '../habits/parseHabit';
import { useStore } from '../store/store';
import type { Habit, HabitPart } from '../store/types';
import { habitPaused, seasonOn, SEASONS } from '../season/season';
import { colors, habitColor, shadow } from '../theme';

const GREEN = '#1E8A4C';
const GREEN_SOFT = '#D7EEDF';
const FLAME = '#C4561F';
const MUTED = '#5F5C66';

const parts: { key: HabitPart; label: string }[] = [
  { key: 'morning', label: 'בוקר' },
  { key: 'noon', label: 'צהריים' },
  { key: 'evening', label: 'ערב' },
  { key: 'any', label: 'במהלך היום' },
];

/** Where a habit sits in the day: its own choice, else its reminder hour. */
export function partOf(h: Habit): HabitPart {
  if (h.part) return h.part;
  if (h.remindAt === undefined) return 'any';
  if (h.remindAt < 12) return 'morning';
  if (h.remindAt < 17) return 'noon';
  return 'evening';
}

const weekday = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

function Flame({ color = FLAME, size = 14 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M12 22c4 0 7-2.7 7-6.6 0-3.6-2.6-5.7-4-8.4-.6 2-1.6 3-3 3.6C12 7 11 4.5 8.5 2 8.6 6 5 8.6 5 13.4 5 18.8 8 22 12 22z" />
    </Svg>
  );
}

function Packs({ onAdd, have = [] }: { onAdd: (h: PackHabit[]) => void; have?: string[] }) {
  // names switched off per pack, so a pack can be trimmed before it's added
  const [off, setOff] = useState<Record<string, string[]>>({});
  return (
    <View style={{ gap: 10 }}>
      <T style={{ fontSize: 13, color: MUTED }}>בוחרים חבילה, ומורידים ממנה מה שלא מתאים.</T>
      {packs.map((p) => ({ ...p, habits: p.habits.filter((h) => !have.includes(h.name)) })).filter((p) => p.habits.length).map((p) => {
        const skip = off[p.key] ?? [];
        const chosen = p.habits.filter((h) => !skip.includes(h.name));
        return (
          <View key={p.key} style={s.card}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 17, fontWeight: '800' }}>{p.title}</T>
                <T style={{ fontSize: 12, color: MUTED }}>{p.sub}</T>
              </View>
              <Pressable disabled={!chosen.length} onPress={() => onAdd(chosen)} accessibilityRole="button"
                style={{ height: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center', backgroundColor: chosen.length ? colors.ink : colors.line }}>
                <T style={{ color: '#fff', fontSize: 13, fontWeight: '700' }}>{chosen.length < p.habits.length ? `להוסיף ${chosen.length}` : 'להוסיף'}</T>
              </Pressable>
            </Row>
            <View style={{ marginTop: 8 }}>
              {p.habits.map((h) => {
                const on = !skip.includes(h.name);
                return (
                  <Pressable key={h.name} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                    onPress={() => setOff({ ...off, [p.key]: on ? [...skip, h.name] : skip.filter((n) => n !== h.name) })}
                    style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10, minHeight: 44 }}>
                    <View style={{ width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? p.color : '#fff', borderWidth: on ? 0 : 2, borderColor: colors.line }}>
                      {on ? <T style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>✓</T> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <T style={[{ fontSize: 14, fontWeight: '600' }, !on && { color: MUTED, textDecorationLine: 'line-through' }]}>{h.name}</T>
                      {packLine(h) ? <T style={{ fontSize: 11, color: MUTED }}>{packLine(h)}</T> : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function HabitsScreen() {
  const { state, today, dispatch } = useStore();
  const [adding, setAdding] = useState(false);
  useQuick('habits:add', () => setAdding(true));
  const [menu, setMenu] = useState<Habit>();
  const [open, setOpen] = useState<string>();
  const [showPacks, setShowPacks] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState(1);
  const [unit, setUnit] = useState('');
  const [perWeek, setPerWeek] = useState<number | undefined>();
  const [remindAt, setRemindAt] = useState<number | undefined>();
  const [part, setPart] = useState<HabitPart | undefined>();
  const [anchor, setAnchor] = useState('');
  const [days, setDays] = useState<number[] | undefined>();
  // fields that were filled from speech, shown in green until changed
  const [filled, setFilled] = useState<string[]>([]);
  const unfill = (k: string) => setFilled((f) => f.filter((x) => x !== k));
  // 12 weeks, Sunday-first, for the history grid
  const start = addDays(weekOf(today)[0], -77);
  const grid = Array.from({ length: 84 }, (_, i) => addDays(start, i));

  const ok = (h: Habit, k: string) => habitOk(h, k) || habitPaused(h, state.settings, k);
  const streak = (h: Habit) => {
    if (h.perWeek) {
      // weeks in a row that met the weekly goal
      let n = 0;
      let wk = weekOf(today)[0];
      if (habitWeek(h, today) < h.perWeek) wk = addDays(wk, -7);
      while (habitWeek(h, wk) >= h.perWeek) { n++; wk = addDays(wk, -7); }
      return n;
    }
    if (h.days?.length) {
      // scheduled days in a row that were done; other days don't break it
      let n = 0;
      for (let i = 0, k = today; i < 400; i++, k = addDays(k, -1)) {
        if (ok(h, k)) { n++; continue; }
        if (k === today) continue; // today is still open
        if (!habitScheduled(h, k)) continue;
        // a scheduled day that was missed ends the streak (or the habit didn't exist yet)
        break;
      }
      return n;
    }
    let n = 0;
    let k = ok(h, today) ? today : addDays(today, -1);
    while (ok(h, k)) { n++; k = addDays(k, -1); }
    return n;
  };
  const freezesThisMonth = (h: Habit) => (h.freezes ?? []).filter((k) => k.slice(0, 7) === today.slice(0, 7)).length;

  const dueOn = (k: string) => state.habits.filter((h) => habitDue(h, k, today) && !habitPaused(h, state.settings, k));
  const dayStats = (k: string) => {
    const due = dueOn(k);
    return { due: due.length, done: due.filter((h) => ok(h, k)).length };
  };
  const todayStats = dayStats(today);
  const left = todayStats.due - todayStats.done;
  const yest = dayStats(addDays(today, -1));
  const week = weekOf(today);
  const sofar = week.filter((k) => k <= today).map(dayStats);
  const weekDue = sofar.reduce((a, d) => a + d.due, 0);
  const weekPct = weekDue ? Math.round((sofar.reduce((a, d) => a + d.done, 0) / weekDue) * 100) : 0;
  const yestLine = yest.due === 0 ? '' : yest.done >= yest.due ? 'אתמול סגרת הכול.' : `אתמול ${yest.done} מתוך ${yest.due}.`;

  const add = () => {
    if (!name.trim()) return;
    dispatch({ type: 'addHabits', habits: [{ name, target, unit: target > 1 ? unit.trim() || undefined : undefined, perWeek, days, remindAt, part, anchor: anchor.trim() || undefined }] });
    setName(''); setTarget(1); setUnit(''); setPerWeek(undefined); setDays(undefined); setRemindAt(undefined); setPart(undefined); setAnchor(''); setFilled([]); setAdding(false);
  };
  const heard = (text: string) => {
    const p = parseHabit(text);
    const f: string[] = [];
    if (p.name) { setName(p.name); f.push('name'); }
    if (p.days) { setDays(p.days); setPerWeek(undefined); f.push('freq'); }
    else if (p.perWeek) { setPerWeek(p.perWeek); setDays(undefined); f.push('freq'); }
    else if (p.everyDay) { setPerWeek(undefined); setDays(undefined); f.push('freq'); }
    if (p.target) { setTarget(p.target); setUnit(p.unit ?? ''); f.push('target'); }
    const pt = p.part ?? (p.remindAt !== undefined ? (p.remindAt < 12 ? 'morning' : p.remindAt < 17 ? 'noon' : 'evening') : undefined);
    if (pt) { setPart(pt); f.push('part'); }
    if (p.anchor) { setAnchor(p.anchor); f.push('anchor'); }
    if (p.remindAt !== undefined) { setRemindAt(p.remindAt); f.push('remind'); }
    setFilled(f);
  };
  const hh = (n: number) => `${String(n).padStart(2, '0')}:00`;
  const lbl = (k: string, text: string) => <T style={[s.label, filled.includes(k) && { color: '#16794A' }]}>{text}</T>;
  const patch = (p: Partial<Habit>) => {
    if (!menu) return;
    dispatch({ type: 'patchHabit', id: menu.id, patch: p });
    setMenu({ ...menu, ...p });
  };

  const meta = (h: Habit) => [
    h.anchor ?? '',
    h.days?.length ? daysLabel(h.days) : h.perWeek === 1 ? (habitWeek(h, today) >= 1 ? 'פעם בשבוע · נעשה השבוע' : 'פעם בשבוע') : h.perWeek ? `${habitWeek(h, today)}/${h.perWeek} השבוע` : '',
    h.target > 1 ? `${h.log[today] ?? 0} מתוך ${h.target}${h.unit ? ` ${h.unit}` : ''}` : '',
    h.remindAt !== undefined && !h.anchor ? `תזכורת ${String(h.remindAt).padStart(2, '0')}:00` : '',
  ].filter(Boolean).join(' · ');

  const groups = parts
    .map((p) => ({ ...p, habits: state.habits.filter((h) => partOf(h) === p.key && !habitPaused(h, state.settings, today)) }))
    .filter((g) => g.habits.length);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page}>
        <View>
          <T style={{ color: MUTED, fontSize: 13, fontWeight: '500' }}>{weekday[fromKey(today).getDay()]}, {formatDM(today)}</T>
          <T style={s.h1}>הרגלים</T>
        </View>

        {state.habits.length === 0 ? (
          <Packs onAdd={(habits) => dispatch({ type: 'addHabits', habits })} />
        ) : (
          <View style={[s.card, s.top]}>
            <Ring value={todayStats.done} target={Math.max(1, todayStats.due)} color={GREEN} size={96} text={`${todayStats.done}/${todayStats.due}`} />
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ fontSize: 18, fontWeight: '800' }}>{todayStats.due === 0 ? 'אין הרגלים להיום' : left > 0 ? `עוד ${left} להיום` : 'סגרת הכול להיום'}</T>
              <T style={{ fontSize: 13, color: MUTED }}>{[yestLine, `השבוע \u200E${weekPct}%\u200E.`].filter(Boolean).join(' ')}</T>
              <View style={{ flexDirection: 'row-reverse', gap: 4, marginTop: 10 }} accessibilityLabel="ימי השבוע">
                {week.map((k) => {
                  const d = k <= today ? dayStats(k) : undefined;
                  const bg = !d || d.due === 0 ? colors.line : d.done >= d.due ? GREEN : d.done > 0 ? GREEN_SOFT : '#F3DCD3';
                  return <View key={k} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: k === today && d && d.done < d.due ? GREEN_SOFT : bg, borderWidth: k === today ? 1 : 0, borderColor: colors.ink }} />;
                })}
              </View>
            </View>
          </View>
        )}

        {groups.map((g) => {
          const due = g.habits.filter((h) => dueOn(today).includes(h));
          const done = due.filter((h) => ok(h, today)).length;
          return (
            <View key={g.key} style={s.card}>
              <Row style={{ justifyContent: 'space-between', marginBottom: 2 }}>
                <T style={{ fontSize: 13, fontWeight: '800' }}>{g.label}</T>
                <T style={{ fontSize: 12, color: MUTED }}>{due.length ? `${done}/${due.length}${done >= due.length ? ' · סגור' : ''}` : ''}</T>
              </Row>
              {g.habits.map((h) => {
                const isDone = ok(h, today);
                const st = streak(h);
                // a fixed-days habit on one of its off days: still there, but quiet
                const off = !!h.days?.length && !habitScheduled(h, today) && !isDone;
                return (
                  <View key={h.id}>
                    <Row style={{ gap: 12, paddingVertical: 7, opacity: off ? 0.5 : 1 }}>
                      <Ring value={h.log[today] ?? 0} target={h.target} color={GREEN} size={44}
                        text={isDone ? '✓' : h.target > 1 && (h.log[today] ?? 0) > 0 ? `${Math.round(((h.log[today] ?? 0) / h.target) * 100)}%` : ''}
                        onPress={() => dispatch({ type: 'bumpHabit', id: h.id, day: today, delta: 1 })} onLongPress={() => setMenu(h)} />
                      <Pressable style={{ flex: 1, gap: 1 }} onPress={() => setOpen(open === h.id ? undefined : h.id)} onLongPress={() => setMenu(h)}>
                        <T style={[{ fontSize: 15, fontWeight: '700' }, isDone && { color: MUTED, textDecorationLine: 'line-through' }]}>{h.name}</T>
                        {meta(h) ? <T style={{ fontSize: 12, color: MUTED }}>{off ? `לא היום · ${meta(h)}` : meta(h)}</T> : null}
                      </Pressable>
                      <Row style={{ gap: 3 }}>
                        <Flame color={st ? FLAME : colors.muted} />
                        <T style={{ fontSize: 13, fontWeight: '800', color: st ? FLAME : MUTED }}>{st}</T>
                        <T style={{ fontSize: 11, color: MUTED }}>{h.perWeek ? (st === 1 ? 'שבוע' : 'שבועות') : h.days?.length ? (st === 1 ? 'פעם' : 'פעמים') : st === 1 ? 'יום' : 'ימים'}</T>
                      </Row>
                    </Row>
                    {open === h.id && (
                      <View style={{ flexDirection: 'row-reverse', gap: 3, marginBottom: 8 }} accessibilityLabel="12 שבועות אחרונים">
                        {Array.from({ length: 12 }, (_, w) => (
                          <View key={w} style={{ flex: 1, gap: 3 }}>
                            {grid.slice(w * 7, w * 7 + 7).map((k) => {
                              const v = h.log[k] ?? 0;
                              const frozen = (h.freezes ?? []).includes(k);
                              return <View key={k} style={{ aspectRatio: 1, borderRadius: 3, backgroundColor: frozen ? '#8EC5FC' : k > today ? 'transparent' : habitColor, opacity: frozen ? 1 : k > today ? 1 : 0.1 + 0.9 * Math.min(1, v / h.target), borderWidth: k === today ? 1.5 : 0, borderColor: colors.ink }} />;
                            })}
                          </View>
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          );
        })}
        {(() => {
          const sn = seasonOn(state.settings, today);
          const paused = state.habits.filter((h) => habitPaused(h, state.settings, today));
          return sn && paused.length ? <T style={{ color: SEASONS[sn.kind].color, fontSize: 12, fontWeight: '700' }}>מוקפאים במצב {SEASONS[sn.kind].name}: {paused.map((h) => h.name).join(', ')}. הרצף שלהם נשמר.</T> : null;
        })()}
        {state.habits.length > 0 && <T style={{ color: MUTED, fontSize: 12 }}>נוגעים בטבעת כשעשית. נגיעה בשם פותחת 12 שבועות אחורה, לחיצה ארוכה לשאר האפשרויות.</T>}
        <Btn dark={state.habits.length > 0} label={state.habits.length ? '+ הרגל חדש' : '+ משהו אחר'} onPress={() => setAdding(true)} style={{ marginTop: 8 }} />
        {state.habits.length > 0 && <Btn dark={false} label={showPacks ? 'לסגור את החבילות' : '+ מחבילה מוכנה'} onPress={() => setShowPacks(!showPacks)} />}
        {state.habits.length > 0 && showPacks && <Packs have={state.habits.map((h) => h.name)} onAdd={(habits) => { dispatch({ type: 'addHabits', habits }); setShowPacks(false); }} />}
        <View style={{ height: 40 }} />
      </ScrollView>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="הרגל חדש" mark>
        <NameWithMic value={name} onChangeText={(t) => { setName(t); unfill('name'); }} onHeard={heard} filled={filled.includes('name')} />
        <FreqCard perWeek={perWeek} days={days} filled={filled.includes('freq')} onChange={(v) => { setPerWeek(v.perWeek); setDays(v.days); unfill('freq'); }} />
        {lbl('part', 'מתי ביום')}
        <Row style={{ flexWrap: 'wrap', gap: 6 }}>
          {parts.map((p) => <Chip key={p.key} label={p.label} active={(part ?? 'any') === p.key} onPress={() => { setPart(p.key); unfill('part'); }} />)}
        </Row>
        <TextInput value={anchor} onChangeText={(t) => { setAnchor(t); unfill('anchor'); }} placeholder="אחרי מה? (אחרי הקפה, לפני השינה)" placeholderTextColor={colors.muted} style={[s.input, filled.includes('anchor') && s.filledInput]} />
        {lbl('target', 'כמה פעמים ביום')}
        <Row style={{ flexWrap: 'wrap', gap: 6 }}>
          {[1, 2, 3, 5, 8, 10].map((n) => <Chip key={n} label={n === 1 ? 'פעם אחת' : String(n)} active={target === n} onPress={() => { setTarget(n); unfill('target'); }} />)}
          {![1, 2, 3, 5, 8, 10].includes(target) && <Chip label={String(target)} active />}
        </Row>
        {target > 1 && <TextInput value={unit} onChangeText={setUnit} placeholder="יחידה (כוסות, עמודים...)" placeholderTextColor={colors.muted} style={s.input} />}
        {lbl('remind', 'תזכורת')}
        <Row style={{ flexWrap: 'wrap', gap: 6 }}>
          <Chip label="בלי" active={remindAt === undefined} onPress={() => { setRemindAt(undefined); unfill('remind'); }} />
          {[7, 9, 13, 18, 21].map((n) => <Chip key={n} label={hh(n)} active={remindAt === n} onPress={() => { setRemindAt(n); unfill('remind'); if (!part) setPart(n < 12 ? 'morning' : n < 17 ? 'noon' : 'evening'); }} />)}
          {remindAt !== undefined && ![7, 9, 13, 18, 21].includes(remindAt) && <Chip label={hh(remindAt)} active />}
        </Row>
        {filled.length > 0 && <T style={{ fontSize: 12, color: MUTED }}>מה שירוק מילאתי לפי מה שאמרת. נגיעה משנה.</T>}
        <Btn label="הוספה" onPress={add} />
      </Sheet>

      <Sheet visible={!!menu} onClose={() => setMenu(undefined)} title={menu?.name}>
        {menu && (
          <>
            <TextInput key={menu.id} defaultValue={menu.name} onEndEditing={(e) => { const v = e.nativeEvent.text.trim(); if (v && v !== menu.name) patch({ name: v }); }}
              onBlur={(e: any) => { const v = (e?.nativeEvent?.text ?? e?.target?.value ?? '').trim(); if (v && v !== menu.name) patch({ name: v }); }}
              placeholder="שם" placeholderTextColor={colors.muted} style={s.input} accessibilityLabel="שם ההרגל" />
            <FreqCard perWeek={menu.perWeek} days={menu.days} onChange={(v) => patch({ perWeek: v.perWeek, days: v.days })} />
            <T style={s.label}>כמה פעמים ביום</T>
            <Row style={{ flexWrap: 'wrap', gap: 6 }}>
              {[1, 2, 3, 5, 8, 10].map((n) => <Chip key={n} label={n === 1 ? 'פעם אחת' : String(n)} active={menu.target === n} onPress={() => patch({ target: n })} />)}
            </Row>
            <T style={s.label}>מתי ביום</T>
            <Row style={{ flexWrap: 'wrap', gap: 6 }}>
              {parts.map((p) => <Chip key={p.key} label={p.label} active={partOf(menu) === p.key} onPress={() => patch({ part: p.key })} />)}
            </Row>
            <T style={s.label}>תזכורת</T>
            <Row style={{ flexWrap: 'wrap', gap: 6 }}>
              <Chip label="בלי" active={menu.remindAt === undefined} onPress={() => patch({ remindAt: undefined })} />
              {[7, 9, 13, 18, 21].map((n) => <Chip key={n} label={`${String(n).padStart(2, '0')}:00`} active={menu.remindAt === n} onPress={() => patch({ remindAt: n })} />)}
            </Row>
          </>
        )}
        {menu && <Btn dark={false} label="להוריד אחד" onPress={() => { dispatch({ type: 'bumpHabit', id: menu.id, day: today, delta: -1 }); setMenu(undefined); }} />}
        {menu && !menu.perWeek && (freezesThisMonth(menu) < 2 ? (
          <Btn dark={false} label={`להקפיא את הרצף היום (נשארו ${2 - freezesThisMonth(menu)} החודש)`} onPress={() => { dispatch({ type: 'patchHabit', id: menu.id, patch: { freezes: [...(menu.freezes ?? []), today] } }); setMenu(undefined); }} />
        ) : <T style={{ color: colors.muted, fontSize: 12 }}>ניצלת את 2 ההקפאות של החודש.</T>)}
        {menu && <Btn dark={false} label="מחק הרגל" onPress={() => { dispatch({ type: 'deleteHabit', id: menu.id }); setMenu(undefined); }} />}
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 28, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, ...shadow },
  top: { flexDirection: 'row-reverse', alignItems: 'center', gap: 18, padding: 18, borderRadius: 22 },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a' },
  filledInput: { borderColor: GREEN, backgroundColor: '#F2FAF5' },
});
