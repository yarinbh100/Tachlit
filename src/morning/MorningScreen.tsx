import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Row, T } from '../components/ui';
import { useStore } from '../store/store';
import { useStudy } from '../study/store';
import { useHealth } from '../health/store';
import { useMoney } from '../money/store';
import { weekly } from '../money/forecast';
import { seasonOn } from '../season/season';
import { hebrewDayLetters, formatDM } from '../store/dates';
import { colors, skyFor } from '../theme';
import { buildMorning, hh, lightDayKey } from './morning';

const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const H0 = 6, H1 = 24;
const pos = (h: number) => `${((Math.min(H1, Math.max(H0, h)) - H0) / (H1 - H0)) * 100}%` as const;

/** The first screen of the day: one sentence, the shape of the day, and one thing. */
export function MorningScreen({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, today, dispatch } = useStore();
  const { st: study } = useStudy();
  const { h } = useHealth();
  const { m } = useMoney();
  const now = new Date();
  const sleepHours = h.sleep.find((x) => x.date === today)?.hours ?? h.apple?.[today]?.sleep;
  const w = weekly(m, today, seasonOn(state.settings, today));
  const mo = useMemo(() => buildMorning({ state, study, today, now, sleepHours, sleepGoal: h.sleepGoal, week: w }), [visible, state.tasks, state.events]);
  const [i, setI] = useState(0);
  const [drop, setDrop] = useState<Record<string, boolean>>({});
  const one = mo.picks[i % Math.max(1, mo.picks.length)];
  const sky = skyFor(now.getHours());
  const nowH = now.getHours() + now.getMinutes() / 60;
  const inQuiet = mo.quiet && nowH >= mo.quiet.start && nowH < mo.quiet.end;
  const startAt = mo.quiet ? (inQuiet ? Math.floor(nowH) : mo.quiet.start) : undefined;

  const finish = (start?: boolean) => {
    for (const d of mo.drops) {
      const id = d.kind === 'task' ? d.task.id : d.habit.id;
      if (!drop[id]) continue;
      if (d.kind === 'task') dispatch({ type: 'moveTask', id, date: lightDayKey(state, today) });
      else dispatch({ type: 'patchHabit', id, patch: { freezes: [...(d.habit.freezes ?? []), today] } });
    }
    if (start && one) dispatch({ type: 'updateTask', id: one.task.id, patch: { date: today, hour: startAt ?? Math.floor(nowH), priority: Math.max(1, one.task.priority) as 1 | 2 } });
    dispatch({ type: 'patchSettings', patch: { morningSeen: today } });
    setI(0); setDrop({});
    onClose();
  };

  const d = new Date();
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={() => finish()}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <ScrollView contentContainerStyle={{ paddingBottom: 28, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
          <View style={[s.top, { backgroundColor: sky[0] }]}>
            <View style={[s.fade, { backgroundColor: sky[1] }]} />
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={s.date}>יום {DAY_NAMES[d.getDay()]} · {formatDM(today)}</T>
              <Pressable onPress={() => finish()} hitSlop={12} accessibilityRole="button"><T style={s.date}>לדלג</T></Pressable>
            </Row>
            <T style={s.sentence}>{mo.sentence}</T>
          </View>

          <View style={{ paddingHorizontal: 16, gap: 12, marginTop: -8 }}>
            <View style={s.card}>
              <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <T style={s.muted}>היום שלך</T>
                <T style={s.muted}>מ־{String(H0).padStart(2, '0')}:00 עד חצות</T>
              </Row>
              <View style={s.track}>
                {mo.quiet && <View style={[s.seg, { right: pos(mo.quiet.start), width: `${((mo.quiet.end - mo.quiet.start) / (H1 - H0)) * 100}%`, backgroundColor: '#4FD18B' }]} />}
                {mo.events.map((e) => {
                  const a = e.hour + e.minute / 60, b = a + e.minutes / 60;
                  return <View key={e.id} style={[s.seg, { right: pos(a), width: `${((Math.min(H1, b) - Math.max(H0, a)) / (H1 - H0)) * 100}%`, backgroundColor: e.kind === 'shift' ? '#2F6FDB' : '#141418', opacity: e.kind === 'shift' ? 1 : 0.75 }]} />;
                })}
                <View style={[s.now, { right: pos(nowH) }]} />
              </View>
              <Row style={{ gap: 12, flexWrap: 'wrap', marginTop: 8 }}>
                {mo.quiet && <T style={s.small}>החלון השקט <T style={{ color: '#16794A', fontWeight: '800', fontSize: 12 }}>{hh(mo.quiet.start)} עד {hh(mo.quiet.end)}</T></T>}
                {mo.events.slice(0, 3).map((e) => <T key={e.id} style={s.small}>{String(e.hour).padStart(2, '0')}:{String(e.minute).padStart(2, '0')} {e.title}</T>)}
                {!mo.events.length && !mo.quiet && <T style={s.small}>אין אירועים ביומן היום</T>}
              </Row>
            </View>

            {one ? (
              <View style={s.one}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T style={{ color: '#9fe3bf', fontSize: 12, fontWeight: '600' }}>הדבר האחד של היום</T>
                  {mo.picks.length > 1 && (
                    <Pressable onPress={() => setI(i + 1)} style={s.swap} accessibilityRole="button" accessibilityLabel="משהו אחר">
                      <T style={{ color: '#fff', fontSize: 12 }}>משהו אחר ({(i % mo.picks.length) + 1}/{mo.picks.length})</T>
                    </Pressable>
                  )}
                </Row>
                <T style={{ color: '#fff', fontSize: 22, fontWeight: '800', lineHeight: 28 }}>{one.task.title}{one.task.minutes ? `, ${one.task.minutes} דק׳` : ''}</T>
                <T style={{ color: '#c9c7cf', fontSize: 13, lineHeight: 19 }}>{one.why}</T>
                <Pressable onPress={() => finish(true)} style={s.go} accessibilityRole="button">
                  <T style={{ color: '#0b2a19', fontWeight: '800', fontSize: 16, textAlign: 'center' }}>{startAt === undefined || inQuiet ? 'להתחיל עכשיו' : `להתחיל ב־${hh(startAt)}`}</T>
                </Pressable>
              </View>
            ) : (
              <View style={s.one}>
                <T style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>אין משהו פתוח להיום</T>
                <T style={{ color: '#c9c7cf', fontSize: 13 }}>יום נקי. אם עולה משהו, זורקים אותו לאיסוף.</T>
                <Pressable onPress={() => finish()} style={s.go}><T style={{ color: '#0b2a19', fontWeight: '800', fontSize: 16, textAlign: 'center' }}>יאללה</T></Pressable>
              </View>
            )}

            <Row style={{ gap: 8 }}>
              <Metric l="שינה" v={mo.sleep ? `${Math.floor(mo.sleep.hours)}:${String(Math.round((mo.sleep.hours % 1) * 60)).padStart(2, '0')}` : '—'}
                n={mo.sleep ? (mo.sleep.hours < mo.sleep.goal ? `${Math.round((mo.sleep.goal - mo.sleep.hours) * 60)} דק׳ מתחת ליעד` : 'עמדת ביעד') : 'לא נרשם הלילה'}
                c={mo.sleep && mo.sleep.hours < mo.sleep.goal ? '#B4501E' : '#16794A'} />
              <Metric l={`עד ${w.daysLeft <= 1 ? 'הערב' : 'שבת'}`} v={mo.money ? (mo.money.over ? 'מעל התקרה' : `${Math.round(mo.money.perDay)} ₪ ליום`) : '—'}
                n={mo.money ? (mo.money.over ? `${Math.round(-mo.money.left)} ₪ מעל` : 'בתוך התקרה') : 'אין עוד תקרה'} c={mo.money?.over ? '#B4501E' : '#16794A'} />
              <Metric l={mo.exam ? mo.exam.name : 'מבחנים'} v={mo.exam ? (mo.exam.days === 0 ? 'היום' : mo.exam.days === 1 ? 'מחר' : `עוד ${mo.exam.days} ימים`) : '—'}
                n={mo.exam ? `${mo.exam.ready}% מוכנות` : 'אין בשלושה שבועות'} c={colors.muted} />
            </Row>

            {mo.drops.length > 0 && (
              <View style={s.card}>
                <T style={{ fontWeight: '800', fontSize: 13, marginBottom: 4 }}>היום מותר לוותר על</T>
                {mo.drops.map((x) => {
                  const id = x.kind === 'task' ? x.task.id : x.habit.id;
                  const on = !!drop[id];
                  return (
                    <Pressable key={id} onPress={() => setDrop({ ...drop, [id]: !on })} style={s.drop} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                      <View style={[s.dot, on && { backgroundColor: '#4FD18B' }]} />
                      <View style={{ flex: 1 }}>
                        <T style={{ fontSize: 14, textDecorationLine: on ? 'line-through' : 'none' }}>{x.kind === 'task' ? x.task.title : x.habit.name}</T>
                        <T style={{ fontSize: 12, color: colors.muted }}>{x.alt}</T>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Metric({ l, v, n, c }: { l: string; v: string; n: string; c: string }) {
  return (
    <View style={[s.card, { flex: 1, padding: 10, gap: 2 }]}>
      <T style={{ fontSize: 11, color: colors.muted }} numberOfLines={1}>{l}</T>
      <T style={{ fontSize: 16, fontWeight: '800' }} numberOfLines={1}>{v}</T>
      <T style={{ fontSize: 11, color: c }} numberOfLines={2}>{n}</T>
    </View>
  );
}

const s = StyleSheet.create({
  top: { paddingTop: 26, paddingHorizontal: 22, paddingBottom: 30, gap: 10, overflow: 'hidden' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%', opacity: 0.6 },
  date: { fontSize: 13, fontWeight: '600', color: 'rgba(20,20,24,.75)' },
  sentence: { fontSize: 25, fontWeight: '800', lineHeight: 32, color: '#1d1410' },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14 },
  muted: { fontSize: 12, color: colors.muted },
  small: { fontSize: 12, color: '#4a4752' },
  track: { height: 30, borderRadius: 9, backgroundColor: colors.soft, overflow: 'hidden' },
  seg: { position: 'absolute', top: 0, bottom: 0 },
  now: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: '#E8743B' },
  one: { backgroundColor: '#141418', borderRadius: 22, padding: 16, gap: 8 },
  swap: { backgroundColor: '#2a2a31', borderRadius: 999, paddingHorizontal: 12, minHeight: 32, justifyContent: 'center' },
  go: { backgroundColor: '#4FD18B', borderRadius: 14, minHeight: 48, justifyContent: 'center', marginTop: 4 },
  drop: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, minHeight: 48 },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: '#4FD18B' },
});
