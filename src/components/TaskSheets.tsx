import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { loadByDay } from '../store/logic';
import { parseQuick } from '../store/parse';
import { addDays, formatDM, fromKey, hebrewDayLetters } from '../store/dates';
import { useStore } from '../store/store';
import type { Task } from '../store/types';
import { colors, priorities, Priority, World, worlds } from '../theme';
import { Sheet } from './Sheet';
import { NameWithMic } from '../habits/HabitBits';
import { Btn, Chip, Row, T } from './ui';

const MINUTES = [15, 30, 60, 90, 120];
const HOURS = [8, 10, 12, 14, 16, 18, 20];

type Panel = 'world' | 'date' | 'hour' | 'priority' | 'more' | null;

/**
 * Add or edit a task, short: one line of text and a row of smart chips.
 * The text is read like quick add ("מחר ב-10 !"), the section is routed automatically,
 * and each chip opens only its own small picker. Rare options wait under "עוד".
 */
export function TaskEditor({ visible, onClose, task, defaultWorld, defaultProject, defaultPerson, defaultTitle, defaultHour, defaultDate }: { visible: boolean; onClose: () => void; task?: Task; defaultWorld?: World; defaultProject?: string; defaultPerson?: string; defaultTitle?: string; defaultHour?: number; defaultDate?: string }) {
  const { state, today, dispatch } = useStore();
  const [title, setTitle] = useState('');
  const [world, setWorld] = useState<World | undefined>();
  const [priority, setPriority] = useState<Priority | undefined>();
  const [date, setDate] = useState<string | undefined>();
  const [hour, setHour] = useState<number | null | undefined>();
  const [minutes, setMinutes] = useState<number | undefined>();
  const [minute, setMinute] = useState<number | undefined>();
  const [person, setPerson] = useState('');
  const [place, setPlace] = useState('');
  const [projectId, setProjectId] = useState<string>();
  const [loop, setLoop] = useState<Task['loop']>();
  const [hard, setHard] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  // chips filled from speech, green until touched
  const [filled, setFilled] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    setTitle(task?.title ?? defaultTitle ?? '');
    setWorld(task?.world ?? defaultWorld);
    setPriority(task?.priority);
    setDate(task?.date ?? (defaultDate && defaultDate !== today ? defaultDate : undefined));
    setHour(task ? (task.hour ?? null) : defaultHour);
    setMinutes(task?.minutes);
    setMinute(task?.minute);
    setPerson(task?.personId ? state.people.find((p) => p.id === task.personId)?.name ?? '' : defaultPerson ?? '');
    setPlace(task?.place ?? '');
    setProjectId(task?.projectId ?? defaultProject);
    setLoop(task?.loop);
    setHard(!!task?.hard);
    setPanel(null);
    setFilled([]);
    // Text carried over from quick add ("עוד פרטים"): split it into the chips so the name stays clean.
    if (!task && defaultTitle && parseQuick(defaultTitle, today).title !== defaultTitle.trim()) heard(defaultTitle);
  }, [visible]);

  // What the text itself says (new tasks only; an edit keeps the title as typed).
  const parsed = task ? undefined : parseQuick(title, today, state.people.map((p) => p.name), state.learned, new Date());
  const eff = {
    title: (parsed?.title ?? title).trim(),
    world: world ?? parsed?.world ?? 'personal',
    priority: priority ?? parsed?.priority ?? 0,
    date: date ?? parsed?.date ?? today,
    hour: hour === null ? undefined : hour ?? parsed?.hour,
    minute: hour === null ? undefined : hour !== undefined ? minute ?? 0 : parsed?.minute,
    minutes: minutes ?? parsed?.minutes ?? 30,
    person: person || parsed?.personName || '',
    place: place || parsed?.place || '',
  };
  const autoWorld = !world && !task;

  const save = () => {
    if (!eff.title) return;
    const patch = { title: eff.title, world: eff.world, priority: eff.priority as Priority, date: eff.date, hour: eff.hour, minute: eff.hour !== undefined && eff.minute ? eff.minute : undefined, minutes: eff.minutes, place: eff.place.trim() || undefined, projectId, hard, loop: eff.person.trim() ? loop : undefined };
    if (task) dispatch({ type: 'updateTask', id: task.id, patch: { ...patch, inbox: task.inbox && date ? undefined : task.inbox }, personName: eff.person });
    else {
      dispatch({ type: 'addTask', task: { ...patch, personName: eff.person } });
      if (world && parsed?.world && world !== parsed.world) dispatch({ type: 'learn', title: eff.title, world });
    }
    onClose();
  };

  const loads = loadByDay(state, Array.from({ length: 7 }, (_, i) => addDays(today, i))).map((d) => (task && d.key === task.date ? { ...d, count: d.count - 1 } : d));
  const busy = loads.find((d) => d.key === eff.date && d.count >= 6);
  const lighter = busy ? [...loads].filter((d) => d.key !== eff.date).sort((a, b) => a.min - b.min)[0] : undefined;
  const enabledWorlds = (Object.keys(worlds) as World[]).filter((w) => (w !== 'study' || state.settings.features.study) && (w !== 'dev' || state.settings.features.dev));
  const dayLabel = (k: string) => (k === today ? 'היום' : k === addDays(today, 1) ? 'מחר' : `${hebrewDayLetters[fromKey(k).getDay()]}׳ ${formatDM(k)}`);
  const toggle = (p: Panel) => { setPanel(panel === p ? null : p); if (p) setFilled((f) => f.filter((x) => x !== p)); };
  // Spoken sentence: split it into the chips right away, so the title stays clean.
  const heard = (text: string) => {
    const p = parseQuick(text, today, state.people.map((x) => x.name), state.learned, new Date());
    const f: string[] = [];
    setTitle(p.title || text);
    if (p.world) { setWorld(p.world); f.push('world'); }
    if (p.date) { setDate(p.date); f.push('date'); }
    if (p.hour !== undefined) { setHour(p.hour); setMinute(p.minute ?? 0); f.push('hour'); }
    if (p.priority) { setPriority(p.priority); f.push('priority'); }
    if (p.minutes || p.personName || p.place) { if (p.minutes) setMinutes(p.minutes); if (p.personName) setPerson(p.personName); if (p.place) setPlace(p.place); f.push('more'); }
    setFilled(f);
  };

  const Pill = ({ p, label, color, on }: { p: Panel; label: string; color?: string; on?: boolean }) => (
    <Pressable onPress={() => toggle(p)} style={[s.pill, color ? { backgroundColor: color, borderColor: color } : null, filled.includes(p as string) && { borderColor: '#1E8A4C', borderWidth: 2, backgroundColor: color ?? '#F2FAF5' }, panel === p && { borderColor: colors.ink, borderWidth: 2 }]} accessibilityRole="button" accessibilityState={{ expanded: panel === p }}>
      <T style={{ fontSize: 13, fontWeight: '700', color: color ? '#fff' : on ? colors.ink : colors.muted }}>{label}</T>
    </Pressable>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={task ? 'עריכת משימה' : 'משימה חדשה'} mark={!task}>
      <NameWithMic value={title} onChangeText={setTitle} onHeard={heard} filled={filled.length > 0} placeholder="מה צריך לעשות?" label="שם המשימה" autoFocus={!task}
        hint="אפשר להגיד מה, מתי, באיזו שעה ועם מי" example="להתקשר לספק מחר בעשר, דחוף" />
      <Row style={s.wrap}>
        <Pill p="world" label={`${worlds[eff.world].label}`} color={worlds[eff.world].color} />
        <Pill p="date" label={dayLabel(eff.date)} on />
        <Pill p="hour" label={eff.hour !== undefined ? `${String(eff.hour).padStart(2, '0')}:${String(eff.minute ?? 0).padStart(2, '0')}` : 'שעה'} on={eff.hour !== undefined} />
        <Pill p="priority" label={eff.priority ? priorities[eff.priority].label : 'עדיפות'} on={!!eff.priority} />
        <Pill p="more" label="עוד" />
      </Row>

      {panel === 'world' && (
        <Row style={s.wrap}>{enabledWorlds.map((w) => <Chip key={w} label={worlds[w].label} active={eff.world === w} color={worlds[w].color} onPress={() => { setWorld(w); setPanel(null); }} />)}</Row>
      )}
      {panel === 'date' && (
        <Row style={s.wrap}>
          {loads.map((d) => (
            <Pressable key={d.key} onPress={() => { setDate(d.key); setPanel(null); }} style={[s.dchip, eff.date === d.key && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
              <T style={[{ fontSize: 12, fontWeight: '700', textAlign: 'center' }, eff.date === d.key && { color: '#fff' }]}>{dayLabel(d.key)}</T>
              <View style={[s.load, { backgroundColor: d.pct > 70 ? '#E5484D' : d.pct > 40 ? '#E8A33B' : '#34C77B' }]}><T style={{ fontSize: 10, color: '#fff', fontWeight: '800', textAlign: 'center' }}>{d.count}</T></View>
            </Pressable>
          ))}
        </Row>
      )}
      {panel === 'hour' && (
        <Row style={s.wrap}>
          <Chip label="בלי" active={eff.hour === undefined} onPress={() => { setHour(null); setMinute(undefined); setPanel(null); }} />
          {HOURS.map((h) => <Chip key={h} label={`${String(h).padStart(2, '0')}:00`} active={eff.hour === h} onPress={() => { setHour(h); setMinute(0); setPanel(null); }} />)}
        </Row>
      )}
      {panel === 'priority' && (
        <Row style={s.wrap}>{priorities.map((p) => <Chip key={p.value} label={p.label} active={eff.priority === p.value} onPress={() => { setPriority(p.value); setPanel(null); }} />)}</Row>
      )}
      {busy && lighter && (
        <Pressable onPress={() => setDate(lighter.key)} style={s.warn}>
          <T style={{ fontSize: 12 }}>{dayLabel(busy.key)} כבר עמוס ({busy.count} משימות). {dayLabel(lighter.key)} פנוי יותר. <T style={{ fontWeight: '800', fontSize: 12 }}>להעביר?</T></T>
        </Pressable>
      )}
      {panel === 'more' && (
        <View style={{ gap: 6 }}>
          <T style={s.label}>זמן משוער</T>
          <Row style={s.wrap}>{MINUTES.map((m) => <Chip key={m} label={m < 60 ? `${m} דק׳` : `${m / 60} ש׳`} active={eff.minutes === m} onPress={() => setMinutes(m)} />)}</Row>
          <Row style={s.wrap}><Chip label="חייב לקרות עד התאריך" active={hard} color="#E5484D" onPress={() => setHard(!hard)} /></Row>
          <T style={s.label}>איפה</T>
          <TextInput value={eff.place} onChangeText={setPlace} placeholder="לא חובה" placeholderTextColor={colors.muted} style={s.input} />
          <T style={s.label}>קשור לאדם</T>
          <TextInput value={person || parsed?.personName || ''} onChangeText={setPerson} placeholder="שם" placeholderTextColor={colors.muted} style={s.input} />
          {state.people.length > 0 && <Row style={s.wrap}>{state.people.slice(-6).map((p) => <Chip key={p.id} label={p.name} active={eff.person === p.name} onPress={() => setPerson(eff.person === p.name ? '' : p.name)} />)}</Row>}
          {eff.person.trim() ? (
            <Row style={s.wrap}>
              <Chip label="רגיל" active={!loop} onPress={() => setLoop(undefined)} />
              <Chip label="ממתין לו" active={loop === 'waiting'} onPress={() => setLoop('waiting')} />
              <Chip label="אני חייב לו" active={loop === 'owe'} onPress={() => setLoop('owe')} />
            </Row>
          ) : null}
          {state.settings.features.projects && state.projects.filter((p) => p.status !== 'done').length > 0 && (
            <>
              <T style={s.label}>פרויקט</T>
              <Row style={s.wrap}>
                <Chip label="בלי" active={!projectId} onPress={() => setProjectId(undefined)} />
                {state.projects.filter((p) => p.status !== 'done').map((p) => <Chip key={p.id} label={p.name} active={projectId === p.id} color={p.color} onPress={() => setProjectId(p.id)} />)}
              </Row>
            </>
          )}
        </View>
      )}
      {task?.steps && (
        <View style={{ gap: 6 }}>
          <T style={s.label}>שלבים</T>
          {task.steps.map((st, i) => {
            const cur = state.tasks.find((x) => x.id === task.id)?.steps?.[i] ?? st;
            return (
              <Pressable key={i} onPress={() => dispatch({ type: 'toggleStep', id: task.id, i })} style={s.step}>
                <T style={[{ fontSize: 14 }, cur.done && { textDecorationLine: 'line-through', color: colors.muted }]}>{cur.done ? '☑' : '☐'}  {cur.t}</T>
              </Pressable>
            );
          })}
        </View>
      )}
      {filled.length > 0 && <T style={{ fontSize: 11, color: colors.muted }}>מה שמסומן בירוק מילאתי לפי מה שאמרת. נגיעה משנה.</T>}
      {autoWorld && eff.title && !filled.length ? <T style={{ fontSize: 11, color: colors.muted }}>שייכתי לבד{parsed?.why ? ` (${parsed.why})` : ''}. אפשר ללחוץ ולשנות.</T> : null}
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
      <Btn label="למחר" onPress={() => { dispatch({ type: 'moveTask', id: task.id, date: tomorrow }); onClose(); }} />
      <Btn dark={false} label="בחר תאריך" onPress={onPickDate} />
      <Btn dark={false} label="עריכה" onPress={onEdit} />
      <T style={s.label}>עדיפות</T>
      <Row style={s.wrap}>
        {priorities.map((p) => (
          <Chip key={p.value} label={p.label} active={task.priority === p.value} onPress={() => setPri(p.value)} />
        ))}
      </Row>
      {onBreakdown && <Btn dark={false} label="לפרק לשלבים" onPress={onBreakdown} />}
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
  dchip: { borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center', gap: 3 },
  load: { minWidth: 18, borderRadius: 9, paddingHorizontal: 4 },
  warn: { backgroundColor: '#FFF4E0', borderRadius: 12, padding: 10 },
  step: { backgroundColor: '#fff', borderRadius: 10, padding: 10 },
  pill: { borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8 },
});
