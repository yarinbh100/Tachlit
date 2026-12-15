import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { HeatStrip } from '../components/HeatStrip';
import { Ring } from '../components/Ring';
import { Sheet } from '../components/Sheet';
import { DatePicker, TaskEditor, TaskMenu } from '../components/TaskSheets';
import { TaskRow } from '../components/TaskRow';
import { Btn, Row, T } from '../components/ui';
import { dayKey, fromKey, hebrewDayLetters, weekOf } from '../store/dates';
import { dayLoad, heatByHour, nextTask, sortTasks } from '../store/logic';
import { useStore } from '../store/store';
import type { Task } from '../store/types';
import { colors, habitColor, World, worlds } from '../theme';
import { BrainDump, Breakdown } from '../cloud/AiSheets';
import { useStudy } from '../study/store';
import { examModeOn } from '../study/logic';

export function TodayScreen({ onOpenHabits, onSummary }: { onOpenHabits: () => void; onSummary?: () => void }) {
  const { state, today, tomorrow, dispatch } = useStore();
  const [selected, setSelected] = useState(today);
  const [editor, setEditor] = useState<{ open: boolean; task?: Task; world?: World }>({ open: false });
  const [menuTask, setMenuTask] = useState<Task>();
  const [dateTask, setDateTask] = useState<Task>();
  const [section, setSection] = useState<World>();
  const [dump, setDump] = useState(false);
  const [breakTask, setBreakTask] = useState<Task>();
  const { st: study } = useStudy();
  const [showAll, setShowAll] = useState(false);

  const now = new Date();
  const isToday = selected === today;
  const allDay = state.tasks.filter((t) => t.date === selected);
  // Exam-week mode: hide low-priority, not-done tasks outside studies so the day stays about the exams.
  const examMode = state.settings.features.study && examModeOn(study, today);
  const hidden = examMode && !showAll ? allDay.filter((t) => !t.done && t.world !== 'study' && t.priority === 0) : [];
  const day = allDay.filter((t) => !hidden.includes(t));
  const dayEvents = state.events.filter((e) => e.date === selected).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  const byWorld = (w: World) => day.filter((t) => t.world === w).sort(sortTasks);
  const load = dayLoad(day, now, isToday && dayKey(now) === today, dayEvents);
  const heat = useMemo(() => heatByHour(day, dayEvents), [state.tasks, state.events, selected]);
  const next = nextTask(day);
  const f = state.settings.features;
  const personName = (t: Task) => state.people.find((p) => p.id === t.personId)?.name;
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const rowProps = (t: Task) => ({
    task: t,
    personName: personName(t),
    onToggle: () => dispatch({ type: 'toggleTask', id: t.id }),
    onTomorrow: () => dispatch({ type: 'moveTask', id: t.id, date: t.date >= tomorrow ? addOne(t.date) : tomorrow }),
    onPickDate: () => setDateTask(t),
    onEdit: () => setEditor({ open: true, task: t }),
    onMenu: () => setMenuTask(t),
  });

  const Big = ({ w }: { w: World }) => {
    const list = byWorld(w);
    const open = list.filter((t) => !t.done).length;
    return (
      <View style={[s.tile, { borderTopColor: worlds[w].color }]}>
        <Pressable onPress={() => setSection(w)}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <T style={s.tileH}>{worlds[w].label}</T>
            <T style={s.count}>{open ? `${open} פתוחות` : list.length ? 'הכול בוצע' : ''}</T>
          </Row>
        </Pressable>
        <View style={{ gap: 5 }}>
          {list.slice(0, 5).map((t) => <TaskRow key={t.id} compact {...rowProps(t)} />)}
          {list.length > 5 && <Pressable onPress={() => setSection(w)}><T style={s.more}>עוד {list.length - 5}</T></Pressable>}
          <Pressable onPress={() => setEditor({ open: true, world: w })}><T style={s.add}>+ הוסף</T></Pressable>
        </View>
      </View>
    );
  };

  const Small = ({ w }: { w: World }) => {
    const list = byWorld(w);
    const open = list.filter((t) => !t.done);
    return (
      <Pressable onPress={() => setSection(w)} style={[s.tile, s.small, { borderTopColor: worlds[w].color }]}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={s.tileHs}>{worlds[w].label}</T>
          <T style={s.count}>{open.length}</T>
        </Row>
        <T style={{ fontSize: 12, marginTop: 4 }} numberOfLines={2}>{open[0]?.title ?? (list.length ? 'הכול בוצע' : '+ הוסף')}</T>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page}>
        {/* Header: week strip (sketch 7) + time and load chips */}
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={s.h1}>{isToday ? 'היום' : `${hebrewDayLetters[fromKey(selected).getDay()]}׳`}</T>
          <Row style={{ gap: 6 }}>
            {f.ai && <Pressable onPress={() => setDump(true)} style={[s.chip, { backgroundColor: colors.ink, borderColor: colors.ink }]}><T style={[s.chipT, { color: '#fff' }]}>שפיכת מוח</T></Pressable>}
            <View style={s.chip}><T style={s.chipT}>{time}</T></View>
            <View style={[s.chip, { backgroundColor: load > 85 ? '#fdecea' : load > 60 ? '#fff3d6' : '#e6f6ec' }]}><T style={s.chipT}>עומס {load}%</T></View>
          </Row>
        </Row>
        <View style={s.week}>
          {weekOf(today).map((k) => {
            const d = fromKey(k);
            const active = k === selected;
            const has = state.tasks.some((t) => t.date === k && !t.done);
            return (
              <Pressable key={k} onPress={() => setSelected(k)} style={[s.day, active && s.dayOn]}>
                <T style={[s.dayL, active && { color: '#fff' }]}>{hebrewDayLetters[d.getDay()]}</T>
                <T style={[s.dayN, active && { color: '#fff' }]}>{d.getDate()}</T>
                <View style={[s.dayDot, { opacity: has ? 1 : 0 }, active && { backgroundColor: '#fff' }]} />
              </Pressable>
            );
          })}
        </View>

        {examMode && (
          <Pressable onPress={() => setShowAll(!showAll)} style={s.examBar}>
            <T style={{ fontWeight: '800', color: '#D9485F' }}>מצב שבוע מבחנים</T>
            <T style={{ fontSize: 12, color: '#55525a' }}>{showAll ? 'מוצג הכול · הקש להסתיר שוב' : hidden.length ? `הוסתרו ${hidden.length} משימות לא דחופות · הקש להציג` : 'רק מה שדחוף ולימודים'}</T>
          </Pressable>
        )}
        {f.heatStrip && <HeatStrip slots={heat} nowHour={isToday ? now.getHours() : undefined} />}
        {dayEvents.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ transform: [{ scaleX: -1 }] }} contentContainerStyle={{ gap: 6 }}>
            {dayEvents.map((e) => (
              <View key={e.id} style={[s.evChip, { transform: [{ scaleX: -1 }] }]}>
                <T style={{ color: '#fff', fontSize: 12 }}>{String(e.hour).padStart(2, '0')}:{String(e.minute).padStart(2, '0')} {e.title}</T>
              </View>
            ))}
          </ScrollView>
        )}

        {/* Grid: right column big (work, then personal); left column 3 small */}
        <View style={s.grid}>
          <View style={{ flex: 1.45, gap: 10 }}>
            <Big w="work" />
            <Big w="personal" />
          </View>
          <View style={{ flex: 1, gap: 10 }}>
            {f.habits && (
              <Pressable onPress={onOpenHabits} style={[s.tile, { borderTopColor: habitColor }]}>
                <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                  <T style={s.tileHs}>הרגלים</T>
                  <T style={s.count}>
                    {state.habits.filter((h) => (h.log[today] ?? 0) >= h.target).length}/{state.habits.length}
                  </T>
                </Row>
                {state.habits.length === 0 ? (
                  <T style={s.add}>+ הרגל ראשון</T>
                ) : (
                  <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' }}>
                    {state.habits.slice(0, 4).map((h) => (
                      <Ring key={h.id} value={h.log[today] ?? 0} target={h.target} color={habitColor} size={40} label={h.name}
                        onPress={() => dispatch({ type: 'bumpHabit', id: h.id, day: today, delta: 1 })} />
                    ))}
                  </View>
                )}
              </Pressable>
            )}
            {f.study && <Small w="study" />}
            {f.dev && <Small w="dev" />}
          </View>
        </View>
        {onSummary && isToday && now.getHours() >= 18 && (
          <Btn dark={false} label={state.summaries.some((x) => x.date === today) ? 'סיכום היום ✓' : 'סיכום היום'} onPress={onSummary} />
        )}
        <View style={{ height: 90 }} />
      </ScrollView>

      {/* "Next" bar */}
      <View style={s.nextBar}>
        <Pressable style={{ flex: 1 }} onPress={() => next && setEditor({ open: true, task: next })}>
          <T style={{ color: '#aaa', fontSize: 11 }}>הבא</T>
          <T style={{ color: '#fff', fontWeight: '700' }} numberOfLines={1}>{next?.title ?? 'אין משימות פתוחות'}</T>
        </Pressable>
        <Pressable onPress={() => setEditor({ open: true })} style={s.fab}><T style={{ fontSize: 26, color: colors.ink, textAlign: 'center', lineHeight: 30 }}>+</T></Pressable>
      </View>

      <TaskEditor visible={editor.open} task={editor.task} defaultWorld={editor.world} onClose={() => setEditor({ open: false })} />
      <TaskMenu task={menuTask} onClose={() => setMenuTask(undefined)} onEdit={() => { const t = menuTask; setMenuTask(undefined); setEditor({ open: true, task: t }); }} onPickDate={() => { const t = menuTask; setMenuTask(undefined); setDateTask(t); }} onBreakdown={f.ai ? () => { const t = menuTask; setMenuTask(undefined); setBreakTask(t); } : undefined} />
      <BrainDump visible={dump} onClose={() => setDump(false)} />
      <Breakdown task={breakTask} onClose={() => setBreakTask(undefined)} />
      <DatePicker task={dateTask} onClose={() => setDateTask(undefined)} />
      <Sheet visible={!!section} onClose={() => setSection(undefined)} title={section ? worlds[section].label : ''}>
        {section && byWorld(section).map((t) => <TaskRow key={t.id} {...rowProps(t)} />)}
        {section && byWorld(section).length === 0 && <T style={{ color: colors.muted }}>אין משימות ביום הזה</T>}
        {section && <Btn label="+ משימה" onPress={() => { const w = section; setSection(undefined); setEditor({ open: true, world: w }); }} />}
      </Sheet>
    </View>
  );
}

