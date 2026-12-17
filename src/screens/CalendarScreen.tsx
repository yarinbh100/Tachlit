import React, { useEffect, useState } from 'react';
import { useQuick } from '../components/quick';
import { NameWithMic } from '../habits/HabitBits';
import { TimePick } from '../calendar/TimePick';
import { parseEvent } from '../store/parseEvent';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { CheckCircle } from '../components/CheckCircle';
import { HeatStrip } from '../components/HeatStrip';
import { Ring } from '../components/Ring';
import { TaskEditor } from '../components/TaskSheets';
import { upcoming } from '../study/logic';
import { useStudy } from '../study/store';
import { academicOn } from '../study/academic';
import { ON_GLASS, Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, formatDM, fromKey, hebrewDayLetters, weekOf } from '../store/dates';
import { holidaysOn } from '../store/holidays';
import { heatByHour, loadByDay } from '../store/logic';
import { useStore } from '../store/store';
import { setPickedDay } from '../store/pickedDay';
import { SwipeNav } from '../components/SwipeNav';
import type { CalEvent, Task } from '../store/types';
import { colors, shadow, World, worlds } from '../theme';

const EV = '#41315c';
const hm = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

export function CalendarScreen() {
  const { state, today, dispatch } = useStore();
  const [edit, setEdit] = useState<Partial<CalEvent> | null>(null);
  const [dayView, setDayView] = useState<string>();
  // While a day is open here, the plus at the bottom adds to it.
  useEffect(() => { if (!dayView) return; setPickedDay(dayView); return () => setPickedDay(undefined); }, [dayView]);
  const [shifts, setShifts] = useState(false);
  const [routines, setRoutines] = useState(false);
  useQuick('cal:add', () => setEdit({ date: today, hour: Math.min(23, new Date().getHours() + 1), minute: 0, minutes: 60 }));
  useQuick('cal:shifts', () => setShifts(true));
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const week = loadByDay(state, weekOf(today));
  const open = week.filter((d) => d.key >= today);
  const light = open.length ? open.reduce((a, b) => (b.min < a.min ? b : a)) : undefined;
  const heavy = open.length ? open.reduce((a, b) => (b.min > a.min ? b : a)) : undefined;
  const rel = state.settings.holidays ?? ['jewish'];
  const view = state.settings.calView ?? 'sections';
  const [anchor, setAnchor] = useState(today);
  const setView = (v: NonNullable<typeof state.settings.calView>) => { dispatch({ type: 'patchSettings', patch: { calView: v } }); setAnchor(today); };
  const span = view === 'day' ? 1 : view === '3day' ? 3 : 7;
  const gridDays = view === 'week' ? weekOf(anchor) : Array.from({ length: span }, (_, i) => addDays(anchor, i));
  const step = view === 'month' ? 0 : view === 'week' ? 7 : span;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={s.h1}>יומן</T>
          <Row style={{ gap: 6 }}>
            <Pressable onPress={() => setRoutines(true)} style={s.pill}><T style={s.pillT}>שגרות</T></Pressable>
            <Pressable onPress={() => setShifts(true)} style={s.pill}><T style={s.pillT}>משמרות</T></Pressable>
            <Pressable onPress={() => setEdit({ date: today, hour: 9, minute: 0, minutes: 60 })} style={[s.pill, { backgroundColor: colors.ink, borderColor: colors.ink }]}><T style={[s.pillT, { color: '#fff' }]}>+ אירוע</T></Pressable>
          </Row>
        </Row>

        <View style={s.seg} accessibilityRole="tablist">
          {VIEWS.map((v) => (
            <Pressable key={v.k} onPress={() => setView(v.k)} style={[s.segI, view === v.k && { backgroundColor: '#fff', ...shadow }]} accessibilityRole="tab" accessibilityState={{ selected: view === v.k }}>
              <T style={{ fontSize: 13, fontWeight: view === v.k ? '800' : '600', color: view === v.k ? colors.ink : colors.muted, textAlign: 'center' }} numberOfLines={1}>{v.l}</T>
            </Pressable>
          ))}
        </View>

        {(view === 'day' || view === '3day' || view === 'week') && (
          <>
            <Row style={{ justifyContent: 'space-between' }}>
              <Pressable onPress={() => setAnchor(addDays(anchor, -step))} style={s.pill} accessibilityLabel="קודם"><T style={s.pillT}>›</T></Pressable>
              <Pressable onPress={() => setAnchor(today)}><T style={{ fontWeight: '800' }}>{'\u2066'}{formatDM(gridDays[0])}{gridDays.length > 1 ? `–${formatDM(gridDays[gridDays.length - 1])}` : ''}{'\u2069'}{anchor !== today ? ' · להיום' : ''}</T></Pressable>
              <Pressable onPress={() => setAnchor(addDays(anchor, step))} style={s.pill} accessibilityLabel="הבא"><T style={s.pillT}>‹</T></Pressable>
            </Row>
            <SwipeNav onNext={() => setAnchor(addDays(anchor, step))} onPrev={() => setAnchor(addDays(anchor, -step))}>
              <TimeGrid days={gridDays} onAdd={(k, h) => setEdit({ date: k, hour: h, minute: 0, minutes: 60 })} onEdit={setEdit} onOpenDay={setDayView} />
            </SwipeNav>
          </>
        )}
        {view === 'sections' && <SectionsView anchor={anchor} setAnchor={setAnchor} onEditEvent={setEdit} onAddEvent={(k) => setEdit({ date: k, hour: 9, minute: 0, minutes: 60 })} />}
        {view === 'month' && <MonthGrid anchor={anchor} setAnchor={setAnchor} onOpenDay={setDayView} />}

        {/* Weekly load map */}
        {view === 'agenda' && <View style={s.card}>
          <T style={{ fontWeight: '800', marginBottom: 10 }}>איך נראה השבוע</T>
          <Row style={{ alignItems: 'flex-end', gap: 6, height: 86 }}>
            {week.map((d) => {
              const past = d.key < today;
              const c = d.pct > 70 ? '#E5484D' : d.pct > 40 ? '#E8A33B' : '#34C77B';
              return (
                <Pressable key={d.key} onPress={() => setDayView(d.key)} style={{ flex: 1, alignItems: 'center', gap: 4 }} accessibilityLabel={`יום ${hebrewDayLetters[fromKey(d.key).getDay()]}, עומס ${d.pct} אחוז`}>
                  <T style={{ fontSize: 10, color: colors.muted }}>{d.count || ''}</T>
                  <View style={{ width: '100%', height: Math.max(6, d.pct * 0.6), borderRadius: 6, backgroundColor: c, opacity: past ? 0.3 : 1 }} />
                  <T style={[{ fontSize: 11, fontWeight: '700' }, d.key === today && { color: colors.heat }]}>{hebrewDayLetters[fromKey(d.key).getDay()]}</T>
                </Pressable>
              );
            })}
          </Row>
          {light && heavy && light.key !== heavy.key && (
            <T style={{ fontSize: 12, color: '#55525a', marginTop: 8 }}>
              הכי פנוי: יום {hebrewDayLetters[fromKey(light.key).getDay()]}׳ · הכי עמוס: יום {hebrewDayLetters[fromKey(heavy.key).getDay()]}׳ ({Math.round(heavy.min / 60)} ש׳)
            </T>
          )}
        </View>}

        {view === 'agenda' && days.map((k) => {
          const evs = state.events.filter((e) => e.date === k).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
          const tasks = state.tasks.filter((t) => t.date === k && !t.done);
          const d = fromKey(k);
          const hol = holidaysOn(k, rel);
          return (
            <View key={k} style={s.day}>
              <Pressable onPress={() => setDayView(k)} accessibilityRole="button" accessibilityLabel={`פתח את יום ${formatDM(k)}`}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Row style={{ gap: 6 }}>
                    <T style={{ fontWeight: '800' }}>{k === today ? 'היום' : `${hebrewDayLetters[d.getDay()]}׳`} · {formatDM(k)}</T>
                    {hol.map((h) => <View key={h.name} style={s.hol}><T style={{ fontSize: 11, fontWeight: '700', color: '#8A5A00' }}>{h.name}</T></View>)}
                    <AcadChips k={k} />
                  </Row>
                  <T style={{ fontSize: 12, color: colors.muted }}>ליום ›</T>
                </Row>
              </Pressable>
              {(evs.length > 0 || tasks.some((t) => t.hour !== undefined)) && <HeatStrip slots={heatByHour(tasks, evs)} color={EV} height={8} labels={false} />}
              {evs.map((e) => (
                <Pressable key={e.id} onPress={() => setEdit(e)} style={[s.ev, e.kind === 'shift' && { backgroundColor: '#2F6FDB' }]}>
                  <Row style={{ gap: 8 }}>
                    <T style={{ fontWeight: '700', fontSize: 13, color: '#fff' }}>{hm(e.hour, e.minute)}</T>
                    <T style={{ color: '#fff', flex: 1 }} numberOfLines={1}>{e.title}{e.place ? ` · ${e.place}` : ''}</T>
                    <T style={{ fontSize: 11, color: '#e3e0f0' }}>{e.minutes < 60 ? `${e.minutes} דק׳` : `${e.minutes / 60} ש׳`}</T>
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
      <DayView k={dayView} onClose={() => setDayView(undefined)} onAddEvent={(k, h) => { setDayView(undefined); setEdit({ date: k, hour: h, minute: 0, minutes: 60 }); }} onEdit={(e) => { setDayView(undefined); setEdit(e); }} />
      <ShiftsSheet visible={shifts} onClose={() => setShifts(false)} />
      <RoutinesSheet visible={routines} onClose={() => setRoutines(false)} />
    </View>
  );
}

const VIEWS: { k: 'sections' | 'agenda' | 'day' | '3day' | 'week' | 'month'; l: string }[] = [
  { k: 'sections', l: 'סקשנים' }, { k: 'agenda', l: 'רשימה' }, { k: 'day', l: 'יום' }, { k: '3day', l: '3 ימים' }, { k: 'week', l: 'שבוע' }, { k: 'month', l: 'חודש' },
];

/** College calendar marks for a day: no classes, short day, make-up day. */
function AcadChips({ k }: { k: string }) {
  const { st } = useStudy();
  const items = academicOn(st.academic, k);
  if (!items.length) return null;
  return (
    <>
      {items.slice(0, 2).map((d, i) => (
        <View key={i} style={[s.hol, { backgroundColor: d.kind === 'off' ? '#FDECEA' : d.kind === 'makeup' ? '#E8EEFB' : d.kind === 'mark' ? '#E3F3EC' : '#FFF4D6' }]}>
          <T style={{ fontSize: 11, fontWeight: '700', color: d.kind === 'off' ? '#9B1C1C' : d.kind === 'makeup' ? '#1D4F9E' : d.kind === 'mark' ? '#0F5E48' : '#7A5200' }} numberOfLines={1}>
            {d.kind === 'off' ? `אין לימודים · ${d.label}` : d.kind === 'mark' ? d.label : d.kind === 'short' ? `לימודים עד ${d.until ?? ''}` : d.label.length > 22 ? d.label.slice(0, 22) + '…' : d.label}
          </T>
        </View>
      ))}
    </>
  );
}

const HEAT = ['#EFECE5', '#F8D9C4', '#F3B48C', '#EE9160', '#E8743B', '#C9561F'];
const SECTION_BUDGET = 6 * 60;
const dur = (m: number) => (m >= 60 ? `${Math.round((m / 60) * 10) / 10} ש׳` : `${m} דק׳`);

/** Layout 1: the chosen day as stacked sections (events, work, personal, dev), then habits and study side by side. */
function SectionsView({ anchor, setAnchor, onEditEvent, onAddEvent }: { anchor: string; setAnchor: (k: string) => void; onEditEvent: (e: CalEvent) => void; onAddEvent: (k: string) => void }) {
  const { state, today, dispatch } = useStore();
  const [task, setTask] = useState<{ t?: Task; world?: World } | null>(null);
  const week = weekOf(anchor);
  const loads = loadByDay(state, week);
  const evs = state.events.filter((e) => e.date === anchor).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  const dayTasks = state.tasks.filter((t) => t.date === anchor && !t.inbox).sort((a, b) => (a.hour ?? 99) - (b.hour ?? 99) || Number(a.done) - Number(b.done));
  const byWorld = (w: World) => dayTasks.filter((t) => t.world === w);
  const openMin = (ts: Task[]) => ts.filter((t) => !t.done).reduce((n, t) => n + t.minutes, 0);
  const d = fromKey(anchor);
  const hol = holidaysOn(anchor, state.settings.holidays ?? ['jewish']);

  const head = (color: string, name: string, min: number, count: number, onAdd?: () => void) => {
    const pct = Math.min(100, Math.round((min / SECTION_BUDGET) * 100));
    return (
      <Row style={{ justifyContent: 'space-between', marginBottom: 4, gap: 8 }}>
        <Row style={{ gap: 6 }}>
          <View style={[s.dot, { width: 9, height: 9, borderRadius: 5, backgroundColor: color }]} />
          <T style={{ fontWeight: '800', fontSize: 14 }}>{name}</T>
          <T style={{ fontSize: 12, color: colors.muted }}>{count || ''}</T>
        </Row>
        <Row style={{ gap: 8 }}>
          <View style={{ width: 70, height: 6, borderRadius: 3, backgroundColor: colors.soft, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: `${pct}%`, backgroundColor: color }} />
          </View>
          <T style={{ fontSize: 12, color: '#55525a', minWidth: 42, textAlign: 'left' }}>{min ? dur(min) : '—'}</T>
          {onAdd && <Pressable onPress={onAdd} hitSlop={10} accessibilityLabel={`הוסף ל${name}`}><T style={{ fontSize: 18, fontWeight: '700', color }}>+</T></Pressable>}
        </Row>
      </Row>
    );
  };
  const taskRow = (t: Task) => (
    <Row key={t.id} style={s.sRow}>
      <CheckCircle done={t.done} priority={t.priority} size={20} onPress={() => dispatch({ type: 'toggleTask', id: t.id })} />
      <Pressable style={{ flex: 1 }} onPress={() => setTask({ t })} accessibilityRole="button">
        <T style={[{ fontSize: 14 }, t.done && { color: colors.muted, textDecorationLine: 'line-through' }]} numberOfLines={1}>{t.title}</T>
      </Pressable>
      {t.hour !== undefined && <T style={s.sTime}>{hm(t.hour, t.minute ?? 0)}</T>}
    </Row>
  );
  const empty = (txt: string) => <T style={{ fontSize: 12.5, color: colors.muted, paddingVertical: 4 }}>{txt}</T>;
  const worldCard = (w: World) => {
    const ts = byWorld(w);
    if (w === 'dev' && !ts.length) return null;
    return (
      <View key={w} style={s.sCard}>
        {head(worlds[w].color, worlds[w].label, openMin(ts), ts.filter((t) => !t.done).length, () => setTask({ world: w }))}
        {ts.length ? ts.map(taskRow) : empty('ריק פה')}
      </View>
    );
  };
  const study = byWorld('study');
  const { st } = useStudy();
  const nextExam = upcoming(st, anchor)[0];
  const examName = nextExam ? st.courses.find((c) => c.id === nextExam.courseId)?.name ?? 'מבחן' : '';
  const daysTo = nextExam ? Math.round((fromKey(nextExam.date).getTime() - d.getTime()) / 864e5) : undefined;

  return (
    <>
    <SwipeNav style={{ gap: 10 }} onNext={() => setAnchor(addDays(anchor, 7))} onPrev={() => setAnchor(addDays(anchor, -7))}>
      <Row style={{ gap: 5 }}>
        {week.map((k, i) => {
          const on = k === anchor;
          const l = loads[i];
          const lvl = l.min === 0 ? 0 : Math.min(5, 1 + Math.floor(l.pct / 20));
          return (
            <Pressable key={k} onPress={() => setAnchor(k)} style={[s.sDay, on && { backgroundColor: colors.ink }]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`יום ${hebrewDayLetters[fromKey(k).getDay()]} ${formatDM(k)}`}>
              <T style={{ fontSize: 11, color: on ? '#ddd' : colors.muted, textAlign: 'center' }}>{hebrewDayLetters[fromKey(k).getDay()]}</T>
              <T style={{ fontSize: 16, fontWeight: '800', color: on ? '#fff' : k === today ? '#B8501C' : colors.ink, textAlign: 'center' }}>{fromKey(k).getDate()}</T>
              <View style={{ height: 4, marginHorizontal: 7, marginTop: 3, borderRadius: 2, backgroundColor: HEAT[lvl] }} />
            </Pressable>
          );
        })}
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable onPress={() => setAnchor(addDays(anchor, -7))} style={s.pill} accessibilityLabel="שבוע קודם"><T style={s.pillT}>›</T></Pressable>
        <Row style={{ gap: 6 }}>
          <T style={{ fontWeight: '800' }}>{anchor === today ? 'היום' : `יום ${hebrewDayLetters[d.getDay()]}׳`} · {'⁦'}{formatDM(anchor)}{'⁩'}</T>
          {hol.map((h) => <View key={h.name} style={s.hol}><T style={{ fontSize: 11, fontWeight: '700', color: '#8A5A00' }}>{h.name}</T></View>)}
          <AcadChips k={anchor} />
          {anchor !== today && <Pressable onPress={() => setAnchor(today)}><T style={{ fontSize: 12, color: '#B8501C', fontWeight: '700' }}>להיום</T></Pressable>}
        </Row>
        <Pressable onPress={() => setAnchor(addDays(anchor, 7))} style={s.pill} accessibilityLabel="שבוע הבא"><T style={s.pillT}>‹</T></Pressable>
      </Row>

      <View style={s.sCard}>
        {head(EV, 'אירועים', evs.reduce((n, e) => n + e.minutes, 0), evs.length, () => onAddEvent(anchor))}
        {evs.length ? evs.map((e) => (
          <Pressable key={e.id} onPress={() => onEditEvent(e)} style={s.sRow} accessibilityRole="button">
            <View style={[s.dot, { width: 8, height: 8, borderRadius: 4, backgroundColor: e.kind === 'shift' ? '#2F6FDB' : EV }]} />
            <T style={{ flex: 1, fontSize: 14 }} numberOfLines={1}>{e.title}{e.place ? ` · ${e.place}` : ''}</T>
            <T style={s.sTime}>{hm(e.hour, e.minute)}</T>
          </Pressable>
        )) : empty('אין אירועים ביום הזה.')}
      </View>
      {(['work', 'personal', 'dev'] as World[]).map(worldCard)}

      <Row style={{ gap: 10, alignItems: 'stretch' }}>
        <View style={[s.sCard, { flex: 1 }]}>
          <Row style={{ gap: 6, marginBottom: 6 }}>
            <View style={[s.dot, { width: 9, height: 9, borderRadius: 5, backgroundColor: '#1F8A4C' }]} />
            <T style={{ fontWeight: '800', fontSize: 14 }}>הרגלים</T>
          </Row>
          {state.habits.length ? (
            <Row style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              {state.habits.slice(0, 6).map((h) => (
                <Ring key={h.id} value={h.log[anchor] ?? 0} target={h.target} color="#1F8A4C" size={40} label={h.name}
                  onPress={anchor <= today ? () => dispatch({ type: 'bumpHabit', id: h.id, day: anchor, delta: 1 }) : undefined}
                  onLongPress={anchor <= today ? () => dispatch({ type: 'bumpHabit', id: h.id, day: anchor, delta: -1 }) : undefined} />
              ))}
            </Row>
          ) : empty('עוד אין הרגלים.')}
        </View>
        <View style={[s.sCard, { flex: 1 }]}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 4 }}>
            <Row style={{ gap: 6 }}>
              <View style={[s.dot, { width: 9, height: 9, borderRadius: 5, backgroundColor: worlds.study.color }]} />
              <T style={{ fontWeight: '800', fontSize: 14 }}>לימודים</T>
            </Row>
            <Pressable onPress={() => setTask({ world: 'study' })} hitSlop={10} accessibilityLabel="הוסף ללימודים"><T style={{ fontSize: 18, fontWeight: '700', color: worlds.study.color }}>+</T></Pressable>
          </Row>
          {study.length ? study.slice(0, 4).map(taskRow) : empty('אין משימות לימוד.')}
          {daysTo !== undefined && <T style={{ fontSize: 12, color: '#55525a', marginTop: 4 }}>מבחן ב{examName} {daysTo === 0 ? 'היום' : `בעוד ${daysTo} ימים`}</T>}
        </View>
      </Row>
    </SwipeNav>
    <TaskEditor visible={!!task} onClose={() => setTask(null)} task={task?.t} defaultWorld={task?.world} defaultDate={anchor} />
    </>
  );
}

/** Hour grid for 1, 3 or 7 day columns (right to left), events and timed tasks as blocks. */
function TimeGrid({ days, onAdd, onEdit, onOpenDay }: { days: string[]; onAdd: (k: string, h: number) => void; onEdit: (e: CalEvent) => void; onOpenDay: (k: string) => void }) {
  const { state, today } = useStore();
  const H = days.length === 1 ? 52 : 44;
  const first = 7, last = 23;
  const narrow = days.length === 7;
  const now = new Date();
  const nowTop = (now.getHours() + now.getMinutes() / 60 - first) * H;
  return (
    <View style={[s.card, { padding: 8 }]}>
      <Row style={{ marginRight: 34 }}>
        {days.map((k) => {
          const t = state.tasks.filter((x) => x.date === k && !x.done && x.hour === undefined).length;
          return (
            <Pressable key={k} onPress={() => onOpenDay(k)} style={{ flex: 1, alignItems: 'center', paddingBottom: 6 }}>
              <T style={{ fontSize: 11, color: colors.muted }}>{hebrewDayLetters[fromKey(k).getDay()]}׳</T>
              <View style={[{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, k === today && { backgroundColor: colors.ink }]}>
                <T style={{ fontWeight: '800', fontSize: 13, color: k === today ? '#fff' : colors.ink }}>{fromKey(k).getDate()}</T>
              </View>
              {t > 0 && <T style={{ fontSize: 9, color: colors.muted }}>{t} בלי שעה</T>}
            </Pressable>
          );
        })}
      </Row>
      <View style={{ flexDirection: 'row-reverse' }}>
        <View style={{ width: 34 }}>
          {Array.from({ length: last - first }, (_, i) => <T key={i} style={{ height: H, fontSize: 10, color: colors.muted }}>{hm(first + i, 0)}</T>)}
        </View>
        {days.map((k) => {
          const evs = state.events.filter((e) => e.date === k);
          const tasks = state.tasks.filter((t) => t.date === k && t.hour !== undefined);
          return (
            <View key={k} style={{ flex: 1, height: H * (last - first), borderRightWidth: 1, borderRightColor: colors.line, position: 'relative' }}>
              {Array.from({ length: last - first }, (_, i) => (
                <Pressable key={i} onPress={() => onAdd(k, first + i)} style={{ position: 'absolute', top: i * H, left: 0, right: 0, height: H, borderTopWidth: 1, borderTopColor: colors.line }} accessibilityLabel={`הוסף אירוע ${hm(first + i, 0)}`} />
              ))}
              {evs.map((e) => (
                <Pressable key={e.id} onPress={() => onEdit(e)} style={[s.gblock, { top: (e.hour - first + e.minute / 60) * H, height: Math.max(18, (e.minutes / 60) * H - 2), backgroundColor: e.kind === 'shift' ? '#2F6FDB' : EV }]}>
                  <T style={{ color: '#fff', fontSize: narrow ? 9 : 11, fontWeight: '700' }} numberOfLines={narrow ? 3 : 2}>{narrow ? '' : hm(e.hour, e.minute) + ' '}{e.title}</T>
                </Pressable>
              ))}
              {tasks.map((t) => (
                <View key={t.id} style={[s.gblock, { top: ((t.hour ?? first) - first) * H + 2, height: Math.max(18, (t.minutes / 60) * H - 4), backgroundColor: worlds[t.world].color, opacity: t.done ? 0.4 : 0.9, left: narrow ? 1 : 10 }]}>
                  <T style={{ color: '#fff', fontSize: narrow ? 9 : 11, fontWeight: '700' }} numberOfLines={narrow ? 3 : 2}>{t.done ? '✓ ' : ''}{t.title}</T>
                </View>
              ))}
              {k === today && nowTop > 0 && nowTop < H * (last - first) && <View pointerEvents="none" style={{ position: 'absolute', top: nowTop, left: 0, right: 0, height: 2, backgroundColor: colors.heat }} />}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Month grid: load color per day, dots for events and tasks; tap opens the day. */
function MonthGrid({ anchor, setAnchor, onOpenDay }: { anchor: string; setAnchor: (k: string) => void; onOpenDay: (k: string) => void }) {
  const { state, today } = useStore();
  const d = fromKey(anchor);
  const firstKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  const start = addDays(firstKey, -fromKey(firstKey).getDay());
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const month = d.getMonth();
  const loads = new Map(loadByDay(state, cells).map((x) => [x.key, x]));
  const shiftMonth = (n: number) => { const x = new Date(d.getFullYear(), d.getMonth() + n, 1); setAnchor(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-01`); };
  const rel = state.settings.holidays ?? ['jewish'];
  return (
    <SwipeNav style={[s.card, { padding: 10 }]} onNext={() => shiftMonth(1)} onPrev={() => shiftMonth(-1)}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <Pressable onPress={() => shiftMonth(-1)} style={s.pill}><T style={s.pillT}>›</T></Pressable>
        <T style={{ fontWeight: '800', fontSize: 16 }}>{d.toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}</T>
        <Pressable onPress={() => shiftMonth(1)} style={s.pill}><T style={s.pillT}>‹</T></Pressable>
      </Row>
      <Row>{hebrewDayLetters.map((l) => <T key={l} style={{ flex: 1, textAlign: 'center', fontSize: 11, color: colors.muted }}>{l}</T>)}</Row>
      {Array.from({ length: 6 }, (_, w) => (
        <Row key={w}>
          {cells.slice(w * 7, w * 7 + 7).map((k) => {
            const l = loads.get(k)!;
            const evs = state.events.filter((e) => e.date === k).length;
            const inMonth = fromKey(k).getMonth() === month;
            const hol = holidaysOn(k, rel).length > 0;
            return (
              <Pressable key={k} onPress={() => onOpenDay(k)} style={[s.mcell, !inMonth && { opacity: 0.3 }]} accessibilityLabel={`${formatDM(k)}, ${l.count} משימות, ${evs} אירועים`}>
                <View style={[{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' }, k === today && { backgroundColor: colors.ink }, hol && k !== today && { backgroundColor: '#FFF1D0' }]}>
                  <T style={{ fontSize: 13, fontWeight: '700', color: k === today ? '#fff' : colors.ink }}>{fromKey(k).getDate()}</T>
                </View>
                <Row style={{ gap: 2, justifyContent: 'center', height: 6 }}>
                  {evs > 0 && <View style={[s.dot, { backgroundColor: EV }]} />}
                  {l.count > 0 && <View style={[s.dot, { backgroundColor: l.pct > 70 ? '#E5484D' : l.pct > 40 ? '#E8A33B' : '#34C77B' }]} />}
                </Row>
              </Pressable>
            );
          })}
        </Row>
      ))}
      <T style={{ fontSize: 11, color: colors.muted, marginTop: 6 }}>● סגול: אירועים · ● צבע: עומס משימות · רקע צהוב: חג</T>
    </SwipeNav>
  );
}

/** Day view: an hour grid 07-23 with events and timed tasks; a free hour is a tap to add. */
function DayView({ k, onClose, onAddEvent, onEdit }: { k?: string; onClose: () => void; onAddEvent: (k: string, h: number) => void; onEdit: (e: CalEvent) => void }) {
  const { state, dispatch } = useStore();
  if (!k) return null;
  const evs = state.events.filter((e) => e.date === k);
  const tasks = state.tasks.filter((t) => t.date === k);
  const untimed = tasks.filter((t) => t.hour === undefined && !t.done);
  const H = 44;
  return (
    <Sheet visible onClose={onClose} title={`${hebrewDayLetters[fromKey(k).getDay()]}׳ · ${formatDM(k)}`}>
      {untimed.length > 0 && (
        <View style={{ gap: 4 }}>
          <T style={s.label}>בלי שעה. נגיעה שמה ב-09:00</T>
          <Row style={{ gap: 4, flexWrap: 'wrap' }}>
            {untimed.map((t) => (
              <Pressable key={t.id} onPress={() => dispatch({ type: 'updateTask', id: t.id, patch: { hour: firstFree(evs, tasks) } })} style={[s.task, { borderColor: worlds[t.world].color }]}>
                <T style={{ fontSize: 12 }}>{t.title}</T>
              </Pressable>
            ))}
          </Row>
        </View>
      )}
      <View style={{ height: H * 16, position: 'relative' }}>
        {Array.from({ length: 16 }, (_, i) => i + 7).map((h) => (
          <Pressable key={h} onPress={() => onAddEvent(k, h)} style={{ position: 'absolute', top: (h - 7) * H, right: 0, left: 0, height: H, borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row-reverse' }}>
            <T style={{ width: 44, fontSize: 11, color: colors.muted, paddingTop: 2 }}>{hm(h, 0)}</T>
          </Pressable>
        ))}
        {evs.map((e) => (
          <Pressable key={e.id} onPress={() => onEdit(e)} style={[s.block, { top: (e.hour - 7 + e.minute / 60) * H, height: Math.max(22, (e.minutes / 60) * H - 2), backgroundColor: e.kind === 'shift' ? '#2F6FDB' : EV }]}>
            <T style={{ color: '#fff', fontSize: 12, fontWeight: '700' }} numberOfLines={1}>{hm(e.hour, e.minute)} {e.title}</T>
          </Pressable>
        ))}
        {tasks.filter((t) => t.hour !== undefined).map((t, i) => (
          <View key={t.id} style={[s.block, { top: ((t.hour ?? 7) - 7) * H + 2, height: Math.max(22, (t.minutes / 60) * H - 4), backgroundColor: worlds[t.world].color, opacity: t.done ? 0.4 : 0.9, right: 130 + (i % 2) * 6, left: 6 }]}>
            <T style={{ color: '#fff', fontSize: 12, fontWeight: '700' }} numberOfLines={1}>{t.done ? '✓ ' : ''}{t.title}</T>
          </View>
        ))}
      </View>
    </Sheet>
  );
}

function firstFree(evs: CalEvent[], tasks: { hour?: number }[]) {
  for (let h = 9; h < 22; h++) {
    const busy = evs.some((e) => h >= e.hour && h < e.hour + Math.ceil(e.minutes / 60)) || tasks.some((t) => t.hour === h);
    if (!busy) return h;
  }
  return 9;
}

const DEFAULT_SHIFTS = [{ name: 'בוקר', start: 8, end: 16 }, { name: 'ערב', start: 14, end: 22 }, { name: 'כפולה', start: 9, end: 21 }];

/** Shift mode: pick days, pick a shift; shifts become events that load the heat strip. */
function ShiftsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, today, dispatch } = useStore();
  const [sel, setSel] = useState<string[]>([]);
  const presets = state.settings.shiftPresets ?? DEFAULT_SHIFTS;
  const days = Array.from({ length: 21 }, (_, i) => addDays(today, i));
  const apply = (sh?: { name: string; start: number; end: number }) => {
    if (!sel.length) return;
    dispatch({ type: 'setShifts', dates: sel, shift: sh });
    setSel([]);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="משמרות">
      <T style={{ fontSize: 12, color: colors.muted }}>בחר ימים, ואז את המשמרת. המשמרות נכנסות ליומן ולפס העומס.</T>
      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
        {days.map((k) => {
          const sh = state.events.find((e) => e.date === k && e.kind === 'shift');
          const on = sel.includes(k);
          return (
            <Pressable key={k} onPress={() => setSel(on ? sel.filter((x) => x !== k) : [...sel, k])} style={[s.shDay, on && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
              <T style={[{ fontSize: 10, textAlign: 'center', color: colors.muted }, on && { color: '#cfcfd4' }]}>{hebrewDayLetters[fromKey(k).getDay()]}׳</T>
              <T numberOfLines={1} style={[{ fontSize: 11, textAlign: 'center', fontWeight: '700' }, on && { color: '#fff' }]}>{formatDM(k)}</T>
              <T style={[{ fontSize: 10, textAlign: 'center', color: sh ? '#2F6FDB' : colors.muted, fontWeight: '700' }, on && { color: '#cfe0ff' }]}>{sh ? sh.title.replace('משמרת ', '') : '—'}</T>
            </Pressable>
          );
        })}
      </View>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {presets.map((p) => <Btn key={p.name} label={`${p.name} \u2066${hm(p.start, 0)}–${hm(p.end, 0)}\u2069`} onPress={() => apply(p)} style={{ paddingHorizontal: 12 }} />)}
        <Btn dark={false} label="חופש" onPress={() => apply()} style={{ paddingHorizontal: 12 }} />
      </Row>
    </Sheet>
  );
}

/** Routines and templates: checklists that repeat weekly or every other week. */
function RoutinesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, today, dispatch } = useStore();
  const [form, setForm] = useState<{ id?: string; name: string; steps: string; days: number[]; every: 1 | 2; monthDay?: number; world: World; hour?: number; minutes: number } | null>(null);
  const list = state.routines ?? [];
  const TEMPLATES = [
    { name: 'פתיחת סניף', steps: 'לבדוק קופה\nלעבור על משלוחים\nלעדכן את הצוות ביעד היומי', world: 'work' as World, days: [0, 1, 2, 3, 4] },
    { name: 'ספירת מלאי', steps: 'קומה ראשית\nמחסן\nלעדכן במערכת', world: 'work' as World, days: [4], every: 2 as const },
    { name: 'ניקוי מכונות Juice Lab', steps: 'לפרק ולשטוף\nלבדוק מלאי תפוזים\nלרשום תקלות', world: 'work' as World, days: [0, 3] },
    { name: 'סגירת חודש Juice Lab', steps: 'לעבור על הכנסות מכל מכונה\nלשלם לספקים\nלהוציא חשבוניות', world: 'work' as World, days: [], monthDay: 1 },
    { name: 'תשלומים חודשיים', steps: 'שכירות\nכרטיס אשראי\nלבדוק חיובים לא מוכרים', world: 'personal' as World, days: [], monthDay: 10 },
    { name: 'סקירה שבועית', steps: 'לעבור על מה שנדחה\nלבחור 3 דברים לשבוע הבא\nלסגור פתוחים מול אנשים', world: 'dev' as World, days: [5] },
  ];
  const save = () => {
    if (!form || !form.name.trim() || (!form.days.length && !form.monthDay)) return;
    const existing = list.find((r) => r.id === form.id);
    dispatch({ type: 'upsertRoutine', today, r: { id: form.id, name: form.name.trim(), steps: form.steps.split('\n').map((x) => x.trim()).filter(Boolean), days: form.days, every: form.every, monthDay: form.monthDay, anchor: existing?.anchor ?? today, world: form.world, hour: form.hour, minutes: form.minutes } });
    setForm(null);
  };
  return (
    <Sheet visible={visible} onClose={() => { setForm(null); onClose(); }} title={form ? (form.id ? 'עריכת שגרה' : 'שגרה חדשה') : 'שגרות ותבניות'} mark={!!form && !form.id}>
      {!form && (
        <>
          {list.map((r) => (
            <Pressable key={r.id} onPress={() => setForm({ id: r.id, name: r.name, steps: r.steps.join('\n'), days: r.days, every: r.every, monthDay: r.monthDay, world: r.world, hour: r.hour, minutes: r.minutes })} style={s.day}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ fontWeight: '800' }}>{r.name}</T>
                <T style={{ fontSize: 12, color: colors.muted }}>{r.monthDay ? `כל חודש ב-${r.monthDay}` : `${r.every === 2 ? 'כל שבועיים · ' : ''}${r.days.map((d) => hebrewDayLetters[d]).join(' ')}`}</T>
              </Row>
              <T style={{ fontSize: 12, color: colors.muted }}>{r.steps.length} שלבים · {worlds[r.world].label}</T>
            </Pressable>
          ))}
          {list.length === 0 && <T style={{ color: colors.muted }}>עוד אין שגרות. אפשר להתחיל מתבנית:</T>}
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {TEMPLATES.map((t) => <Chip key={t.name} label={`+ ${t.name}`} onPress={() => setForm({ name: t.name, steps: t.steps, days: t.days, every: t.every ?? 1, monthDay: t.monthDay, world: t.world, minutes: 30 })} />)}
          </Row>
          <Btn label="+ שגרה חדשה" onPress={() => setForm({ name: '', steps: '', days: [fromKey(today).getDay()], every: 1, world: 'personal', minutes: 30 })} />
        </>
      )}
      {form && (
        <>
          <TextInput value={form.name} onChangeText={(name: string) => setForm({ ...form, name })} placeholder="שם השגרה" placeholderTextColor={colors.muted} style={s.input} />
          <T style={s.label}>שלבים (שורה לכל שלב)</T>
          <TextInput value={form.steps} onChangeText={(steps: string) => setForm({ ...form, steps })} multiline placeholder={'שלב ראשון\nשלב שני'} placeholderTextColor={colors.muted} style={[s.input, { minHeight: 90 }]} />
          <T style={s.label}>תדירות</T>
          <Row style={{ gap: 6 }}>
            <Chip label="כל שבוע" active={!form.monthDay && form.every === 1} onPress={() => setForm({ ...form, every: 1, monthDay: undefined })} />
            <Chip label="כל שבועיים" active={!form.monthDay && form.every === 2} onPress={() => setForm({ ...form, every: 2, monthDay: undefined })} />
            <Chip label="כל חודש" active={!!form.monthDay} onPress={() => setForm({ ...form, monthDay: form.monthDay ?? fromKey(today).getDate() })} />
          </Row>
          {form.monthDay ? (
            <>
              <T style={s.label}>באיזה יום בחודש</T>
              <Row style={{ gap: 4, flexWrap: 'wrap' }}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <Chip key={d} label={String(d)} active={form.monthDay === d} onPress={() => setForm({ ...form, monthDay: d })} />)}
              </Row>
              <T style={{ fontSize: 11, color: colors.muted }}>בחודש קצר יותר, נופל ביום האחרון. אם לא ביצעת, נשאר פתוח עד שתסיים.</T>
            </>
          ) : (
            <>
              <T style={s.label}>ימים</T>
              <Row style={{ gap: 6 }}>
                {hebrewDayLetters.map((l, i) => <Chip key={l} label={l} active={form.days.includes(i)} onPress={() => setForm({ ...form, days: form.days.includes(i) ? form.days.filter((x) => x !== i) : [...form.days, i] })} />)}
              </Row>
            </>
          )}
          <T style={s.label}>סקשן</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {(Object.keys(worlds) as World[]).map((w) => <Chip key={w} label={worlds[w].label} color={worlds[w].color} active={form.world === w} onPress={() => setForm({ ...form, world: w })} />)}
          </Row>
          <T style={s.label}>שעה (לא חובה)</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            <Chip label="בלי" active={form.hour === undefined} onPress={() => setForm({ ...form, hour: undefined })} />
            {[7, 8, 9, 12, 17, 20, 21].map((h) => <Chip key={h} label={hm(h, 0)} active={form.hour === h} onPress={() => setForm({ ...form, hour: h })} />)}
          </Row>
          <Btn label="שמור" onPress={save} />
          {form.id && <Btn dark={false} label="מחק שגרה" onPress={() => { dispatch({ type: 'deleteRoutine', id: form.id! }); setForm(null); }} />}
        </>
      )}
    </Sheet>
  );
}

function EventEditor({ e, onClose, onSave, onDelete }: { e: Partial<CalEvent> | null; onClose: () => void; onSave: (e: any) => void; onDelete: (id: string) => void }) {
  const { state, today } = useStore();
  const [v, setV] = useState<Partial<CalEvent>>({});
  // fields filled from speech, green until touched
  const [filled, setFilled] = useState<string[]>([]);
  React.useEffect(() => { if (e) { setV(e); setFilled([]); } }, [e]);
  if (!e) return null;
  const set = (p: Partial<CalEvent>, k?: string) => { setV({ ...v, ...p }); if (k) setFilled((f) => f.filter((x) => x !== k)); };
  const heard = (text: string) => {
    const p = parseEvent(text, today, new Date());
    const f: string[] = [];
    const next: Partial<CalEvent> = { ...v };
    if (p.title) { next.title = p.title; f.push('title'); }
    if (p.place) { next.place = p.place; f.push('place'); }
    if (p.date) { next.date = p.date; f.push('date'); }
    if (p.hour !== undefined) { next.hour = p.hour; next.minute = p.minute ?? 0; f.push('hour'); }
    if (p.minutes) { next.minutes = p.minutes; f.push('minutes'); }
    setV(next);
    setFilled(f);
  };
  return (
    <Sheet visible onClose={onClose} title={e.id ? 'עריכת אירוע' : 'אירוע חדש'} glass>
      <NameWithMic value={v.title ?? ''} onChangeText={(title) => set({ title }, 'title')} onHeard={heard} filled={filled.includes('title')}
        placeholder="מה?" label="מה האירוע" autoFocus={!e.id} quiet inputStyle={[ON_GLASS, { borderRadius: 18 }]} hint="אפשר להגיד מה, מתי, איפה וכמה זמן" example="פגישה עם דני מחר בשלוש וחצי בקפה ג׳ו לשעה" />
      <TextInput value={v.place ?? ''} onChangeText={(place: string) => set({ place }, 'place')} placeholder="איפה (לא חובה)" placeholderTextColor={colors.muted}
        style={[s.input, ON_GLASS, { borderRadius: 18 }, filled.includes('place') && s.filledInput]} />
      <TimePick date={v.date} hour={v.hour} minute={v.minute} minutes={v.minutes} events={state.events} today={today} skipId={e.id}
        green={{ date: filled.includes('date'), hour: filled.includes('hour'), minutes: filled.includes('minutes') }}
        onChange={(p) => { setV((x) => ({ ...x, ...p })); setFilled((f) => f.filter((k) => !(('date' in p && k === 'date') || ('hour' in p && k === 'hour') || ('minutes' in p && k === 'minutes')))); }} />
      {filled.length > 0 && <T style={{ fontSize: 12, color: colors.muted }}>מה שירוק מילאתי לפי מה שאמרת. נגיעה משנה.</T>}
      <Btn label="שמור" onPress={() => { if (!v.title?.trim()) return; onSave({ ...v, title: v.title.trim() }); onClose(); }} />
      {e.id && <Btn dark={false} label="מחק" onPress={() => { onDelete(e.id!); onClose(); }} />}
    </Sheet>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  day: { backgroundColor: '#fff', borderRadius: 16, padding: 12, gap: 6, ...shadow },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, ...shadow },
  pill: { borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 6 },
  pillT: { fontSize: 13, fontWeight: '700' },
  seg: { flexDirection: 'row-reverse', backgroundColor: colors.soft, borderRadius: 12, padding: 3, gap: 2 },
  segI: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', borderRadius: 10, paddingVertical: 7, paddingHorizontal: 4 },
  gblock: { position: 'absolute', left: 3, right: 3, borderRadius: 6, padding: 3, overflow: 'hidden' },
  mcell: { flex: 1, alignItems: 'center', paddingVertical: 4, gap: 2 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  hol: { backgroundColor: '#FFF1D0', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  block: { position: 'absolute', right: 50, left: 6, borderRadius: 8, paddingHorizontal: 8, justifyContent: 'center' },
  shDay: { width: '13%', minWidth: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', paddingVertical: 5 },
  ev: { backgroundColor: EV, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 10 },
  task: { borderRightWidth: 3, backgroundColor: '#f4f1ea', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, maxWidth: 160 },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  sCard: { backgroundColor: '#fff', borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10, ...shadow },
  sRow: { gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.soft },
  sTime: { fontSize: 12, color: '#55525a', fontVariant: ['tabular-nums'] },
  sDay: { flex: 1, backgroundColor: '#fff', borderRadius: 12, paddingTop: 6, paddingBottom: 5 },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a', marginTop: 4 },
  filledInput: { borderColor: '#1E8A4C', backgroundColor: '#F2FAF5' },
});
