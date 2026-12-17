import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { loadByDay } from '../store/logic';
import { parseQuick } from '../store/parse';
import { timeInTitle } from '../store/spokenTime';
import { addDays, formatDM, fromKey, hebrewDayLetters } from '../store/dates';
import { useStore } from '../store/store';
import type { Task } from '../store/types';
import { colors, priorities, Priority, shadow, World, worlds } from '../theme';
import { ON_GLASS, Sheet } from './Sheet';
import { DayStrip, FreeDayLine, lighterDay, dayLoads } from './DayStrip';
import { Wheel } from '../calendar/TimePick';
import { NameWithMic } from '../habits/HabitBits';
import { Btn, Chip, Row, T } from './ui';

const MINUTES = [15, 30, 60, 90, 120];
const MIN5 = Array.from({ length: 12 }, (_, i) => i * 5);
const HOURS24 = Array.from({ length: 24 }, (_, h) => ({ v: h, t: String(h).padStart(2, '0') }));
const QUICK: { label: string; h: number | null }[] = [{ label: 'בוקר', h: 8 }, { label: 'צהריים', h: 13 }, { label: 'ערב', h: 19 }, { label: 'בלי שעה', h: null }];

type Panel = 'world' | 'more' | null;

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
  // Editing: a clock time typed into the name ("... 08:45") moves to the time, and is cut from the name on save.
  const typed = task ? timeInTitle(title) : undefined;
  const eff = {
    title: (parsed?.title ?? typed?.title ?? title).trim(),
    world: world ?? parsed?.world ?? 'personal',
    priority: priority ?? parsed?.priority ?? 0,
    date: date ?? parsed?.date ?? today,
    hour: typed?.hour ?? (hour === null ? undefined : hour ?? parsed?.hour),
    minute: typed?.hour !== undefined ? typed.minute : hour === null ? undefined : hour !== undefined ? minute ?? 0 : parsed?.minute,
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

  const loads = dayLoads(state, today, 14, task);
  if (eff.date < today || !loads.some((d) => d.key === eff.date)) loads.unshift(...loadByDay(state, [eff.date]));
  const lighter = lighterDay(loads, eff.date);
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

  const setTime = (h: number | null, m?: number) => { if (typed?.hour !== undefined) setTitle(typed.title); setHour(h); setMinute(h === null ? undefined : m ?? 0); setFilled((f) => f.filter((x) => x !== 'hour')); };
  const pickDay = (k: string) => { setDate(k); setFilled((f) => f.filter((x) => x !== 'date')); };
  const minuteItems = MIN5.includes(eff.minute ?? 0) ? MIN5 : [...MIN5, eff.minute!].sort((a, b) => a - b);
  const timed = eff.hour !== undefined;

  return (
    <Sheet visible={visible} onClose={onClose} title={task ? 'עריכת משימה' : 'משימה חדשה'} glass>
      <NameWithMic value={title} onChangeText={setTitle} onHeard={heard} filled={filled.length > 0} placeholder="מה צריך לעשות?" label="שם המשימה" autoFocus={!task} quiet inputStyle={[ON_GLASS, s.glassInput]}
        hint="אפשר להגיד מה, מתי, באיזו שעה ועם מי" example="להתקשר לספק מחר בעשר, דחוף" />
      <View>
        <DayStrip loads={loads} value={eff.date} onChange={pickDay} free={lighter?.key} glass />
        <FreeDayLine loads={loads} value={eff.date} today={today} onMove={(k) => pickDay(k)} />
      </View>
      <View style={[s.wheels, ON_GLASS, filled.includes('hour') && s.green]}>
        <View style={s.band} pointerEvents="none" />
        <Row style={{ justifyContent: 'center', gap: 6 }}>
          <Wheel label="דקות" rows={3} itemH={36} dim={!timed} items={minuteItems.map((m) => ({ v: m, t: String(m).padStart(2, '0') }))} value={eff.minute ?? 0} onChange={(m) => setTime(eff.hour ?? 9, m)} />
          <T style={{ fontSize: 20, fontWeight: '800', opacity: timed ? 1 : 0.4 }}>:</T>
          <Wheel label="שעה" rows={3} itemH={36} dim={!timed} items={HOURS24} value={eff.hour ?? 9} onChange={(h) => setTime(h, eff.minute ?? 0)} />
        </Row>
      </View>
      <Row style={{ gap: 6 }}>
        {QUICK.map((q) => (
          <Pressable key={q.label} onPress={() => setTime(q.h)} style={[s.quick, ON_GLASS, (q.h === null ? !timed : eff.hour === q.h && !eff.minute) && s.quickOn]} accessibilityRole="button">
            <T style={[s.quickT, (q.h === null ? !timed : eff.hour === q.h && !eff.minute) && { color: '#fff' }]}>{q.label}</T>
          </Pressable>
        ))}
      </Row>
      <Row style={{ gap: 8 }}>
        <Pressable onPress={() => toggle('world')} style={[s.worldChip, { backgroundColor: worlds[eff.world].color }, filled.includes('world') && s.green]} accessibilityRole="button" accessibilityLabel={`תחום: ${worlds[eff.world].label}`}>
          <T style={{ color: '#fff', fontWeight: '700', fontSize: 14 }}>{worlds[eff.world].label}</T>
        </Pressable>
        <View style={[s.seg, filled.includes('priority') && s.green]}>
          {priorities.map((p) => (
            <Pressable key={p.value} onPress={() => { setPriority(p.value); setFilled((f) => f.filter((x) => x !== 'priority')); }} style={[s.segI, eff.priority === p.value && s.segOn]} accessibilityRole="radio" accessibilityState={{ checked: eff.priority === p.value }}>
              <T style={[s.segT, eff.priority === p.value && { color: colors.ink }]}>{['רגיל', 'גבוה', 'דחוף'][p.value]}</T>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={() => toggle('more')} style={[s.moreChip, ON_GLASS, (panel === 'more' || filled.includes('more')) && s.green]} accessibilityRole="button" accessibilityLabel="עוד פרטים">
          <T style={{ fontWeight: '700', fontSize: 14 }}>עוד</T>
        </Pressable>
      </Row>

      {panel === 'world' && (
        <Row style={s.wrap}>{enabledWorlds.map((w) => <Chip key={w} label={worlds[w].label} active={eff.world === w} color={worlds[w].color} onPress={() => { setWorld(w); setPanel(null); }} />)}</Row>
      )}
      {panel === 'more' && (
        <View style={{ gap: 6 }}>
          <T style={s.label}>זמן משוער</T>
          <Row style={s.wrap}>{MINUTES.map((m) => <Chip key={m} label={m < 60 ? `${m} דק׳` : `${m / 60} ש׳`} active={eff.minutes === m} onPress={() => setMinutes(m)} />)}</Row>
          <Row style={s.wrap}><Chip label="חייב לקרות עד התאריך" active={hard} color="#E5484D" onPress={() => setHard(!hard)} /></Row>
          <T style={s.label}>איפה</T>
          <TextInput value={eff.place} onChangeText={setPlace} placeholder="לא חובה" placeholderTextColor={colors.muted} style={[s.input, ON_GLASS]} />
          <T style={s.label}>קשור לאדם</T>
          <TextInput value={person || parsed?.personName || ''} onChangeText={setPerson} placeholder="שם" placeholderTextColor={colors.muted} style={[s.input, ON_GLASS]} />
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
              <Pressable key={i} onPress={() => dispatch({ type: 'toggleStep', id: task.id, i })} style={[s.step, ON_GLASS]}>
                <T style={[{ fontSize: 14 }, cur.done && { textDecorationLine: 'line-through', color: colors.muted }]}>{cur.done ? '☑' : '☐'}  {cur.t}</T>
              </Pressable>
            );
          })}
        </View>
      )}
      {filled.length > 0 && <T style={{ fontSize: 11, color: colors.muted }}>מה שמסומן בירוק מילאתי לפי מה שאמרת. נגיעה משנה.</T>}
      {autoWorld && eff.title && !filled.length ? <T style={{ fontSize: 11, color: colors.muted }}>שייכתי לבד{parsed?.why ? ` (${parsed.why})` : ''}. אפשר ללחוץ ולשנות.</T> : null}
      <Btn label={task ? 'שמירה' : 'הוספה'} onPress={save} style={{ marginTop: 2, borderRadius: 18, paddingVertical: 15 }} />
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

/** Move a task to another day: the same strip of days as the edit window, with the load of each day. */
export function DatePicker({ task, onClose }: { task?: Task; onClose: () => void }) {
  const { state, today, dispatch } = useStore();
  if (!task) return null;
  const loads = dayLoads(state, today, 21, task);
  const move = (k: string) => { dispatch({ type: 'moveTask', id: task.id, date: k }); onClose(); };
  return (
    <Sheet visible onClose={onClose} title="להעביר ליום אחר" glass>
      <T style={{ fontSize: 15, fontWeight: '700' }} numberOfLines={2}>{task.title}</T>
      <DayStrip loads={loads} value={task.date} onChange={move} free={lighterDay(loads, task.date)?.key} glass />
      <FreeDayLine loads={loads} value={task.date} today={today} onMove={move} />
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
  glassInput: { borderRadius: 18, borderColor: 'rgba(0,0,0,0.06)' },
  wheels: { borderRadius: 22, paddingHorizontal: 40, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.06)' },
  band: { position: 'absolute', left: 40, right: 40, top: 36, height: 36, borderRadius: 11, backgroundColor: 'rgba(0,0,0,0.05)' },
  green: { borderColor: '#4FD18B', borderWidth: 2 },
  quick: { flex: 1, borderRadius: 13, paddingVertical: 8, alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.08)' },
  quickOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  quickT: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  worldChip: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9 },
  moreChip: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(0,0,0,0.08)' },
  seg: { flex: 1, flexDirection: 'row-reverse', backgroundColor: 'rgba(0,0,0,0.06)', borderRadius: 13, padding: 3, gap: 2 },
  segI: { flex: 1, borderRadius: 10, paddingVertical: 6, alignItems: 'center' },
  segOn: { backgroundColor: '#fff', ...shadow },
  segT: { fontSize: 13, fontWeight: '700', color: colors.muted, textAlign: 'center' },
});
