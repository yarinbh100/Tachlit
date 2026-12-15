import React, { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { addDays, formatDM, fromKey, hebrewDayLetters } from '../store/dates';
import { useStore } from '../store/store';
import type { Task } from '../store/types';
import { colors, priorities, Priority, World, worlds } from '../theme';
import { Sheet } from './Sheet';
import { Btn, Chip, Row, T } from './ui';

const MINUTES = [15, 30, 60, 90, 120];
const HOURS = [8, 10, 12, 14, 16, 18, 20];

/** Add or edit a task. `task` set = edit mode. */
export function TaskEditor({ visible, onClose, task, defaultWorld, defaultProject, defaultPerson, defaultTitle, defaultHour, defaultDate }: { visible: boolean; onClose: () => void; task?: Task; defaultWorld?: World; defaultProject?: string; defaultPerson?: string; defaultTitle?: string; defaultHour?: number; defaultDate?: string }) {
  const { state, today, tomorrow, dispatch } = useStore();
  const [title, setTitle] = useState('');
  const [world, setWorld] = useState<World>('personal');
  const [priority, setPriority] = useState<Priority>(0);
  const [date, setDate] = useState(today);
  const [hour, setHour] = useState<number | undefined>();
  const [minutes, setMinutes] = useState(30);
  const [person, setPerson] = useState('');
  const [projectId, setProjectId] = useState<string>();
  const [loop, setLoop] = useState<Task['loop']>();

  useEffect(() => {
    if (!visible) return;
    setTitle(task?.title ?? defaultTitle ?? '');
    setWorld(task?.world ?? defaultWorld ?? 'personal');
    setPriority(task?.priority ?? 0);
    setDate(task?.date ?? defaultDate ?? today);
    setHour(task ? task.hour : defaultHour);
    setMinutes(task?.minutes ?? 30);
    setPerson(task?.personId ? state.people.find((p) => p.id === task.personId)?.name ?? '' : defaultPerson ?? '');
    setProjectId(task?.projectId ?? defaultProject);
    setLoop(task?.loop);
  }, [visible]);

  const save = () => {
    if (!title.trim()) return;
    if (task) {
      dispatch({ type: 'updateTask', id: task.id, patch: { title: title.trim(), world, priority, date, hour, minutes, projectId, loop: person.trim() ? loop : undefined }, personName: person });
    } else {
      dispatch({ type: 'addTask', task: { title, world, priority, date, hour, minutes, personName: person, projectId, loop: person.trim() ? loop : undefined } });
    }
    onClose();
  };

  const enabledWorlds = (Object.keys(worlds) as World[]).filter(
    (w) => (w !== 'study' || state.settings.features.study) && (w !== 'dev' || state.settings.features.dev),
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={task ? 'עריכת משימה' : 'משימה חדשה'}>
      <TextInput
        autoFocus={!task}
        value={title}
        onChangeText={setTitle}
        placeholder="מה צריך לעשות?"
        placeholderTextColor={colors.muted}
        onSubmitEditing={save}
        style={s.input}
      />
      <T style={s.label}>עולם</T>
      <Row style={s.wrap}>
        {enabledWorlds.map((w) => (
          <Chip key={w} label={worlds[w].label} active={world === w} color={worlds[w].color} onPress={() => setWorld(w)} />
        ))}
      </Row>
      <T style={s.label}>עדיפות</T>
      <Row style={s.wrap}>
        {priorities.map((p) => (
          <Chip key={p.value} label={p.label} active={priority === p.value} onPress={() => setPriority(p.value)} />
        ))}
      </Row>
      <T style={s.label}>מתי</T>
      <Row style={s.wrap}>
        <Chip label="היום" active={date === today} onPress={() => setDate(today)} />
        <Chip label="מחר" active={date === tomorrow} onPress={() => setDate(tomorrow)} />
        {[2, 3, 4, 5, 6].map((n) => {
          const k = addDays(today, n);
          return <Chip key={k} label={`${hebrewDayLetters[fromKey(k).getDay()]}׳ ${formatDM(k)}`} active={date === k} onPress={() => setDate(k)} />;
        })}
      </Row>
      <T style={s.label}>שעה (לא חובה)</T>
      <Row style={s.wrap}>
        <Chip label="בלי" active={hour === undefined} onPress={() => setHour(undefined)} />
        {HOURS.map((h) => (
          <Chip key={h} label={`${String(h).padStart(2, '0')}:00`} active={hour === h} onPress={() => setHour(h)} />
        ))}
      </Row>
      <T style={s.label}>זמן משוער</T>
      <Row style={s.wrap}>
        {MINUTES.map((m) => (
          <Chip key={m} label={m < 60 ? `${m} דק׳` : `${m / 60} ש׳`} active={minutes === m} onPress={() => setMinutes(m)} />
        ))}
      </Row>
      <T style={s.label}>קשור לאדם (לא חובה)</T>
      <TextInput value={person} onChangeText={setPerson} placeholder="שם" placeholderTextColor={colors.muted} style={s.input} />
      {state.people.length > 0 && (
        <Row style={s.wrap}>
          {state.people.slice(-6).map((p) => (
            <Chip key={p.id} label={p.name} active={person === p.name} onPress={() => setPerson(person === p.name ? '' : p.name)} />
          ))}
        </Row>
      )}
      {person.trim() ? (
        <Row style={s.wrap}>
          <Chip label="רגיל" active={!loop} onPress={() => setLoop(undefined)} />
          <Chip label="ממתין לו" active={loop === 'waiting'} onPress={() => setLoop('waiting')} />
          <Chip label="אני חייב לו" active={loop === 'owe'} onPress={() => setLoop('owe')} />
        </Row>
      ) : null}
      {state.settings.features.projects && state.projects.filter((p) => p.status !== 'done').length > 0 && (
        <>
          <T style={s.label}>פרויקט (לא חובה)</T>
          <Row style={s.wrap}>
            <Chip label="בלי" active={!projectId} onPress={() => setProjectId(undefined)} />
            {state.projects.filter((p) => p.status !== 'done').map((p) => (
              <Chip key={p.id} label={p.name} active={projectId === p.id} color={p.color} onPress={() => setProjectId(p.id)} />
            ))}
          </Row>
        </>
      )}
      <Btn label={task ? 'שמור' : 'הוסף'} onPress={save} style={{ marginTop: 6 }} />
    </Sheet>
  );
}

/** Long-press quick menu (approved list). */
export function TaskMenu({ task, onClose, onEdit, onPickDate, onBreakdown }: { task?: Task; onClose: () => void; onEdit: () => void; onPickDate: () => void; onBreakdown?: () => void }) {
  const { tomorrow, dispatch } = useStore();
  if (!task) return null;
  const setPri = (p: Priority) => {
    dispatch({ type: 'updateTask', id: task.id, patch: { priority: p } });
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={task.title}>
      <Btn label="עשה מחר" onPress={() => { dispatch({ type: 'moveTask', id: task.id, date: tomorrow }); onClose(); }} />
      <Btn dark={false} label="בחר תאריך" onPress={onPickDate} />
      <Btn dark={false} label="עריכה" onPress={onEdit} />
      <T style={s.label}>עדיפות</T>
      <Row style={s.wrap}>
        {priorities.map((p) => (
          <Chip key={p.value} label={p.label} active={task.priority === p.value} onPress={() => setPri(p.value)} />
        ))}
      </Row>
      {onBreakdown && <Btn dark={false} label="פרק לשלבים (AI)" onPress={onBreakdown} />}
      <Btn dark={false} label="מחק" onPress={() => { dispatch({ type: 'deleteTask', id: task.id }); onClose(); }} style={{ borderColor: '#f0c4bf' }} />
    </Sheet>
  );
}

export function DatePicker({ task, onClose }: { task?: Task; onClose: () => void }) {
  const { today, dispatch } = useStore();
  if (!task) return null;
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i + 1));
  return (
    <Sheet visible onClose={onClose} title="להעביר ל...">
      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
        {days.map((k) => (
          <View key={k} style={{ width: '22%' }}>
            <Btn
              dark={false}
              label={`${hebrewDayLetters[fromKey(k).getDay()]}׳ ${formatDM(k)}`}
              onPress={() => { dispatch({ type: 'moveTask', id: task.id, date: k }); onClose(); }}
            />
          </View>
        ))}
      </View>
    </Sheet>
  );
}

const s = StyleSheet.create({
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a', marginTop: 4 },
  wrap: { flexWrap: 'wrap', gap: 6 },
});
