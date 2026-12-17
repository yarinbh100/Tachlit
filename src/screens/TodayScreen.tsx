import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { HeatStrip } from '../components/HeatStrip';
import { Ring } from '../components/Ring';
import { Sheet } from '../components/Sheet';
import { DatePicker, TaskEditor } from '../components/TaskSheets';
import { RoundMenu, waFor } from '../components/RoundMenu';
import { holidaysOn } from '../store/holidays';
import { TipCard } from './Centers';
import { MicIcon, QuickAdd } from '../components/QuickAdd';
import { DayHeader, rainSoon, useWeather } from '../components/DayHeader';
import { TaskRow } from '../components/TaskRow';
import { Btn, Row, T } from '../components/ui';
import { addDays, dayKey, formatDM, fromKey, hebrewDayLetters, weekOf } from '../store/dates';
import { SwipeNav } from '../components/SwipeNav';
import { habitDue, habitOk, habitScheduled, habitWeek, dayLoad, freeWindows, heatByHour, minutesUntilNext, nextTask, sortTasks } from '../store/logic';
import { useStore } from '../store/store';
import { setPickedDay } from '../store/pickedDay';
import type { Task } from '../store/types';
import { colors, habitColor, shadow, World, worlds } from '../theme';
import { BrainDump, Breakdown } from '../cloud/AiSheets';
import { WeekGoals, WeeklyPlan } from './Planner';
import { InstallBanner } from '../platform/Install';
import { useStudy } from '../study/store';
import { examModeOn } from '../study/logic';
import { habitPaused, seasonOn, waitsForSeason, SEASONS } from '../season/season';
import { SeasonSheet, SeasonStrip } from '../season/SeasonSheet';
import { useQuick } from '../components/quick';
import type { SeasonKind } from '../store/types';
import { bizHidden, bizQuietNow } from '../biz/biz';
import { Clashes } from '../cloud/GcalCards';

const isTodayKey = (k: string, today: string) => k === today;

