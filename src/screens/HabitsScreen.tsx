import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ring } from '../components/Ring';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, fromKey, hebrewDayLetters } from '../store/dates';
import { useStore } from '../store/store';
import type { Habit } from '../store/types';
import { colors, habitColor } from '../theme';

export function HabitsScreen() {
  const { state, today, dispatch } = useStore();
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState<Habit>();
  const [name, setName] = useState('');
  const [target, setTarget] = useState(1);
  const [unit, setUnit] = useState('');
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));

  const streak = (h: Habit) => {
    let n = 0;
    let k = (h.log[today] ?? 0) >= h.target ? today : addDays(today, -1);
    while ((h.log[k] ?? 0) >= h.target) { n++; k = addDays(k, -1); }
    return n;
  };

  const add = () => {
    if (!name.trim()) return;
    dispatch({ type: 'addHabit', name, target, unit: unit.trim() || undefined });
    setName(''); setTarget(1); setUnit(''); setAdding(false);
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page}>
        <T style={s.h1}>הרגלים</T>
        <T style={{ color: colors.muted, fontSize: 12 }}>לחיצה על הטבעת מוסיפה התקדמות. לחיצה ארוכה לאפשרויות.</T>
        {state.habits.length === 0 && <T style={{ marginTop: 20 }}>עוד אין הרגלים. מתחילים באחד קטן.</T>}
        {state.habits.map((h) => (
          <View key={h.id} style={s.card}>
            <Row style={{ gap: 12 }}>
              <Ring value={h.log[today] ?? 0} target={h.target} color={habitColor} size={56}
                onPress={() => dispatch({ type: 'bumpHabit', id: h.id, day: today, delta: 1 })} onLongPress={() => setMenu(h)} />
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontSize: 16, fontWeight: '700' }}>{h.name}</T>
                <T style={{ fontSize: 12, color: colors.muted }}>
                  {h.target > 1 ? `יעד ${h.target}${h.unit ? ` ${h.unit}` : ''} ביום · ` : ''}רצף {streak(h)} ימים
                </T>
              </View>
            </Row>
            <Row style={{ gap: 4, marginTop: 10 }}>
              {last7.map((k) => {
                const v = h.log[k] ?? 0;
                return (
                  <View key={k} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                    <View style={{ width: '100%', height: 10, borderRadius: 3, backgroundColor: habitColor, opacity: 0.12 + 0.88 * Math.min(1, v / h.target) }} />
                    <T style={{ fontSize: 9, color: colors.muted, textAlign: 'center' }}>{hebrewDayLetters[fromKey(k).getDay()]}</T>
                  </View>
                );
              })}
            </Row>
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
        <Btn label="צור הרגל" onPress={add} />
      </Sheet>

      <Sheet visible={!!menu} onClose={() => setMenu(undefined)} title={menu?.name}>
        {menu && <Btn dark={false} label="הורד 1 מהיום" onPress={() => { dispatch({ type: 'bumpHabit', id: menu.id, day: today, delta: -1 }); setMenu(undefined); }} />}
        {menu && <Btn dark={false} label="מחק הרגל" onPress={() => { dispatch({ type: 'deleteHabit', id: menu.id }); setMenu(undefined); }} />}
      </Sheet>
    </View>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 12 },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a' },
});
