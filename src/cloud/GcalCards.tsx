import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Row, T } from '../components/ui';
import { useStore } from '../store/store';
import { addDays, formatDM } from '../store/dates';
import { freeWindows, heatByHour } from '../store/logic';
import type { CalEvent, Task } from '../store/types';
import { colors, shadow, World, worlds } from '../theme';
import { disconnect, finishConnect, gcalConnected, listCalendars, pullEvents, pushTasks, startConnect } from './gcal';

// ---- sync status, shared by the background sync and the settings card ----
type Status = { busy: boolean; error?: string; connected?: boolean };
let status: Status = { busy: false };
const subs = new Set<() => void>();
const setStatus = (p: Partial<Status>) => { status = { ...status, ...p }; subs.forEach((f) => f()); };
function useStatus() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return status;
}
let kick: (() => void) | undefined;
export const syncNow = () => kick?.();

const guessWorld = (name: string, primary?: boolean): World => (/(עבודה|work|משמרות|ראלף|ralph|factory)/i.test(name) ? 'work' : /(אוניברס|לימוד|מכלל|קורס|study|uni)/i.test(name) ? 'study' : primary ? 'personal' : 'personal');

/** Runs in the background: finishes a connect, then syncs on open, every 15 minutes, and when the app comes back. */
export function GcalSync() {
  const { state, today, ready, dispatch } = useStore();
  const ref = useRef(state);
  ref.current = state;
  const running = useRef(false);

  const run = async () => {
    if (running.current) return;
    running.current = true;
    setStatus({ busy: true, error: undefined });
    try {
      const back = await finishConnect();
      if (back === 'denied') setStatus({ error: 'לא אישרת גישה ליומן ב־Google' });
      else if (back === 'error') setStatus({ error: 'החיבור לא הצליח. אפשר לנסות שוב' });
      const ok = await gcalConnected();
      setStatus({ connected: ok });
      if (!ok) return;
      let g = ref.current.settings.gcal;
      if (back === 'ok' || !g?.calendars.length) {
        const cals = await listCalendars();
        const primary = cals.find((c) => c.primary);
        g = { ...g, calendars: cals.map((c) => ({ id: c.id, name: c.name, color: c.color, world: guessWorld(c.name, c.primary), on: c.primary || !/(holiday|חגים|birthdays|ימי הולדת|week numbers)/i.test(c.id + c.name) })), writeTo: g?.writeTo ?? primary?.id ?? 'primary' };
      }
      const events = await pullEvents(g.calendars.filter((c) => c.on), today);
      const pushed = g.writeTo ? await pushTasks(ref.current, today, g.writeTo, g.pushed ?? {}) : g.pushed;
      dispatch({ type: 'replaceGcal', from: addDays(today, -1), events, patch: { gcal: { ...g, pushed, lastSync: Date.now() } } });
    } catch (e) {
      const msg = String((e as Error).message || e);
      setStatus({ error: /not connected/.test(msg) ? 'החיבור ל־Google פג. צריך לחבר שוב' : 'הסנכרון נכשל. ננסה שוב בעוד רבע שעה', connected: await gcalConnected() });
    } finally {
      running.current = false;
      setStatus({ busy: false });
    }
  };
  kick = run;

  useEffect(() => {
    if (!ready || typeof document === 'undefined') return;
    run();
    const i = setInterval(run, 15 * 60e3);
    const v = () => { if (document.visibilityState === 'visible') run(); };
    document.addEventListener('visibilitychange', v);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', v); };
  }, [ready]);

  // A timed task changed: send it within a few seconds.
  const sig = state.tasks.filter((t) => t.hour != null).map((t) => `${t.id}${t.title}${t.date}${t.hour}${t.minutes}${t.done}`).join('|');
  const first = useRef(true);
  useEffect(() => {
    if (!ready) return;
    if (first.current) { first.current = false; return; }
    if (!status.connected) return;
    const id = setTimeout(run, 4000);
    return () => clearTimeout(id);
  }, [sig, ready]);
  return null;
}

