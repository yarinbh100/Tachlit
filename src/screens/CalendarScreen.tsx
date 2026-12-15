import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { HeatStrip } from '../components/HeatStrip';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, formatDM, fromKey, hebrewDayLetters } from '../store/dates';
import { heatByHour } from '../store/logic';
import { useStore } from '../store/store';
import type { CalEvent } from '../store/types';
import { colors, worlds } from '../theme';

const EV = '#41315c';
const hm = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

export function CalendarScreen() {
  const { state, today, dispatch } = useStore();
  const [edit, setEdit] = useState<Partial<CalEvent> | null>(null);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page}>
        <T style={s.h1}>יומן</T>
        <T style={{ fontSize: 12, color: colors.muted }}>שבועיים קדימה. אירועים נכנסים לפס העומס במסך היום. סנכרון Google ו-Apple יגיע בהמשך.</T>
        {days.map((k) => {
          const evs = state.events.filter((e) => e.date === k).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
          const tasks = state.tasks.filter((t) => t.date === k && !t.done);
          const d = fromKey(k);
          return (
            <View key={k} style={s.day}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ fontWeight: '800' }}>{k === today ? 'היום' : `${hebrewDayLetters[d.getDay()]}׳`} · {formatDM(k)}</T>
                <Pressable onPress={() => setEdit({ date: k, hour: 9, minute: 0, minutes: 60 })}><T style={{ fontSize: 13, color: '#55525a' }}>+ אירוע</T></Pressable>
              </Row>
              {(evs.length > 0 || tasks.some((t) => t.hour !== undefined)) && <HeatStrip slots={heatByHour(tasks, evs)} color={EV} height={8} labels={false} />}
              {evs.map((e) => (
                <Pressable key={e.id} onPress={() => setEdit(e)} style={s.ev}>
                  <Row style={{ gap: 8 }}>
                    <T style={{ fontWeight: '700', fontSize: 13, color: '#fff' }}>{hm(e.hour, e.minute)}</T>
                    <T style={{ color: '#fff', flex: 1 }} numberOfLines={1}>{e.title}{e.place ? ` · ${e.place}` : ''}</T>
                    <T style={{ fontSize: 11, color: '#cfc6e0' }}>{e.minutes < 60 ? `${e.minutes} דק׳` : `${e.minutes / 60} ש׳`}</T>
                  </Row>
                </Pressable>
              ))}
              {tasks.length > 0 && (
                <Row style={{ gap: 4, flexWrap: 'wrap' }}>
                  {tasks.slice(0, 6).map((t) => (
                    <View key={t.id} style={[s.task, { borderColor: worlds[t.world].color }]}><T style={{ fontSize: 11 }} numberOfLines={1}>{t.title}</T></View>
                  ))}
                  {tasks.length > 6 && <T style={{ fontSize: 11, color: colors.muted }}>+{tasks.length - 6}</T>}
                </Row>
              )}
            </View>
          );
        })}
      </ScrollView>
      <EventEditor e={edit} onClose={() => setEdit(null)} onSave={(e) => dispatch({ type: 'upsertEvent', e })} onDelete={(id) => dispatch({ type: 'deleteEvent', id })} />
    </View>
  );
}

function EventEditor({ e, onClose, onSave, onDelete }: { e: Partial<CalEvent> | null; onClose: () => void; onSave: (e: any) => void; onDelete: (id: string) => void }) {
  const { today } = useStore();
  const [v, setV] = useState<Partial<CalEvent>>({});
  React.useEffect(() => { if (e) setV(e); }, [e]);
  if (!e) return null;
  const set = (p: Partial<CalEvent>) => setV({ ...v, ...p });
  return (
    <Sheet visible onClose={onClose} title={e.id ? 'אירוע' : 'אירוע חדש'}>
      <TextInput value={v.title ?? ''} onChangeText={(title: string) => set({ title })} placeholder="מה?" placeholderTextColor={colors.muted} style={s.input} autoFocus={!e.id} />
      <TextInput value={v.place ?? ''} onChangeText={(place: string) => set({ place })} placeholder="איפה (לא חובה)" placeholderTextColor={colors.muted} style={s.input} />
      <T style={s.label}>יום</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((k) => (
          <Chip key={k} label={`${hebrewDayLetters[fromKey(k).getDay()]}׳ ${formatDM(k)}`} active={v.date === k} onPress={() => set({ date: k })} />
        ))}
      </Row>
      <T style={s.label}>שעה</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {Array.from({ length: 16 }, (_, i) => i + 7).map((h) => <Chip key={h} label={hm(h, 0)} active={v.hour === h} onPress={() => set({ hour: h })} />)}
      </Row>
      <Row style={{ gap: 6 }}>{[0, 15, 30, 45].map((m) => <Chip key={m} label={`:${String(m).padStart(2, '0')}`} active={v.minute === m} onPress={() => set({ minute: m })} />)}</Row>
      <T style={s.label}>משך</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>{[15, 30, 60, 90, 120, 180, 240, 480].map((m) => <Chip key={m} label={m < 60 ? `${m} דק׳` : `${m / 60} ש׳`} active={v.minutes === m} onPress={() => set({ minutes: m })} />)}</Row>
      <Btn label="שמור" onPress={() => { if (!v.title?.trim()) return; onSave({ ...v, title: v.title.trim() }); onClose(); }} />
      {e.id && <Btn dark={false} label="מחק" onPress={() => { onDelete(e.id!); onClose(); }} />}
    </Sheet>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  day: { backgroundColor: '#fff', borderRadius: 16, padding: 12, gap: 6 },
  ev: { backgroundColor: EV, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 10 },
  task: { borderRightWidth: 3, backgroundColor: '#f4f1ea', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, maxWidth: 160 },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a', marginTop: 4 },
});
