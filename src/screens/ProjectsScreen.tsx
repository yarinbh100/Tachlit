import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { DatePicker, TaskEditor } from '../components/TaskSheets';
import { RoundMenu } from '../components/RoundMenu';
import { TaskRow } from '../components/TaskRow';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, formatDM } from '../store/dates';
import { projectHealth, sortTasks } from '../store/logic';
import { useStore } from '../store/store';
import type { Project, Task } from '../store/types';
import { colors, shadow } from '../theme';

const LIGHT = { green: '#27ae60', yellow: '#E0A82E', red: '#c0392b' };
const PALETTE = ['#d4a017', '#2F6FDB', '#41315c', '#5b6b7a', '#1E9C7A', '#E07A2E', '#7A55C8', '#c0392b'];
const STATUS: Record<Project['status'], string> = { planning: 'בתכנון', active: 'בביצוע', paused: 'מוקפא', done: 'הושלם' };

/** Projects list with traffic light (sketch 1): progress, health light and the next step. */
export function ProjectsScreen() {
  const { state, today } = useStore();
  const [edit, setEdit] = useState<Partial<Project> | null>(null);
  const [open, setOpen] = useState<string>();
  const rows = state.projects.map((p) => ({ p, h: projectHealth(p, state.tasks, today) }));
  const active = rows.filter((r) => r.p.status !== 'done');
  const count = (l: string) => active.filter((r) => r.h.light === l).length;
  const order = { red: 0, yellow: 1, green: 2 };
  return (
    <ScrollView contentContainerStyle={s.page}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={s.h1}>פרויקטים</T>
        <Row style={{ gap: 4 }}>
          <View style={[s.pill, { backgroundColor: '#e6f6ec' }]}><T style={s.pillT}>{count('green')} תקינים</T></View>
          <View style={[s.pill, { backgroundColor: '#fff3d6' }]}><T style={s.pillT}>{count('yellow')} בסיכון</T></View>
          <View style={[s.pill, { backgroundColor: '#fdecea' }]}><T style={s.pillT}>{count('red')} תקועים</T></View>
        </Row>
      </Row>
      {rows.length === 0 && <T style={{ color: colors.muted }}>פרויקט הוא יעד שחוצה עולמות, כמו Juice Lab, מבצע בחנות או סמינריון.</T>}
      {[...rows].sort((a, b) => (a.p.status === 'done' ? 1 : 0) - (b.p.status === 'done' ? 1 : 0) || order[a.h.light] - order[b.h.light]).map(({ p, h }) => (
        <Pressable key={p.id} onPress={() => setOpen(p.id)} style={[s.row, { borderRightColor: p.color, opacity: p.status === 'done' ? 0.5 : 1 }]}>
          <Row style={{ gap: 8 }}>
            <T style={{ fontWeight: '800', fontSize: 15 }}>{p.name}</T>
            <View style={[s.light, { backgroundColor: LIGHT[h.light], shadowColor: LIGHT[h.light] }]} />
            <T style={{ fontSize: 11, color: colors.muted }}>{h.reason}</T>
            <View style={{ flex: 1 }} />
            <T style={{ fontSize: 12, fontWeight: '700' }}>{h.progress}%</T>
          </Row>
          <View style={s.track}><View style={{ width: `${h.progress}%`, backgroundColor: p.color, height: '100%', borderRadius: 3 }} /></View>
          <T style={{ fontSize: 12, color: '#55525a' }}>הבא: {h.next?.title ?? (h.total ? 'הכול בוצע' : 'להוסיף משימה ראשונה')}{p.deadline ? ` · יעד ${formatDM(p.deadline)}` : ''}</T>
        </Pressable>
      ))}
      <Btn label="+ פרויקט" onPress={() => setEdit({ color: PALETTE[state.projects.length % PALETTE.length], status: 'active' })} />
      <ProjectEditor p={edit} onClose={() => setEdit(null)} />
      {open && <ProjectSheet id={open} onClose={() => setOpen(undefined)} onEdit={(p) => { setOpen(undefined); setEdit(p); }} />}
    </ScrollView>
  );
}

