import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ring } from '../components/Ring';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, weekOf } from '../store/dates';
import { habitWeek } from '../store/logic';
import { useStore } from '../store/store';
import type { Habit } from '../store/types';
import { colors, habitColor, shadow } from '../theme';

export function HabitsScreen() {
  const { state, today, dispatch } = useStore();
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState<Habit>();
  const [name, setName] = useState('');
  const [target, setTarget] = useState(1);
  const [unit, setUnit] = useState('');
  const [perWeek, setPerWeek] = useState<number | undefined>();
  const [remindAt, setRemindAt] = useState<number | undefined>();
  // 12 weeks, Sunday-first, for the year-style grid
  const start = addDays(weekOf(today)[0], -77);
  const grid = Array.from({ length: 84 }, (_, i) => addDays(start, i));

  const ok = (h: Habit, k: string) => (h.log[k] ?? 0) >= h.target || (h.freezes ?? []).includes(k);
  const streak = (h: Habit) => {
    if (h.perWeek) {
      // weeks in a row that met the weekly goal
      let n = 0;
      let wk = weekOf(today)[0];
      if (habitWeek(h, today) < h.perWeek) wk = addDays(wk, -7);
      while (habitWeek(h, wk) >= h.perWeek) { n++; wk = addDays(wk, -7); }
      return n;
    }
    let n = 0;
    let k = ok(h, today) ? today : addDays(today, -1);
    while (ok(h, k)) { n++; k = addDays(k, -1); }
    return n;
  };
  const freezesThisMonth = (h: Habit) => (h.freezes ?? []).filter((k) => k.slice(0, 7) === today.slice(0, 7)).length;

  const add = () => {
    if (!name.trim()) return;
    dispatch({ type: 'addHabit', name, target, unit: unit.trim() || undefined });
    // flexible frequency and reminder are set right after creation
    pending.current = { perWeek, remindAt };
    setName(''); setTarget(1); setUnit(''); setPerWeek(undefined); setRemindAt(undefined); setAdding(false);
  };
  const pending = React.useRef<{ perWeek?: number; remindAt?: number } | null>(null);
  React.useEffect(() => {
    if (!pending.current) return;
    const h = state.habits[state.habits.length - 1];
    if (h) dispatch({ type: 'patchHabit', id: h.id, patch: pending.current });
    pending.current = null;
  }, [state.habits.length]);

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page}>
        <T style={s.h1}>הרגלים</T>
        <T style={{ color: colors.muted, fontSize: 12 }}>לחיצה על הטבעת מוסיפה התקדמות. לחיצה ארוכה: הורדה, הקפאת רצף ומחיקה.</T>
        {state.habits.length === 0 && <T style={{ marginTop: 20 }}>עוד אין הרגלים. מתחילים באחד קטן.</T>}
        {state.habits.map((h) => (
          <View key={h.id} style={s.card}>
            <Row style={{ gap: 12 }}>
              <Ring value={h.log[today] ?? 0} target={h.target} color={habitColor} size={58}
                onPress={() => dispatch({ type: 'bumpHabit', id: h.id, day: today, delta: 1 })} onLongPress={() => setMenu(h)} />
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontSize: 16, fontWeight: '800' }}>{h.name}</T>
                <T style={{ fontSize: 12, color: colors.muted }}>
                  {h.perWeek ? `${habitWeek(h, today)}/${h.perWeek} השבוע · ` : ''}
                  {h.target > 1 ? `יעד ${h.target}${h.unit ? ` ${h.unit}` : ''} ביום · ` : ''}
                  {h.remindAt !== undefined ? `תזכורת ${String(h.remindAt).padStart(2, '0')}:00 · ` : ''}
                </T>
              </View>
              <View style={{ alignItems: 'center' }}>
                <T style={{ fontSize: 22, fontWeight: '800', color: streak(h) ? '#E8743B' : colors.muted }}>{streak(h)}</T>
                <T style={{ fontSize: 10, color: colors.muted }}>{h.perWeek ? 'שבועות' : 'ימים'} 🔥</T>
              </View>
            </Row>
            <View style={{ flexDirection: 'row-reverse', gap: 3, marginTop: 12 }} accessibilityLabel="12 שבועות אחרונים">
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
          </View>
        ))}
        <Btn label="+ הרגל חדש" onPress={() => setAdding(true)} style={{ marginTop: 8 }} />
        <View style={{ height: 40 }} />
      </ScrollView>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="הרגל חדש">
        <TextInput value={name} onChangeText={setName} placeholder="למשל: מים, קריאה, הליכה" placeholderTextColor={colors.muted} style={s.input} autoFocus />
        <T style={s.label}>כמה פעמים ביום</T>
        <Row style={{ flexWrap: 'wrap', gap: 6 }}>
          {[1, 2, 3, 5, 8, 10].map((n) => <Chip key={n} label={n === 1 ? 'פעם אחת' : String(n)} active={target === n} onPress={() => setTarget(n)} />)}
        </Row>
        {target > 1 && <TextInput value={unit} onChangeText={setUnit} placeholder="יחידה (כוסות, עמודים...)" placeholderTextColor={colors.muted} style={s.input} />}
        <T style={s.label}>כמה ימים בשבוע</T>
        <Row style={{ flexWrap: 'wrap', gap: 6 }}>
          <Chip label="כל יום" active={perWeek === undefined} onPress={() => setPerWeek(undefined)} />
          {[2, 3, 4, 5].map((n) => <Chip key={n} label={`${n} בשבוע`} active={perWeek === n} onPress={() => setPerWeek(n)} />)}
        </Row>
        <T style={s.label}>תזכורת</T>
        <Row style={{ flexWrap: 'wrap', gap: 6 }}>
          <Chip label="בלי" active={remindAt === undefined} onPress={() => setRemindAt(undefined)} />
          {[7, 9, 13, 18, 21].map((n) => <Chip key={n} label={`${String(n).padStart(2, '0')}:00`} active={remindAt === n} onPress={() => setRemindAt(n)} />)}
        </Row>
        <Btn label="צור הרגל" onPress={add} />
      </Sheet>

      <Sheet visible={!!menu} onClose={() => setMenu(undefined)} title={menu?.name}>
        {menu && <Btn dark={false} label="הורד 1 מהיום" onPress={() => { dispatch({ type: 'bumpHabit', id: menu.id, day: today, delta: -1 }); setMenu(undefined); }} />}
        {menu && !menu.perWeek && (freezesThisMonth(menu) < 2 ? (
          <Btn dark={false} label={`❄️ הקפא רצף להיום (נשארו ${2 - freezesThisMonth(menu)} החודש)`} onPress={() => { dispatch({ type: 'patchHabit', id: menu.id, patch: { freezes: [...(menu.freezes ?? []), today] } }); setMenu(undefined); }} />
        ) : <T style={{ color: colors.muted, fontSize: 12 }}>ניצלת את 2 ההקפאות של החודש.</T>)}
        {menu && <Btn dark={false} label="מחק הרגל" onPress={() => { dispatch({ type: 'deleteHabit', id: menu.id }); setMenu(undefined); }} />}
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, ...shadow },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a' },
});