export function TodayScreen({ onOpenHabits, onSummary, onOpenInbox, planSignal, onMorning }: { onOpenHabits: () => void; onSummary?: () => void; onOpenInbox?: () => void; planSignal?: number; onMorning?: () => void }) {
  const { state, today, tomorrow, dispatch } = useStore();
  const { height: winH } = useWindowDimensions();
  const [selected, setSelected] = useState(today);
  // The plus at the bottom adds to the day picked here.
  useEffect(() => { setPickedDay(selected); return () => setPickedDay(undefined); }, [selected]);
  const [editor, setEditor] = useState<{ open: boolean; task?: Task; world?: World; title?: string; hour?: number }>({ open: false });
  const [quick, setQuick] = useState<{ open: boolean; voice?: boolean; hour?: number }>({ open: false });
  const [menuTask, setMenuTask] = useState<Task>();
  const [dateTask, setDateTask] = useState<Task>();
  const [section, setSection] = useState<World>();
  const [dump, setDump] = useState(false);
  const [short, setShort] = useState(false);
  const [breakTask, setBreakTask] = useState<Task>();
  const [loopTask, setLoopTask] = useState<Task>();
  const [planWeek, setPlanWeek] = useState(false);
  React.useEffect(() => { if (planSignal) setPlanWeek(true); }, [planSignal]);
  useQuick('today:add', () => setQuick({ open: true }));
  useQuick('today:voice', () => setQuick({ open: true, voice: true }));
  useQuick('today:fit', () => { setSelected(today); setShort(true); });
  const inboxCount = state.tasks.filter((t) => t.inbox && !t.done).length;
  const { st: study } = useStudy();
  const [showAll, setShowAll] = useState(false);
  const weather = useWeather();
  // Store / home mode: near the saved work place, work leads; elsewhere, personal leads.
  const [atWork, setAtWork] = useState<boolean>();
  React.useEffect(() => {
    const wp = state.settings.workPlace;
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
    if (!wp || !geo) return;
    geo.getCurrentPosition((p) => {
      const dx = (p.coords.latitude - wp.lat) * 111e3;
      const dy = (p.coords.longitude - wp.lon) * 111e3 * Math.cos((wp.lat * Math.PI) / 180);
      setAtWork(Math.hypot(dx, dy) < 400);
    }, () => {}, { maximumAge: 600e3, timeout: 5000 });
  }, [state.settings.workPlace]);

  const now = new Date();
  const isToday = selected === today;
  const allDay = state.tasks.filter((t) => t.date === selected);
  // Exam-week mode: hide low-priority, not-done tasks outside studies so the day stays about the exams.
  const season = seasonOn(state.settings, selected);
  const examMode = (state.settings.features.study && examModeOn(study, today)) || season?.kind === 'exams';
  const nowD = new Date();
  const hidden = !showAll ? allDay.filter((t) => !t.done && ((examMode && t.world !== 'study' && t.priority === 0) || waitsForSeason(t, state.settings, selected) || (isTodayKey(selected, today) && bizHidden(t, state, nowD)))) : [];
  const [seasonOpen, setSeasonOpen] = useState<{ open: boolean; start?: SeasonKind }>({ open: false });
  const day = allDay.filter((t) => !hidden.includes(t));
  const dayEvents = state.events.filter((e) => e.date === selected).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  const byWorld = (w: World) => day.filter((t) => t.world === w).sort(sortTasks);
  const load = dayLoad(day, now, isToday && dayKey(now) === today, dayEvents);
  const heat = useMemo(() => heatByHour(day, dayEvents), [state.tasks, state.events, selected]);
  const windows = freeWindows(heat, isToday ? now.getHours() + now.getMinutes() / 60 : 8);
  const next = nextTask(day);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nextEvent = isToday ? dayEvents.find((e) => e.hour * 60 + e.minute > nowMin) : undefined;
  const evIn = nextEvent ? nextEvent.hour * 60 + nextEvent.minute - nowMin : 0;
  const f = state.settings.features;
  const personName = (t: Task) => state.people.find((p) => p.id === t.personId)?.name;
  const rain = isToday ? rainSoon(weather, now.getHours()) : undefined;
  const outdoor = rain !== undefined && day.some((t) => !t.done && /(לצאת|לנסוע|לקנות|סופר|ריצה|הליכה|לרוץ|דואר|בנק|חנות)/.test(t.title));
  const freeMin = minutesUntilNext(dayEvents, now);
  const fits = state.tasks.filter((t) => !t.done && t.date <= today && t.minutes <= freeMin).sort(sortTasks).slice(0, 6);

  const holidays = holidaysOn(selected, state.settings.holidays ?? ['jewish']);
  const stuck = isToday ? day.filter((t) => !t.done && t.postponed >= 3).sort((a, b) => b.postponed - a.postponed) : [];
  const remind = isToday ? state.habits.filter((h) => !habitPaused(h, state.settings, today) && h.remindAt !== undefined && habitScheduled(h, today) && now.getHours() >= h.remindAt && (h.log[today] ?? 0) < h.target && !(h.perWeek && habitWeek(h, today) >= h.perWeek)) : [];
  const habitsDue = state.habits.filter((h) => habitDue(h, today, today) && !habitPaused(h, state.settings, today));
  const daysTo = (k: string) => Math.round((fromKey(k).getTime() - fromKey(today).getTime()) / 864e5);
  const renewSoon = isToday ? (state.renewals ?? []).filter((r) => daysTo(r.due) <= r.remindDays).sort((a, b) => a.due.localeCompare(b.due)).slice(0, 2) : [];

  const rowProps = (t: Task) => ({
    task: t,
    personName: personName(t),
    onToggle: () => {
      dispatch({ type: 'toggleTask', id: t.id });
      // Close the loop: a done task with a person offers a quick update message.
      if (!t.done && t.personId && state.people.find((p) => p.id === t.personId)?.phone) {
        setLoopTask(t);
        setTimeout(() => setLoopTask((x) => (x?.id === t.id ? undefined : x)), 7000);
      }
    },
    onTomorrow: () => dispatch({ type: 'moveTask', id: t.id, date: t.date >= tomorrow ? addOne(t.date) : tomorrow }),
    onPickDate: () => setDateTask(t),
    onEdit: () => setEditor({ open: true, task: t }),
    onMenu: () => setMenuTask(t),
  });

  const Head = ({ w, list, small }: { w: World; list: Task[]; small?: boolean }) => {
    const done = list.filter((t) => t.done).length;
    const p = list.length ? done / list.length : 0;
    return (
      <View style={{ marginBottom: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row style={{ gap: 6 }}>
            <View style={[s.wdot, { backgroundColor: worlds[w].color }]} />
            <T style={small ? s.tileHs : s.tileH}>{worlds[w].label}</T>
          </Row>
          <T style={s.count}>{list.length ? `${done}/${list.length}` : ''}</T>
        </Row>
        {list.length > 0 && (
          <View style={s.track}><View style={[s.fill, { width: `${p * 100}%`, backgroundColor: worlds[w].color }]} /></View>
        )}
      </View>
    );
  };

  const Big = ({ w }: { w: World }) => {
    const list = byWorld(w);
    return (
      <View style={s.tile}>
        <Pressable onPress={() => setSection(w)} accessibilityRole="button" accessibilityLabel={`פתח ${worlds[w].label}`}>
          <Head w={w} list={list} />
        </Pressable>
        <View style={{ gap: 4 }}>
          {list.length === 0 && <T style={s.empty}>אין כאן משימות. יום נקי.</T>}
          {list.slice(0, 5).map((t) => <TaskRow key={t.id} compact {...rowProps(t)} />)}
          {list.length > 5 && <Pressable onPress={() => setSection(w)}><T style={s.more}>עוד {list.length - 5} ›</T></Pressable>}
          <Pressable onPress={() => setEditor({ open: true, world: w })} accessibilityRole="button" accessibilityLabel={`הוסף משימה ל${worlds[w].label}`}><T style={[s.add, { color: worlds[w].color }]}>+ הוסף</T></Pressable>
        </View>
      </View>
    );
  };

  const Small = ({ w }: { w: World }) => {
    const list = byWorld(w);
    const open = list.filter((t) => !t.done);
    return (
      <Pressable onPress={() => setSection(w)} style={[s.tile, s.small]} accessibilityRole="button" accessibilityLabel={`${worlds[w].label}, ${open.length} פתוחות`}>
        <Head w={w} list={list} small />
        <T style={{ fontSize: 12, color: open[0] ? colors.ink : colors.muted }} numberOfLines={2}>{open[0]?.title ?? (list.length ? 'הכול בוצע' : '+ הוסף')}</T>
      </Pressable>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page}>
        <DayHeader
          now={now}
          title={isToday ? 'היום' : `יום ${hebrewDayLetters[fromKey(selected).getDay()]}׳${weekOf(today).includes(selected) ? '' : ` ${formatDM(selected)}`}`}
          load={load}
          ahead={isToday && dayKey(now) !== today}
          right={f.ai ? <Pressable onPress={() => setDump(true)} style={[s.chip, { backgroundColor: colors.ink, borderColor: colors.ink }]}><T style={[s.chipT, { color: '#fff' }]}>שפיכת מוח</T></Pressable> : undefined}
        />
        <SwipeNav style={s.week} onNext={() => setSelected(addDays(selected, 7))} onPrev={() => setSelected(addDays(selected, -7))}>
          {weekOf(selected).map((k) => {
            const d = fromKey(k);
            const active = k === selected;
            const n = state.tasks.filter((t) => t.date === k && !t.done).length;
            return (
              <Pressable key={k} onPress={() => setSelected(k)} style={[s.day, active && s.dayOn]} accessibilityRole="button" accessibilityLabel={`יום ${hebrewDayLetters[d.getDay()]}, ${d.getDate()}, ${n} משימות`}>
                <T style={[s.dayL, active && { color: 'rgba(255,255,255,.7)' }]}>{hebrewDayLetters[d.getDay()]}</T>
                <T style={[s.dayN, active && { color: '#fff' }, k === today && !active && { color: colors.heat }]}>{d.getDate()}</T>
                <Row style={{ gap: 2, height: 5, justifyContent: 'center' }}>
                  {Array.from({ length: Math.min(3, n) }, (_, i) => (
                    <View key={i} style={[s.dayDot, active && { backgroundColor: '#fff' }, n > 6 && { backgroundColor: '#E5484D' }]} />
                  ))}
                </Row>
              </Pressable>
            );
          })}
        </SwipeNav>
        {!weekOf(today).includes(selected) && (
          <Pressable onPress={() => setSelected(today)} style={{ alignSelf: 'center', marginTop: -4 }} accessibilityRole="button">
            <T style={{ fontSize: 12, color: '#B8501C', fontWeight: '700' }}>{'\u2066'}{formatDM(weekOf(selected)[0])}–{formatDM(weekOf(selected)[6])}{'\u2069'} · חזרה להיום</T>
          </Pressable>
        )}

        {isToday && onMorning && now.getHours() < 14 && (
          <Pressable onPress={onMorning} style={[s.note, { backgroundColor: '#FFF1E0' }]} accessibilityRole="button">
            <T style={{ fontWeight: '800', color: '#8A4B12', fontSize: 13 }}>הבוקר שלך: משפט אחד ודבר אחד</T>
          </Pressable>
        )}
        {isToday && <SeasonStrip onOpen={(k) => setSeasonOpen({ open: true, start: k })} />}
        {isToday && <Clashes />}
        {(examMode || hidden.length > 0 || showAll) && (
          <Pressable onPress={() => setShowAll(!showAll)} style={[s.examBar, season && { backgroundColor: SEASONS[season.kind].tint }]}>
            <T style={{ fontWeight: '800', color: season ? SEASONS[season.kind].color : examMode ? '#D9485F' : '#16794A' }}>{season ? 'מחכה לסוף התקופה' : examMode ? 'מצב שבוע מבחנים' : bizQuietNow(state, nowD) ? 'העסקים במנוחה עד הבוקר' : 'מוסתר'}</T>
            <T style={{ fontSize: 12, color: '#55525a' }}>{showAll ? 'הכול מוצג. נגיעה כדי להסתיר שוב' : hidden.length === 1 ? 'דבר אחד מחכה בצד. נגיעה כדי לראות' : hidden.length ? `${hidden.length} דברים מחכים בצד. נגיעה כדי לראות` : 'רק מה שדחוף ולימודים'}</T>
          </Pressable>
        )}
        {outdoor && (
          <View style={s.rain}>
            <T style={{ fontWeight: '800', color: '#2F6FDB' }}>צפוי גשם בסביבות {String(rain).padStart(2, '0')}:00</T>
            <T style={{ fontSize: 12, color: '#55525a' }}>יש לך סידורים בחוץ היום. כדאי להקדים אותם.</T>
          </View>
        )}

        {(holidays.length > 0 || stuck.length > 0 || remind.length > 0 || renewSoon.length > 0) && (
          <View style={{ gap: 6 }}>
            {holidays.map((h) => (
              <View key={h.name} style={[s.note, { backgroundColor: '#FFF1D0' }]}><T style={{ fontWeight: '700', color: '#8A5A00', fontSize: 13 }}>{h.name}{h.off ? ' · יום חג' : ''}</T></View>
            ))}
            {remind.map((h) => (
              <Pressable key={h.id} onPress={() => dispatch({ type: 'bumpHabit', id: h.id, day: today, delta: 1 })} style={[s.note, { backgroundColor: '#E9F8EF' }]}>
                <T style={{ fontWeight: '700', color: '#1F8A53', fontSize: 13 }}>{h.name}: עוד לא היום</T>
              </Pressable>
            ))}
            {renewSoon.map((r) => (
              <View key={r.id} style={[s.note, { backgroundColor: '#FDECEA' }]}><T style={{ fontWeight: '700', color: '#B42318', fontSize: 13 }}>{r.name}: {daysTo(r.due) < 0 ? 'פג תוקף!' : `פג בעוד ${daysTo(r.due)} ימים`}</T></View>
            ))}
            {stuck.length > 0 && (
              <Pressable onPress={() => setMenuTask(stuck[0])} style={[s.note, { backgroundColor: '#FFF1E6' }]}>
                <T style={{ fontWeight: '800', color: '#C2410C', fontSize: 13 }}>"{stuck[0].title}" נדחתה כבר {stuck[0].postponed} פעמים</T>
                <T style={{ fontSize: 12, color: '#55525a' }}>אולי לפרק, להעביר למישהו, או פשוט לוותר?</T>
              </Pressable>
            )}
          </View>
        )}

        {isToday && <InstallBanner />}
        {isToday && <WeekGoals onPlan={() => setPlanWeek(true)} />}
        {isToday && inboxCount > 0 && onOpenInbox && (
          <Pressable onPress={onOpenInbox} style={[s.note, { backgroundColor: '#EEF2FF' }]} accessibilityRole="button">
            <T style={{ fontWeight: '700', color: '#3730A3', fontSize: 13 }}>{inboxCount === 1 ? 'דבר אחד מחכה' : `${inboxCount} דברים מחכים`} באיסוף</T>
          </Pressable>
        )}

        {f.heatStrip && (
          <View style={s.card}>
            <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <T style={{ fontWeight: '800', fontSize: 13 }}>איך היום נראה</T>
              {nextEvent && <T style={{ fontSize: 11, color: colors.muted }}>הבא: {nextEvent.title} בעוד {evIn < 60 ? `${evIn} דק׳` : `${Math.floor(evIn / 60)}:${String(evIn % 60).padStart(2, '0')} ש׳`}</T>}
            </Row>
            <HeatStrip slots={heat} nowHour={isToday ? now.getHours() : undefined} windows={windows} onWindow={(h) => setQuick({ open: true, hour: h })} />
            {dayEvents.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ transform: [{ scaleX: -1 }], marginTop: 10 }} contentContainerStyle={{ gap: 6 }}>
                {dayEvents.map((e) => (
                  <View key={e.id} style={[s.evChip, { transform: [{ scaleX: -1 }] }]}>
                    <T style={{ color: '#fff', fontSize: 12, fontWeight: '600' }}>{String(e.hour).padStart(2, '0')}:{String(e.minute).padStart(2, '0')} · {e.title}</T>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        )}

        {/* Grid: right column big (work, then personal); left column 3 small */}
        <View style={s.grid}>
          <View style={{ flex: 1.45, gap: 10 }}>
            {atWork === false ? <><Big w="personal" /><Big w="work" /></> : <><Big w="work" /><Big w="personal" /></>}
          </View>
          <View style={{ flex: 1, gap: 10 }}>
            {f.habits && (
              <Pressable onPress={onOpenHabits} style={s.tile} accessibilityRole="button" accessibilityLabel="הרגלים">
                <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                  <Row style={{ gap: 6 }}>
                    <View style={[s.wdot, { backgroundColor: habitColor }]} />
                    <T style={s.tileHs}>הרגלים</T>
                  </Row>
                  <T style={s.count}>
                    {habitsDue.filter((h) => habitOk(h, today)).length}/{habitsDue.length}
                  </T>
                </Row>
                {state.habits.length === 0 ? (
                  <T style={s.add}>+ הרגל ראשון</T>
                ) : (
                  <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, justifyContent: 'space-around' }}>
                    {habitsDue.slice(0, 4).map((h) => (
                      <Ring key={h.id} value={h.log[today] ?? 0} target={h.target} color={habitColor} size={42} label={h.name}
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

        {isToday && (
          <Row style={{ gap: 8 }}>
            <Pressable onPress={() => setShort(true)} style={[s.action, { flex: 1 }]} accessibilityRole="button">
              <T style={{ fontWeight: '800' }}>יש לי {freeMin >= 120 ? 'שעה פנויה' : `${freeMin} דקות`}</T>
              <T style={{ fontSize: 11, color: colors.muted }}>{fits.length ? `${fits.length} משימות נכנסות בזמן הזה` : 'אין משימה קצרה מספיק'}</T>
            </Pressable>
            {onSummary && now.getHours() >= 17 && (
              <Pressable onPress={onSummary} style={[s.action, { flex: 1, backgroundColor: '#2B2457' }]} accessibilityRole="button">
                <T style={{ fontWeight: '800', color: '#fff' }}>{state.summaries.some((x) => x.date === today) ? 'סגרת את היום' : 'לסגור את היום'}</T>
                <T style={{ fontSize: 11, color: 'rgba(255,255,255,.7)' }}>מה הלך, ומה עובר למחר</T>
              </Pressable>
            )}
          </Row>
        )}
        {f.tips !== false && isToday && <TipCard />}
        <View style={{ height: 130 }} />
      </ScrollView>

      {loopTask && (() => {
        const p = state.people.find((x) => x.id === loopTask.personId);
        const url = waFor(p, `היי ${p?.name}, רק מעדכן שסגרתי את זה: ${loopTask.title}`);
        return p && url ? (
          <View style={s.toast}>
            <T style={{ color: '#fff', flex: 1, fontSize: 13 }} numberOfLines={2}>לעדכן את {p.name} שזה בוצע?</T>
            <Pressable onPress={() => { Linking.openURL(url); dispatch({ type: 'touchPerson', id: p.id, date: today }); setLoopTask(undefined); }} style={s.toastBtn}>
              <T style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>לשלוח</T>
            </Pressable>
          </View>
        ) : null;
      })()}
      {/* "Next" bar: the next event when it is close, else the next task. Hidden on short screens (a phone on its side), where it would cover the list. */}
      {winH >= 520 && <View style={s.nextBar}>
        <Pressable style={{ flex: 1 }} onPress={() => next && !(nextEvent && evIn <= 90) && setEditor({ open: true, task: next })}>
          <T style={{ color: '#9b98a2', fontSize: 11 }}>{nextEvent && evIn <= 90 ? `בעוד ${evIn} דק׳` : 'הבא'}</T>
          <T style={{ color: '#fff', fontWeight: '700' }} numberOfLines={1}>{nextEvent && evIn <= 90 ? nextEvent.title : next?.title ?? 'אין משימות פתוחות'}</T>
        </Pressable>
        <Pressable onPress={() => setQuick({ open: true, voice: true })} style={[s.fab, { backgroundColor: '#2a2a31' }]} accessibilityRole="button" accessibilityLabel="הוספה בקול">
          <MicIcon color="#fff" size={18} />
        </Pressable>
      </View>}

      <WeeklyPlan visible={planWeek} onClose={() => setPlanWeek(false)} />
      <QuickAdd visible={quick.open} voice={quick.voice} defaultHour={quick.hour} defaultDate={selected} onClose={() => setQuick({ open: false })}
        onMore={(title) => { const h = quick.hour; setQuick({ open: false }); setEditor({ open: true, title, hour: h }); }} />
      <TaskEditor visible={editor.open} task={editor.task} defaultWorld={editor.world} defaultTitle={editor.title} defaultHour={editor.hour} defaultDate={selected} onClose={() => setEditor({ open: false })} />
      <RoundMenu task={menuTask} onClose={() => setMenuTask(undefined)}
        onEdit={() => { const t = menuTask; setMenuTask(undefined); setEditor({ open: true, task: t }); }}
        onWaiting={() => { const t = menuTask; setMenuTask(undefined); setEditor({ open: true, task: t }); }}
        onPickDate={() => { const t = menuTask; setMenuTask(undefined); setDateTask(t); }}
        onBreakdown={f.ai ? () => { const t = menuTask; setMenuTask(undefined); setBreakTask(t); } : undefined} />
      <BrainDump visible={dump} onClose={() => setDump(false)} />
      <Breakdown task={breakTask} onClose={() => setBreakTask(undefined)} />
      <DatePicker task={dateTask} onClose={() => setDateTask(undefined)} />
      <Sheet visible={short} onClose={() => setShort(false)} title={`מה נכנס ב-${freeMin} דקות?`}>
        <T style={{ color: colors.muted, fontSize: 12 }}>{nextEvent ? `עד ${nextEvent.title} ב-${String(nextEvent.hour).padStart(2, '0')}:${String(nextEvent.minute).padStart(2, '0')}` : 'אין אירוע קרוב היום'}</T>
        {fits.map((t) => <TaskRow key={t.id} {...rowProps(t)} />)}
        {fits.length === 0 && <T style={{ color: colors.muted }}>אין משימה פתוחה קצרה מספיק. אולי זה הזמן לנשום.</T>}
      </Sheet>
      <Sheet visible={!!section} onClose={() => setSection(undefined)} title={section ? worlds[section].label : ''}>
        {section && byWorld(section).map((t) => <TaskRow key={t.id} {...rowProps(t)} />)}
        {section && byWorld(section).length === 0 && <T style={{ color: colors.muted }}>אין משימות ביום הזה</T>}
        {section && <Btn label="+ משימה" onPress={() => { const w = section; setSection(undefined); setEditor({ open: true, world: w }); }} />}
      </Sheet>
      <SeasonSheet visible={seasonOpen.open} start={seasonOpen.start} onClose={() => setSeasonOpen({ open: false })} />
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
  chip: { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: colors.line },
  chipT: { fontSize: 12, fontWeight: '700' },
  week: { flexDirection: 'row-reverse', backgroundColor: '#fff', borderRadius: 18, padding: 5, gap: 2, ...shadow },
  day: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 13, minHeight: 52 },
  dayOn: { backgroundColor: colors.ink },
  dayL: { fontSize: 11, color: colors.muted, textAlign: 'center' },
  dayN: { fontSize: 16, fontWeight: '800', textAlign: 'center' },
  dayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.heat, marginTop: 2 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, ...shadow },
  grid: { flexDirection: 'row-reverse', gap: 10, alignItems: 'flex-start' },
  tile: { backgroundColor: '#fff', borderRadius: 18, padding: 12, ...shadow },
  small: { minHeight: 84 },
  wdot: { width: 9, height: 9, borderRadius: 5 },
  tileH: { fontSize: 16, fontWeight: '800' },
  tileHs: { fontSize: 14, fontWeight: '800' },
  track: { height: 3, borderRadius: 2, backgroundColor: colors.soft, marginTop: 7, overflow: 'hidden', flexDirection: 'row-reverse' },
  fill: { height: 3, borderRadius: 2 },
  count: { fontSize: 11, color: colors.muted, fontWeight: '600' },
  empty: { fontSize: 12, color: colors.muted, paddingVertical: 4 },
  more: { fontSize: 12, color: colors.muted, paddingVertical: 2 },
  add: { fontSize: 13, fontWeight: '700', color: '#55525a', paddingVertical: 6 },
  examBar: { backgroundColor: '#fdecea', borderRadius: 14, padding: 10, gap: 2 },
  rain: { backgroundColor: '#E8F0FD', borderRadius: 14, padding: 10, gap: 2 },
  toast: { position: 'absolute', bottom: 116, left: 12, right: 12, maxWidth: 536, marginHorizontal: 'auto', backgroundColor: '#1F8A53', borderRadius: 16, padding: 12, flexDirection: 'row-reverse', alignItems: 'center', gap: 10, ...shadow },
  toastBtn: { backgroundColor: 'rgba(255,255,255,.2)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  note: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9, gap: 2 },
  action: { backgroundColor: '#fff', borderRadius: 16, padding: 12, gap: 2, ...shadow },
  evChip: { backgroundColor: '#41315c', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  nextBar: { position: 'absolute', bottom: 44, left: 12, right: 12, marginHorizontal: 'auto', width: 'auto', backgroundColor: colors.ink, borderRadius: 20, padding: 10, paddingHorizontal: 16, flexDirection: 'row-reverse', alignItems: 'center', gap: 10, maxWidth: 536, ...shadow },
  fab: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