function ProjectSheet({ id, onClose, onEdit }: { id: string; onClose: () => void; onEdit: (p: Project) => void }) {
  const { state, today, tomorrow, dispatch } = useStore();
  const [editor, setEditor] = useState<{ open: boolean; task?: Task }>({ open: false });
  const [menuTask, setMenuTask] = useState<Task>();
  const [dateTask, setDateTask] = useState<Task>();
  const p = state.projects.find((x) => x.id === id);
  if (!p) return null;
  const h = projectHealth(p, state.tasks, today);
  const tasks = state.tasks.filter((t) => t.projectId === id).sort(sortTasks);
  return (
    <>
      <Sheet visible={!editor.open && !menuTask && !dateTask} onClose={onClose} title={p.name}>
        <Row style={{ gap: 8 }}>
          <View style={[s.light, { backgroundColor: LIGHT[h.light] }]} />
          <T style={{ fontWeight: '700' }}>{STATUS[p.status]} · {h.reason}</T>
        </Row>
        {p.goal ? <T style={{ color: '#55525a' }}>יעד: {p.goal}</T> : null}
        <View style={s.track}><View style={{ width: `${h.progress}%`, backgroundColor: p.color, height: '100%', borderRadius: 3 }} /></View>
        <T style={{ fontSize: 12, color: colors.muted }}>{h.done} מתוך {h.total} משימות{p.deadline ? ` · יעד ${formatDM(p.deadline)}` : ''}</T>
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} personName={state.people.find((x) => x.id === t.personId)?.name}
            onToggle={() => dispatch({ type: 'toggleTask', id: t.id })}
            onTomorrow={() => dispatch({ type: 'moveTask', id: t.id, date: t.date >= tomorrow ? addDays(t.date, 1) : tomorrow })}
            onPickDate={() => setDateTask(t)} onEdit={() => setEditor({ open: true, task: t })} onMenu={() => setMenuTask(t)} />
        ))}
        <Btn label="+ משימה בפרויקט" onPress={() => setEditor({ open: true })} />
        <Row style={{ gap: 6, flexWrap: 'wrap' }}>
          {(Object.keys(STATUS) as Project['status'][]).map((k) => (
            <Chip key={k} label={STATUS[k]} active={p.status === k} onPress={() => dispatch({ type: 'upsertProject', p: { ...p, status: k } })} />
          ))}
          <Chip label="עריכה" onPress={() => onEdit(p)} />
        </Row>
      </Sheet>
      <TaskEditor visible={editor.open} task={editor.task} defaultProject={id} defaultWorld="work" onClose={() => setEditor({ open: false })} />
      <RoundMenu task={menuTask} onClose={() => setMenuTask(undefined)} onEdit={() => { const t = menuTask; setMenuTask(undefined); setEditor({ open: true, task: t }); }} onPickDate={() => { const t = menuTask; setMenuTask(undefined); setDateTask(t); }} />
      <DatePicker task={dateTask} onClose={() => setDateTask(undefined)} />
    </>
  );
}

function ProjectEditor({ p, onClose }: { p: Partial<Project> | null; onClose: () => void }) {
  const { dispatch } = useStore();
  const [v, setV] = useState<Partial<Project>>({});
  React.useEffect(() => { if (p) setV(p); }, [p]);
  if (!p) return null;
  return (
    <Sheet visible onClose={onClose} title={p.id ? 'עריכת פרויקט' : 'פרויקט חדש'} mark={!p.id}>
      <TextInput value={v.name ?? ''} onChangeText={(name) => setV({ ...v, name })} placeholder="שם (Juice Lab, מבצע חנוכה...)" placeholderTextColor={colors.muted} style={s.input} autoFocus={!p.id} />
      <TextInput value={v.goal ?? ''} onChangeText={(goal) => setV({ ...v, goal })} placeholder="יעד (5 משרדים פעילים)" placeholderTextColor={colors.muted} style={s.input} />
      <TextInput value={v.deadline ?? ''} onChangeText={(deadline) => setV({ ...v, deadline: deadline || undefined })} placeholder="תאריך יעד YYYY-MM-DD (לא חובה)" placeholderTextColor={colors.muted} style={s.input} />
      <Row style={{ gap: 8, flexWrap: 'wrap' }}>
        {PALETTE.map((c) => <Pressable key={c} onPress={() => setV({ ...v, color: c })} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: v.color === c ? 3 : 0, borderColor: colors.ink }} />)}
      </Row>
      <Btn label="שמור" onPress={() => {
        if (!v.name?.trim()) return;
        if (v.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(v.deadline)) return;
        dispatch({ type: 'upsertProject', p: { ...(v as Project), name: v.name.trim(), status: v.status ?? 'active', color: v.color ?? PALETTE[0] } });
        onClose();
      }} />
      {p.id && <Btn dark={false} label="מחק פרויקט" onPress={() => { dispatch({ type: 'deleteProject', id: p.id! }); onClose(); }} />}
    </Sheet>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  pill: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 3 },
  pillT: { fontSize: 10, fontWeight: '600' },
  row: { backgroundColor: '#fff', borderRadius: 16, padding: 14, gap: 6, borderRightWidth: 5, ...shadow },
  light: { width: 10, height: 10, borderRadius: 5, shadowOpacity: 0.5, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } },
  track: { height: 6, borderRadius: 3, backgroundColor: '#eee', overflow: 'hidden', flexDirection: 'row-reverse' },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
});
