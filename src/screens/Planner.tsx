import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { toTask } from '../components/QuickAdd';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, formatDM, fromKey, hebrewDayLetters, weekOf } from '../store/dates';
import { loadByDay } from '../store/logic';
import { useStore } from '../store/store';
import type { Task } from '../store/types';
import { colors, shadow, World, worlds } from '../theme';

const ORDER: World[] = ['work', 'personal', 'study', 'dev'];
const dayChip = (k: string, today: string) => (k === today ? 'היום' : k === addDays(today, 1) ? 'מחר' : `${hebrewDayLetters[fromKey(k).getDay()]}׳ ${formatDM(k)}`);

/** One inbox row: pick a section and a day, or let it go. */
function InboxRow({ t, days }: { t: Task; days: string[] }) {
  const { today, dispatch } = useStore();
  const [more, setMore] = useState(false);
  const place = (date: string) => dispatch({ type: 'updateTask', id: t.id, patch: { date, inbox: undefined } });
  return (
    <View style={s.card}>
      <T style={{ fontWeight: '700' }}>{t.title}</T>
      <Row style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        <Pressable onPress={() => dispatch({ type: 'updateTask', id: t.id, patch: { world: ORDER[(ORDER.indexOf(t.world) + 1) % 4] } })} style={[s.chip, { backgroundColor: worlds[t.world].color }]} accessibilityRole="button">
          <T style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>{worlds[t.world].label} ⇄</T>
        </Pressable>
        <Chip label="היום" onPress={() => place(today)} />
        <Chip label="מחר" onPress={() => place(addDays(today, 1))} />
        <Chip label={more ? 'פחות' : 'יום אחר'} onPress={() => setMore(!more)} />
        <Chip label="🗑" onPress={() => dispatch({ type: 'deleteTask', id: t.id })} />
      </Row>
      {more && <Row style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>{days.slice(2).map((k) => <Chip key={k} label={dayChip(k, today)} onPress={() => place(k)} />)}</Row>}
    </View>
  );
}

export function InboxScreen() {
  const { state, today, dispatch } = useStore();
  const [text, setText] = useState('');
  const inbox = state.tasks.filter((t) => t.inbox && !t.done).sort((a, b) => b.createdAt - a.createdAt);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const add = () => {
    if (!text.trim()) return;
    const { why, ...task } = toTask(text, today, state, { inbox: true });
    dispatch({ type: 'addTask', task });
    setText('');
  };
  return (
    <ScrollView contentContainerStyle={s.page}>
      <T style={s.h1}>📥 תיבת איסוף</T>
      <T style={{ color: colors.muted, fontSize: 13 }}>זורקים לכאן הכול בלי לחשוב על תאריך, ומסדרים פעם ביום. לסדר זה לבחור יום, להעביר לסקשן אחר או למחוק.</T>
      <Row style={{ gap: 8 }}>
        <TextInput value={text} onChangeText={setText} onSubmitEditing={add} placeholder="מה עלה לך לראש?" placeholderTextColor={colors.muted} style={[s.input, { flex: 1 }]} accessibilityLabel="הוסף לאיסוף" />
        <Btn label="+" onPress={add} style={{ paddingHorizontal: 18 }} />
      </Row>
      {inbox.length === 0 && <View style={[s.card, { alignItems: 'center' }]}><T style={{ fontSize: 28 }}>✨</T><T style={{ fontWeight: '700' }}>האיסוף ריק. הראש נקי.</T></View>}
      {inbox.map((t) => <InboxRow key={t.id} t={t} days={days} />)}
    </ScrollView>
  );
}

