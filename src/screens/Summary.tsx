import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { useMoney } from '../money/store';
import { ils } from '../money/logic';
import { habitDue, habitOk, sortTasks } from '../store/logic';
import { useStore } from '../store/store';
import { colors, World, worlds } from '../theme';

/** Evening summary (sketch 2). Voice comes with the AI stage; for now it is tap-and-type. */
export function EveningSummary({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, today, tomorrow, dispatch } = useStore();
  const { m } = useMoney();
  const doneToday = state.tasks.filter((t) => t.done && t.doneAt && new Date(t.doneAt).toDateString() === new Date().toDateString());
  const openToday = state.tasks.filter((t) => t.date === today && !t.done);
  const habitsDue = state.habits.filter((h) => habitDue(h, today, today));
  const habitsDone = habitsDue.filter((h) => habitOk(h, today)).length;
  const spent = m.txs.filter((t) => t.date === today && t.kind === 'expense').reduce((s, t) => s + t.amount, 0);
  const candidates = [...openToday, ...state.tasks.filter((t) => t.date === tomorrow && !t.done)].sort(sortTasks).slice(0, 5);
  const prev = state.summaries.find((x) => x.date === today);
  const [note, setNote] = useState('');
  const [one, setOne] = useState<string>();
  useEffect(() => { if (visible) { setNote(prev?.note ?? ''); setOne(prev?.oneThing); } }, [visible]);
  const save = () => {
    // "the one thing" for tomorrow: move it to tomorrow at top priority
    if (one) {
      const t = state.tasks.find((x) => x.id === one);
      if (t) {
        if (t.date !== tomorrow) dispatch({ type: 'moveTask', id: t.id, date: tomorrow });
        dispatch({ type: 'updateTask', id: t.id, patch: { priority: 2 } });
      }
    }
    dispatch({ type: 'saveSummary', s: { date: today, done: doneToday.length, moved: openToday.length, note: note.trim() || undefined, oneThing: one } });
    onClose();
  };
  const planned = state.tasks.filter((t) => t.date === today && t.hour !== undefined);
  const plannedDone = planned.filter((t) => t.done).length;
  const radar = state.tasks.filter((t) => !t.done && t.postponed >= 3).sort((a, b) => b.postponed - a.postponed).slice(0, 4);
  const perWorld = (Object.keys(worlds) as World[]).map((w) => ({ w, done: doneToday.filter((t) => t.world === w).length, all: doneToday.filter((t) => t.world === w).length + openToday.filter((t) => t.world === w).length })).filter((x) => x.all > 0);
  const speakText = () => {
    const parts = [
      `היום סגרת ${doneToday.length} משימות`,
      openToday.length ? `ו-${openToday.length} עוברות למחר` : 'ולא נשאר כלום פתוח',
      habitsDue.length ? `. הרגלים: ${habitsDone} מתוך ${habitsDue.length}` : '',
      radar.length ? `. שים לב: ${radar[0].title} נדחתה כבר ${radar[0].postponed} פעמים` : '',
    ];
    return parts.join(' ');
  };
  const canSpeak = Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window;
  const speak = () => {
    const u = new (window as any).SpeechSynthesisUtterance(speakText());
    u.lang = 'he-IL';
    (window as any).speechSynthesis.cancel();
    (window as any).speechSynthesis.speak(u);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="סיכום היום">
      {canSpeak && <Btn dark={false} label="להקריא לי" onPress={speak} />}
      <Row style={{ gap: 8 }}>
        {[['בוצעו', doneToday.length], ['יעברו למחר', openToday.length], ['הרגלים', `${habitsDone}/${state.habits.length}`], ...(state.settings.features.money ? [['הוצאת', ils(spent)]] : [])].map(([l, v]) => (
          <View key={String(l)} style={{ flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 8 }}>
            <T style={{ fontSize: 18, fontWeight: '800' }}>{v}</T>
            <T style={{ fontSize: 11, color: colors.muted }}>{l}</T>
          </View>
        ))}
      </Row>
      {perWorld.length > 0 && (
        <View style={{ backgroundColor: '#fff', borderRadius: 12, padding: 10, gap: 6 }}>
          {perWorld.map((x) => (
            <Row key={x.w} style={{ gap: 8 }}>
              <T style={{ width: 70, fontSize: 12, fontWeight: '700' }}>{worlds[x.w].label}</T>
              <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.soft, flexDirection: 'row-reverse', overflow: 'hidden' }}>
                <View style={{ width: `${(x.done / x.all) * 100}%`, backgroundColor: worlds[x.w].color }} />
              </View>
              <T style={{ fontSize: 11, color: colors.muted }}>{x.done}/{x.all}</T>
            </Row>
          ))}
          {planned.length > 0 && <T style={{ fontSize: 12, color: '#55525a' }}>תכנון מול ביצוע: מתוך {planned.length} משימות עם שעה, בוצעו {plannedDone}.</T>}
        </View>
      )}
      {doneToday.length > 0 && <T style={{ fontSize: 13 }}>היום סגרת: {doneToday.slice(0, 5).map((t) => t.title).join(', ')}</T>}
      {radar.length > 0 && (
        <View style={{ backgroundColor: '#FFF1E6', borderRadius: 12, padding: 10, gap: 6 }}>
          <T style={{ fontWeight: '800', color: '#C2410C' }}>נדחה שוב ושוב</T>
          {radar.map((t) => (
            <Row key={t.id} style={{ gap: 6, justifyContent: 'space-between' }}>
              <T style={{ flex: 1, fontSize: 13 }} numberOfLines={1}>{t.title} · נדחתה {t.postponed}×</T>
              <Pressable onPress={() => dispatch({ type: 'updateTask', id: t.id, patch: { minutes: 15, title: `להתחיל: ${t.title}`, postponed: 0 } })}><T style={s2.act}>רק 15 דק׳</T></Pressable>
              <Pressable onPress={() => dispatch({ type: 'deleteTask', id: t.id })}><T style={s2.act}>לוותר</T></Pressable>
            </Row>
          ))}
        </View>
      )}
      <T style={{ fontWeight: '700', marginTop: 6 }}>הדבר האחד למחר</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {candidates.map((t) => <Chip key={t.id} label={t.title} active={one === t.id} onPress={() => setOne(one === t.id ? undefined : t.id)} />)}
        {candidates.length === 0 && <T style={{ color: colors.muted, fontSize: 13 }}>אין משימות פתוחות. יום נקי.</T>}
      </Row>
      <TextInput value={note} onChangeText={setNote} placeholder="משפט על היום (לא חובה)" placeholderTextColor={colors.muted} multiline
        style={{ backgroundColor: '#fff', borderRadius: 12, padding: 12, minHeight: 70, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line, fontSize: 15 }} />
      {Platform.OS === 'web' && (typeof window !== 'undefined') && ((window as any).webkitSpeechRecognition || (window as any).SpeechRecognition) && (
        <Btn dark={false} label="להגיד בקול" onPress={() => {
          const R = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
          const r = new R(); r.lang = 'he-IL';
          r.onresult = (e: any) => setNote((n) => (n ? n + ' ' : '') + e.results[0][0].transcript);
          r.start();
        }} />
      )}
      <Btn label="סיים את היום" onPress={save} />
    </Sheet>
  );
}

const s2 = StyleSheet.create({
  act: { fontSize: 12, fontWeight: '800', color: '#C2410C', paddingHorizontal: 6 },
});
