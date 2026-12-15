import React, { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { useMoney } from '../money/store';
import { ils } from '../money/logic';
import { sortTasks } from '../store/logic';
import { useStore } from '../store/store';
import { colors } from '../theme';

/** Evening summary (sketch 2). Voice comes with the AI stage; for now it is tap-and-type. */
export function EveningSummary({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, today, tomorrow, dispatch } = useStore();
  const { m } = useMoney();
  const doneToday = state.tasks.filter((t) => t.done && t.doneAt && new Date(t.doneAt).toDateString() === new Date().toDateString());
  const openToday = state.tasks.filter((t) => t.date === today && !t.done);
  const habitsDone = state.habits.filter((h) => (h.log[today] ?? 0) >= h.target).length;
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
  return (
    <Sheet visible={visible} onClose={onClose} title="סיכום היום">
      <Row style={{ gap: 8 }}>
        {[['בוצעו', doneToday.length], ['יעברו למחר', openToday.length], ['הרגלים', `${habitsDone}/${state.habits.length}`], ...(state.settings.features.money ? [['הוצאת', ils(spent)]] : [])].map(([l, v]) => (
          <View key={String(l)} style={{ flex: 1, backgroundColor: '#fff', borderRadius: 12, padding: 8 }}>
            <T style={{ fontSize: 18, fontWeight: '800' }}>{v}</T>
            <T style={{ fontSize: 11, color: colors.muted }}>{l}</T>
          </View>
        ))}
      </Row>
      {doneToday.length > 0 && <T style={{ fontSize: 13 }}>היום סגרת: {doneToday.slice(0, 5).map((t) => t.title).join(', ')}</T>}
      <T style={{ fontWeight: '700', marginTop: 6 }}>הדבר האחד למחר</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {candidates.map((t) => <Chip key={t.id} label={t.title} active={one === t.id} onPress={() => setOne(one === t.id ? undefined : t.id)} />)}
        {candidates.length === 0 && <T style={{ color: colors.muted, fontSize: 13 }}>אין משימות פתוחות. יום נקי.</T>}
      </Row>
      <TextInput value={note} onChangeText={setNote} placeholder="משפט על היום (לא חובה)" placeholderTextColor={colors.muted} multiline
        style={{ backgroundColor: '#fff', borderRadius: 12, padding: 12, minHeight: 70, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line, fontSize: 15 }} />
      <T style={{ fontSize: 11, color: colors.muted }}>בשלב ה-AI: מדברים, והסיכום נכתב לבד.</T>
      <Btn label="סיים את היום" onPress={save} />
    </Sheet>
  );
}