/** Sunday planning: look back, sort the inbox, pick 3 goals, spread the week. */
export function WeeklyPlan({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, today, dispatch } = useStore();
  const [step, setStep] = useState(0);
  const week = weekOf(today);
  const sunday = week[0];
  const lastWeek = weekOf(addDays(sunday, -1));
  const plan = (state.weekPlans ?? []).find((w) => w.week === sunday);
  const [goals, setGoals] = useState<string[]>(plan?.goals.map((g) => g.t) ?? ['', '', '']);
  const [pick, setPick] = useState<Task>();
  React.useEffect(() => { if (visible) { setStep(0); setGoals(plan?.goals.map((g) => g.t).concat(['', '', '']).slice(0, 3) ?? ['', '', '']); } }, [visible]);

  const lw = state.tasks.filter((t) => lastWeek.includes(t.date));
  const doneLw = lw.filter((t) => t.done).length;
  const moved = state.tasks.filter((t) => !t.done && t.postponed >= 2);
  const lastPlan = (state.weekPlans ?? []).find((w) => w.week === lastWeek[0]);
  const inbox = state.tasks.filter((t) => t.inbox && !t.done);
  const days = week.filter((k) => k >= today);
  const loads = loadByDay(state, days);
  const unplaced = state.tasks.filter((t) => !t.done && (t.inbox || (t.date === today && t.postponed > 0)));
  const save = () => {
    const prev = new Map(plan?.goals.map((g) => [g.t, g.done]));
    dispatch({ type: 'saveWeekPlan', week: sunday, goals: goals.map((g) => g.trim()).filter(Boolean).map((t) => ({ t, done: prev.get(t) ?? false })) });
    onClose();
  };
  const steps = ['מבט אחורה', 'יעדים', 'פיזור'];
  return (
    <Sheet visible={visible} onClose={onClose} title={`תכנון שבועי · \u2066${formatDM(week[0])}–${formatDM(week[6])}\u2069`}>
      <Row style={{ gap: 6 }}>{steps.map((x, i) => <View key={x} style={[s.step, i === step && { backgroundColor: colors.ink }]}><T style={{ fontSize: 12, fontWeight: '700', color: i === step ? '#fff' : colors.muted }}>{i + 1}. {x}</T></View>)}</Row>
      {step === 0 && (
        <View style={{ gap: 8 }}>
          <View style={s.card}>
            <T style={{ fontSize: 28, fontWeight: '800' }}>{doneLw}/{lw.length}</T>
            <T style={{ color: colors.muted }}>משימות שבוצעו בשבוע שעבר</T>
          </View>
          {lastPlan && lastPlan.goals.length > 0 && (
            <View style={s.card}>
              <T style={{ fontWeight: '800', marginBottom: 4 }}>היעדים של שבוע שעבר</T>
              {lastPlan.goals.map((g) => <T key={g.t}>{g.done ? '✅' : '⬜'} {g.t}</T>)}
            </View>
          )}
          {moved.length > 0 && <View style={[s.card, { backgroundColor: '#FFF1E6' }]}><T style={{ fontWeight: '700', color: '#C2410C' }}>{moved.length} משימות נדחו פעמיים או יותר. שווה להחליט: לעשות, לפרק או לוותר.</T></View>}
          {inbox.length > 0 && <T style={{ fontSize: 13 }}>📥 יש {inbox.length} פריטים באיסוף. נפזר אותם בשלב 3.</T>}
          <Btn label="הבא" onPress={() => setStep(1)} />
        </View>
      )}
      {step === 1 && (
        <View style={{ gap: 8 }}>
          <T style={{ fontWeight: '700' }}>3 דברים שאם יקרו השבוע, הוא היה שבוע טוב:</T>
          {goals.map((g, i) => (
            <TextInput key={i} value={g} onChangeText={(v) => setGoals(goals.map((x, j) => (j === i ? v : x)))} placeholder={['למשל: לסגור ספק חדש ל-Juice Lab', 'למשל: להגיש את המטלה בסטטיסטיקה', 'למשל: 3 אימונים'][i]} placeholderTextColor={colors.muted} style={s.input} />
          ))}
          <Row style={{ gap: 8 }}><Btn dark={false} label="חזרה" onPress={() => setStep(0)} style={{ flex: 1 }} /><Btn label="הבא" onPress={() => setStep(2)} style={{ flex: 1 }} /></Row>
        </View>
      )}
      {step === 2 && (
        <View style={{ gap: 8 }}>
          <T style={{ fontWeight: '700' }}>העומס בשבוע</T>
          <Row style={{ gap: 4 }}>
            {loads.map((l) => (
              <View key={l.key} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
                <View style={{ height: 50, width: 18, borderRadius: 6, backgroundColor: colors.soft, justifyContent: 'flex-end', overflow: 'hidden' }}>
                  <View style={{ height: `${Math.max(4, l.pct)}%`, backgroundColor: l.pct > 70 ? '#E5484D' : l.pct > 40 ? '#E8743B' : '#34C77B' }} />
                </View>
                <T style={{ fontSize: 11 }}>{hebrewDayLetters[fromKey(l.key).getDay()]}</T>
                <T style={{ fontSize: 10, color: colors.muted }}>{l.count}</T>
              </View>
            ))}
          </Row>
          {unplaced.length > 0 ? (
            <>
              <T style={{ fontSize: 13, color: colors.muted }}>לחץ על משימה ובחר לה יום. עדיף ימים ירוקים.</T>
              {unplaced.slice(0, 12).map((t) => (
                <View key={t.id}>
                  <Pressable onPress={() => setPick(pick?.id === t.id ? undefined : t)} style={[s.card, { padding: 10 }, pick?.id === t.id && { borderWidth: 2, borderColor: colors.ink }]}>
                    <T>{t.inbox ? '📥 ' : '↻ '}{t.title}</T>
                  </Pressable>
                  {pick?.id === t.id && (
                    <Row style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                      {loads.map((l) => <Chip key={l.key} label={`${dayChip(l.key, today)} · ${l.count}`} onPress={() => { dispatch({ type: 'updateTask', id: t.id, patch: { date: l.key, inbox: undefined } }); setPick(undefined); }} />)}
                    </Row>
                  )}
                </View>
              ))}
            </>
          ) : <T style={{ fontSize: 13, color: colors.muted }}>אין מה לפזר. הכול כבר משובץ ✓</T>}
          <Row style={{ gap: 8 }}><Btn dark={false} label="חזרה" onPress={() => setStep(1)} style={{ flex: 1 }} /><Btn label="סיימתי, יאללה שבוע" onPress={save} style={{ flex: 1 }} /></Row>
        </View>
      )}
    </Sheet>
  );
}