function addOne(k: string) {
  const d = fromKey(k);
  d.setDate(d.getDate() + 1);
  return dayKey(d);
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  chip: { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.line },
  chipT: { fontSize: 12, fontWeight: '600' },
  week: { flexDirection: 'row-reverse', backgroundColor: '#fff', borderRadius: 16, padding: 4, gap: 2 },
  day: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: 12 },
  dayOn: { backgroundColor: colors.ink },
  dayL: { fontSize: 11, color: colors.muted, textAlign: 'center' },
  dayN: { fontSize: 15, fontWeight: '700', textAlign: 'center' },
  dayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#E07A2E', marginTop: 2 },
  grid: { flexDirection: 'row-reverse', gap: 10, alignItems: 'flex-start' },
  tile: { backgroundColor: 'rgba(0,0,0,.035)', borderRadius: 16, padding: 10, borderTopWidth: 4 },
  small: { minHeight: 74 },
  tileH: { fontSize: 16, fontWeight: '800' },
  tileHs: { fontSize: 14, fontWeight: '800' },
  count: { fontSize: 11, color: colors.muted },
  more: { fontSize: 12, color: colors.muted, paddingVertical: 2 },
  add: { fontSize: 13, color: '#55525a', paddingVertical: 4 },
  examBar: { backgroundColor: '#fdecea', borderRadius: 14, padding: 10, gap: 2 },
  evChip: { backgroundColor: '#41315c', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  nextBar: { position: 'absolute', bottom: 10, left: 12, right: 12, marginHorizontal: 'auto', width: 'auto', backgroundColor: colors.ink, borderRadius: 18, padding: 12, paddingHorizontal: 16, flexDirection: 'row-reverse', alignItems: 'center', gap: 12, maxWidth: 536 },
  fab: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