/** Settings card: connect, pick calendars and their section, where tasks go. */
export function GcalSettings() {
  const { state, dispatch } = useStore();
  const st = useStatus();
  const g = state.settings.gcal;
  const [busy, setBusy] = useState(false);
  useEffect(() => { gcalConnected().then((c) => setStatus({ connected: c })); }, []);
  const set = (patch: Partial<NonNullable<typeof g>>) => g && dispatch({ type: 'patchSettings', patch: { gcal: { ...g, ...patch } } });
  const order: World[] = ['work', 'personal', 'study', 'dev'];

  if (!st.connected)
    return (
      <View style={s.card}>
        <T style={s.h}>יומן Google</T>
        <T style={s.body}>כל מה שב־Google נכנס לבד, וכל משימה שקבעת לה שעה מופיעה גם שם. האירועים עוברים ישר בין הטלפון ל־Google. אצלנו בשרת לא נשמר שום אירוע.</T>
        {st.error && <T style={[s.body, { color: '#B42318' }]}>{st.error}</T>}
        <Pressable disabled={busy} onPress={async () => { setBusy(true); try { await startConnect(); } catch { setStatus({ error: 'אין חיבור לשרת כרגע' }); setBusy(false); } }} style={s.connect} accessibilityRole="button">
          <T style={{ fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{busy ? 'עוברים ל־Google…' : 'לחבר את יומן Google'}</T>
        </Pressable>
      </View>
    );

  return (
    <View style={s.card}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={s.h}>יומן Google</T>
        <T style={[s.small, { color: st.error ? '#B42318' : '#16794A' }]}>{st.busy ? 'מסנכרן…' : st.error ? st.error : g?.lastSync ? `מסונכרן ${ago(g.lastSync)}` : 'מחובר'}</T>
      </Row>
      {(g?.calendars ?? []).map((c) => (
        <View key={c.id} style={{ gap: 6, paddingVertical: 6, borderTopWidth: 1, borderTopColor: colors.line }}>
          <Pressable onPress={() => set({ calendars: g!.calendars.map((x) => (x.id === c.id ? { ...x, on: !x.on } : x)) })} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, minHeight: 36 }} accessibilityRole="checkbox" accessibilityState={{ checked: c.on }}>
            <View style={[s.box, c.on && { backgroundColor: c.color ?? colors.ink, borderColor: c.color ?? colors.ink }]} />
            <T style={{ flex: 1, fontSize: 14, color: c.on ? colors.ink : colors.muted }} numberOfLines={1}>{c.name}</T>
          </Pressable>
          {c.on && (
            <Row style={{ gap: 6, flexWrap: 'wrap' }}>
              {order.map((w) => (
                <Pressable key={w} onPress={() => set({ calendars: g!.calendars.map((x) => (x.id === c.id ? { ...x, world: w } : x)) })} style={[s.pill, c.world === w && { backgroundColor: worlds[w].color, borderColor: worlds[w].color }]}>
                  <T style={{ fontSize: 12, color: c.world === w ? '#fff' : colors.ink }}>{worlds[w].label}</T>
                </Pressable>
              ))}
            </Row>
          )}
        </View>
      ))}
      <T style={[s.h, { marginTop: 6 }]}>משימות עם שעה נכתבות ל־</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {(g?.calendars ?? []).filter((c) => c.on).map((c) => (
          <Pressable key={c.id} onPress={() => set({ writeTo: c.id })} style={[s.pill, g?.writeTo === c.id && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
            <T style={{ fontSize: 12, color: g?.writeTo === c.id ? '#fff' : colors.ink }}>{c.name}</T>
          </Pressable>
        ))}
        <Pressable onPress={() => set({ writeTo: undefined })} style={[s.pill, !g?.writeTo && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
          <T style={{ fontSize: 12, color: !g?.writeTo ? '#fff' : colors.ink }}>לא לכתוב</T>
        </Pressable>
      </Row>
      <T style={s.small}>אירוע עם "משמרת" בשם נכנס כמשמרת, ומצב משמרות יודע להציע את עצמו.</T>
      <Row style={{ gap: 8, marginTop: 6 }}>
        <Pressable onPress={syncNow} style={[s.connect, { flex: 1 }]}><T style={{ fontWeight: '700', textAlign: 'center' }}>לסנכרן עכשיו</T></Pressable>
        <Pressable onPress={async () => { await disconnect(); dispatch({ type: 'replaceGcal', from: '9999-12-31', events: [], patch: { gcal: undefined } }); setStatus({ connected: false, error: undefined }); }} style={[s.connect, { flex: 1 }]}>
          <T style={{ color: '#B42318', textAlign: 'center' }}>לנתק</T>
        </Pressable>
      </Row>
    </View>
  );
}

const ago = (t: number) => { const m = Math.round((Date.now() - t) / 60e3); return m < 1 ? 'עכשיו' : m < 60 ? `לפני ${m} דק׳` : `לפני ${Math.round(m / 60)} ש׳`; };

// ---- clashes: a timed task that lands inside a shift ----
const endH = (e: CalEvent) => e.hour + (e.minute + e.minutes) / 60;
type Clash = { task: Task; shift: CalEvent; later?: number; nextDay: string };

export function findClashes(tasks: Task[], events: CalEvent[], today: string): Clash[] {
  const out: Clash[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(today, i);
    const shifts = events.filter((e) => e.kind === 'shift' && e.date === day);
    if (!shifts.length) continue;
    for (const t of tasks.filter((x) => !x.done && x.date === day && x.hour != null)) {
      const a = t.hour!, b = a + Math.max(15, t.minutes) / 60;
      const sh = shifts.find((e) => a < endH(e) && b > e.hour + e.minute / 60);
      if (!sh) continue;
      const dayTasks = tasks.filter((x) => x.date === day && x.id !== t.id);
      const heat = heatByHour(dayTasks, events.filter((e) => e.date === day));
      const later = freeWindows(heat, Math.ceil(endH(sh))).find((w) => w.end - w.start >= Math.max(1, t.minutes / 60))?.start;
      out.push({ task: t, shift: sh, later, nextDay: addDays(day, 1) });
    }
  }
  return out;
}

/** Home screen card: offer the next free slot after the shift, or the next morning. */
export function Clashes() {
  const { state, today, dispatch } = useStore();
  const list = findClashes(state.tasks, state.events, today).slice(0, 2);
  if (!list.length) return null;
  const hh = (h: number) => `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 ? String(Math.round((h % 1) * 60)).padStart(2, '0') : '00'}`;
  return (
    <View style={{ gap: 8 }}>
      {list.map((c) => (
        <View key={c.task.id} style={s.clash}>
          <T style={{ color: '#F7B267', fontSize: 12 }}>התנגשות</T>
          <T style={{ color: '#fff', fontSize: 14, lineHeight: 20 }}>"{c.task.title}" ב־{hh(c.task.hour!)}{c.task.date !== today ? ` (${formatDM(c.task.date)})` : ''} נופל באמצע {c.shift.title}.</T>
          <Row style={{ gap: 8 }}>
            {c.later !== undefined && (
              <Pressable onPress={() => dispatch({ type: 'updateTask', id: c.task.id, patch: { hour: c.later } })} style={[s.cbtn, { backgroundColor: '#4FD18B' }]} accessibilityRole="button">
                <T style={{ color: '#0b2a19', fontWeight: '800', textAlign: 'center' }}>להזיז ל־{hh(c.later)}</T>
              </Pressable>
            )}
            <Pressable onPress={() => dispatch({ type: 'updateTask', id: c.task.id, patch: { date: c.nextDay, hour: 8, postponed: c.task.postponed + 1 } })} style={[s.cbtn, { backgroundColor: '#2a2a31' }]} accessibilityRole="button">
              <T style={{ color: '#fff', textAlign: 'center' }}>{c.nextDay === addDays(today, 1) ? 'למחר' : formatDM(c.nextDay)} 08:00</T>
            </Pressable>
          </Row>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 16, gap: 6, ...shadow },
  h: { fontWeight: '800', fontSize: 15 },
  body: { fontSize: 13, color: '#4a4752', lineHeight: 19 },
  small: { fontSize: 12, color: colors.muted },
  connect: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, minHeight: 46, justifyContent: 'center', backgroundColor: '#fff' },
  box: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, borderColor: colors.line },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.line },
  clash: { backgroundColor: '#141418', borderRadius: 18, padding: 14, gap: 8 },
  cbtn: { flex: 1, minHeight: 42, borderRadius: 12, justifyContent: 'center' },
});