/** This week's goals on the Today screen: tap to tick. */
export function WeekGoals({ onPlan }: { onPlan: () => void }) {
  const { state, today, dispatch } = useStore();
  const sunday = weekOf(today)[0];
  const plan = (state.weekPlans ?? []).find((w) => w.week === sunday);
  const dow = fromKey(today).getDay();
  const prompt = !plan && (dow === 0 || dow === 6 || dow === 1);
  if (!plan?.goals.length && !prompt) return null;
  if (!plan?.goals.length)
    return (
      <Pressable onPress={onPlan} style={[s.card, { backgroundColor: colors.ink }]} accessibilityRole="button">
        <T style={{ color: '#fff', fontWeight: '800' }}>🗓️ 5 דקות לתכנון השבוע</T>
        <T style={{ color: '#d9d5e0', fontSize: 12 }}>מבט אחורה, 3 יעדים ופיזור על הימים</T>
      </Pressable>
    );
  const toggle = (i: number) => dispatch({ type: 'saveWeekPlan', week: sunday, goals: plan.goals.map((g, j) => (j === i ? { ...g, done: !g.done } : g)) });
  return (
    <View style={s.card}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <T style={{ fontWeight: '800', fontSize: 13 }}>🎯 היעדים של השבוע</T>
        <Pressable onPress={onPlan}><T style={{ fontSize: 12, color: colors.muted }}>עריכה</T></Pressable>
      </Row>
      {plan.goals.map((g, i) => (
        <Pressable key={g.t} onPress={() => toggle(i)} accessibilityRole="checkbox" accessibilityState={{ checked: g.done }} style={{ paddingVertical: 4 }}>
          <T style={[{ fontSize: 14 }, g.done && { textDecorationLine: 'line-through', color: colors.muted }]}>{g.done ? '✅' : '⬜'} {g.t}</T>
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 12, ...shadow },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  step: { flex: 1, borderRadius: 999, paddingVertical: 6, alignItems: 'center', backgroundColor: colors.soft },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 15, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
});
