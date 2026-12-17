import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { useFonts } from 'expo-font';
import { FrankRuhlLibre_900Black } from '@expo-google-fonts/frank-ruhl-libre/900Black';
import { FrankRuhlLibre_700Bold } from '@expo-google-fonts/frank-ruhl-libre/700Bold';
import { Assistant_600SemiBold } from '@expo-google-fonts/assistant/600SemiBold';
import { Assistant_700Bold } from '@expo-google-fonts/assistant/700Bold';
import { DrawingMark } from '../components/DayHeader';
import { BRAND_GREEN } from '../components/Logo';
import { Sheet } from '../components/Sheet';
import { Btn, Row, T } from '../components/ui';
import { dayKey, hebrewDayLetters } from '../store/dates';
import { useStore } from '../store/store';
import { shadow } from '../theme';
import { type Geo, useHealth } from './store';
import {
  CLOCK_SHORTCUT, DEFAULT_WAKE, bedtimeFor, clockUrl, dayRoute, driveMinutes, findPlace, firstLeave, hm, nextWake, placeKey, planDate, wazeUrl, type Leg,
} from './wake';

const INK = '#141418';
const MUT = '#7E7B84';
const web = Platform.OS === 'web';
const serif = (w: '900' | '700') => ({ fontFamily: w === '900' ? 'FrankRuhlLibre_900Black' : 'FrankRuhlLibre_700Bold', fontWeight: web ? w : undefined });
const sans = (w: '600' | '700') => ({ fontFamily: w === '600' ? 'Assistant_600SemiBold' : 'Assistant_700Bold', fontWeight: web ? w : undefined });
const mins = (d: Date) => d.getHours() * 60 + d.getMinutes();
const left = (m: number) => `${Math.floor(Math.max(0, m) / 60)}:${String(Math.max(0, Math.round(m)) % 60).padStart(2, '0')}`;

function useNow(ms = 20e3) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), ms); return () => clearInterval(i); }, [ms]);
  return now;
}

/** Top of the sleep screen: the night, the alarm, and the way out tomorrow. */
export function WakeSec() {
  useFonts({ FrankRuhlLibre_900Black, FrankRuhlLibre_700Bold, Assistant_600SemiBold, Assistant_700Bold });
  const { h, hd } = useHealth();
  const { state } = useStore();
  const now = useNow();
  const w = h.wake ?? DEFAULT_WAKE;
  const [edit, setEdit] = useState(false);
  const [route, setRoute] = useState(false);
  const [clock, setClock] = useState(false);

  const todayLegs = dayRoute(state, h, planDate(now, true));
  // Morning: a stop with a time today starts within the next 4 hours (and it's not the middle of the night).
  const nextStart = todayLegs.map((l) => (l.stop === 'home' ? undefined : l.stop.start)).find((x) => x != null && x > mins(now));
  const morning = now.getHours() >= 4 && nextStart != null && nextStart - mins(now) <= 240;
  const wakeAt = nextWake(w, now);
  // In the evening, plan for the morning the alarm rings (after midnight that is already today).
  const date = morning ? planDate(now, true) : wakeAt ? dayKey(wakeAt) : now.getHours() < 5 ? dayKey(now) : planDate(now, false);
  const legs = morning ? todayLegs : dayRoute(state, h, date);
  const leave = firstLeave(legs);
  const isToday = date === dayKey(now);
  useEstimates(morning ? legs : [...todayLegs, ...legs]);

  const bed = wakeAt ? bedtimeFor(wakeAt, h.sleepGoal) : undefined;
  let ring: { label: string; big: string; sub: string; p: number };
  if (morning && leave != null) {
    const to = leave - mins(now);
    const from = w.hour * 60 + w.minute;
    ring = { label: to > 0 ? 'יוצאים בעוד' : 'הזמן לצאת', big: left(to), sub: `מגיעים ב-${hm(legs[0].arrive ?? leave)}`, p: 1 - Math.min(1, Math.max(0, to / Math.max(30, leave - from))) };
  } else if (bed) {
    const to = (bed.getTime() - now.getTime()) / 60e3;
    ring = to > 12 * 60
      ? { label: 'השכמה הבאה', big: hm(w.hour * 60 + w.minute), sub: dayWord(wakeAt!, now), p: 0 }
      : to > 0
      ? { label: 'ללכת לישון בעוד', big: left(to), sub: `ב-${hm(mins(bed))} · ${h.sleepGoal} שעות`, p: 1 - Math.min(1, to / 360) }
      : { label: 'עד ההשכמה', big: left((wakeAt!.getTime() - now.getTime()) / 60e3), sub: `השכמה ב-${hm(w.hour * 60 + w.minute)}`, p: 1 };
  } else ring = { label: 'השכמה', big: '--:--', sub: 'עוד לא כוונה', p: 0 };

  const save = (next: typeof w) => hd({ type: 'set', patch: { wake: next } });
  const toClock = (next = w) => {
    save({ ...next, sentAt: hm(next.hour * 60 + next.minute) });
    if (!next.clockLinked) { setClock(true); return; }
    Linking.openURL(clockUrl(next)).catch(() => setClock(true));
  };

  return (
    <View style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <T style={[{ fontSize: 36, lineHeight: 42 }, serif('900')]}>{morning ? 'בוקר' : 'שינה'}</T>
          <T style={[{ fontSize: 13, color: MUT }, sans('600')]}>{morning ? `היום${leave != null ? ` · יוצאים ב-${hm(leave)}` : ''}` : wakeAt ? `השכמה ${dayWord(wakeAt, now)} ב-${hm(w.hour * 60 + w.minute)}` : 'הלילה'}</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 4 }} accessibilityLabel="Tachlit">
          <DrawingMark size={26} kick={0} />
          <T style={{ fontSize: 19, fontWeight: '800', letterSpacing: -0.3, color: INK }}>Tachlit</T>
        </View>
      </Row>

      <View style={{ alignItems: 'center', marginVertical: 4 }}>
        <ProgressRing size={190} width={11} p={ring.p}>
          <T style={[{ fontSize: 13, color: MUT, textAlign: 'center' }, sans('600')]}>{ring.label}</T>
          <T style={[{ fontSize: 46, lineHeight: 54, textAlign: 'center', fontVariant: ['tabular-nums'] }, serif('700')]}>{ring.big}</T>
          <T style={[{ fontSize: 13, color: MUT, textAlign: 'center' }, sans('600')]}>{ring.sub}</T>
        </ProgressRing>
      </View>

      {!morning && (
        <Pressable onPress={() => setEdit(true)} style={st.glass} accessibilityRole="button" accessibilityLabel="לשנות את שעת ההשכמה">
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <T style={[{ fontSize: 13, color: MUT }, sans('600')]}>השכמה</T>
              <T style={[{ fontSize: 44, lineHeight: 52, fontVariant: ['tabular-nums'], opacity: w.on ? 1 : 0.35 }, serif('700')]}>{hm(w.hour * 60 + w.minute)}</T>
            </View>
            <Toggle on={w.on} onPress={() => save({ ...w, on: !w.on })} />
          </Row>
          <Row style={{ gap: 4, marginTop: 8 }}>
            {hebrewDayLetters.map((d, i) => <View key={d} style={[st.day, w.days.includes(i) && w.on && st.dayOn]}><T style={[st.dayT, w.days.includes(i) && w.on && { color: '#fff' }]}>{d}</T></View>)}
          </Row>
          {w.on && <T style={[{ fontSize: 12.5, color: MUT, marginTop: 8 }, sans('600')]}>
            {w.clockLinked ? (w.sentAt === hm(w.hour * 60 + w.minute) ? 'מכוון בשעון של אייפון' : 'השעה השתנתה. לגעת כדי לעדכן בשעון של אייפון') : 'כדי שיצלצל גם כשהטלפון נעול, מחברים פעם אחת לשעון של אייפון'}
          </T>}
        </Pressable>
      )}

      <RouteCard legs={legs} morning={morning} today={isToday} onOpen={() => setRoute(true)} />

      <AlarmSheet visible={edit} w={w} leave={!morning ? leave : undefined} today={isToday} onClose={() => setEdit(false)} onSave={(n) => { setEdit(false); toClock({ ...n, on: true }); }} />
      <RouteSheet visible={route} legs={legs} today={isToday} onClose={() => setRoute(false)} />
      <ClockSetup visible={clock} onClose={() => setClock(false)} onDone={() => { const n = { ...w, clockLinked: true }; save(n); setClock(false); Linking.openURL(clockUrl(n)).catch(() => {}); }} />
    </View>
  );
}

const dayWord = (d: Date, now: Date) => {
  const a = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const n = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - a) / 864e5);
  return n === 0 ? (d.getHours() < 12 ? 'הבוקר' : 'היום') : n === 1 ? 'מחר' : `ביום ${['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'][d.getDay()]}`;
};

/** Finds missing places and driving times in the background, one at a time (the free services ask for that). */
function useEstimates(legs: Leg[]) {
  const { h, hd } = useHealth();
  const busy = useRef(false);
  const tried = useRef(new Set<string>());
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (busy.current) return;
    const place = legs.map((l) => l.stop).find((s) => s !== 'home' && h.geo?.[placeKey(s.place)] === undefined && !tried.current.has(placeKey(s.place)));
    const leg = legs.find((l) => l.from && l.to && l.key && l.min == null && !tried.current.has(l.key));
    if (!place && !leg) return;
    busy.current = true;
    const job = place && place !== 'home'
      ? (tried.current.add(placeKey(place.place)), findPlace(place.place, h.home).then((g) => hd({ type: 'geo', key: placeKey(place.place), g })))
      : (tried.current.add(leg!.key!), driveMinutes(leg!.from!, leg!.to!).then((min) => hd({ type: 'drive', key: leg!.key!, min })));
    job.catch(() => {}).finally(() => setTimeout(() => { busy.current = false; setTick((x) => x + 1); }, 1100));
  }, [legs.map((l) => `${l.key}:${l.min}`).join('|'), h.home, h.geo, tick]);
}

function RouteCard({ legs, morning, today, onOpen }: { legs: Leg[]; morning: boolean; today: boolean; onOpen: () => void }) {
  const { h, hd } = useHealth();
  const [finding, setFinding] = useState(false);
  const stops = legs.filter((l) => l.stop !== 'home').length;
  const leave = firstLeave(legs);
  const head = morning ? 'הדרך של היום' : today ? 'הדרך של הבוקר' : 'הדרך של מחר';
  if (!h.home) {
    return (
      <View style={st.glass}>
        <T style={[{ fontSize: 16 }, sans('700')]}>{head}</T>
        <T style={[{ fontSize: 13, color: MUT, marginVertical: 6 }, sans('600')]}>שומרים פעם אחת איפה הבית, ואז לכל משימה או אירוע עם מקום יופיע מתי לצאת ואיך להגיע.</T>
        <Btn label={finding ? 'מחפש את המיקום...' : 'לשמור את הבית מהמיקום שלי'} onPress={() => saveHome(setFinding, (g) => hd({ type: 'set', patch: { home: g } }))} />
        <T style={[{ fontSize: 11.5, color: MUT, marginTop: 6 }, sans('600')]}>כדאי ללחוץ כשאתה בבית. המיקום נשמר רק בטלפון.</T>
      </View>
    );
  }
  if (!stops) {
    return (
      <View style={st.glass}>
        <T style={[{ fontSize: 16 }, sans('700')]}>{head}</T>
        <T style={[{ fontSize: 13, color: MUT, marginTop: 4 }, sans('600')]}>{morning || today ? 'אין היום' : 'אין מחר'} משימות או אירועים עם מקום. כשתוסיף מקום ("משמרת בגלילות", "לאסוף חבילה בדואר"), הדרך תופיע כאן.</T>
      </View>
    );
  }
  return (
    <Pressable onPress={onOpen} style={[st.glass, { padding: 0, overflow: 'hidden' }]} accessibilityRole="button" accessibilityLabel={`${head}, לפתוח מפה`}>
      <MiniMap legs={legs} home={h.home} height={120} />
      <Row style={{ justifyContent: 'space-between', padding: 14 }}>
        <View style={{ flex: 1 }}>
          <T style={[{ fontSize: 13, color: MUT }, sans('600')]}>{head}</T>
          <T style={[{ fontSize: 16 }, sans('700')]}>{leave != null ? `יוצאים ב-${hm(leave)}${legs[0].min ? ` · ${legs[0].min} דק׳` : ''}` : 'מחשב זמני נסיעה...'}</T>
        </View>
        <View style={st.chip}><T style={[{ fontSize: 12.5 }, sans('700')]}>{stops === 1 ? 'עצירה אחת' : `${stops} עצירות`}</T></View>
      </Row>
    </Pressable>
  );
}

function saveHome(setBusy: (b: boolean) => void, done: (g: Geo) => void) {
  const geo = web && typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
  if (!geo) return;
  setBusy(true);
  geo.getCurrentPosition((p) => { setBusy(false); done({ lat: p.coords.latitude, lon: p.coords.longitude }); }, () => setBusy(false), { enableHighAccuracy: true, timeout: 15000 });
}

function RouteSheet({ visible, legs, today, onClose }: { visible: boolean; legs: Leg[]; today: boolean; onClose: () => void }) {
  const { h, hd } = useHealth();
  const total = legs.reduce((a, l) => a + (l.min ?? 0), 0);
  const first = legs.find((l) => l.stop !== 'home');
  const open = (l: Leg) => { const s = l.stop === 'home' ? undefined : l.stop; Linking.openURL(wazeUrl(s ? l.to : h.home, s?.place ?? 'בית')).catch(() => {}); };
  return (
    <Sheet visible={visible} onClose={onClose} title={today ? 'הדרך של היום' : 'הדרך של מחר'}>
      <T style={[{ fontSize: 13, color: MUT, marginTop: -6 }, sans('600')]}>{total ? `בערך ${total} דקות נסיעה, עם מרווח לפקקים` : 'מחשב זמני נסיעה...'}</T>
      <View style={[st.glass, { padding: 0, overflow: 'hidden' }]}><MiniMap legs={legs} home={h.home} height={170} labels /></View>
      {legs.map((l, i) => {
        const s = l.stop === 'home' ? undefined : l.stop;
        return (
          <Row key={i} style={{ gap: 10, paddingVertical: 6 }}>
            <View style={[st.dot, i === 0 && { backgroundColor: BRAND_GREEN }]} />
            <T style={[{ width: 54, fontSize: 19, fontVariant: ['tabular-nums'] }, serif('700')]}>{s?.start != null ? hm(s.start) : l.arrive != null ? hm(l.arrive) : '--:--'}</T>
            <View style={{ flex: 1 }}>
              <T style={[{ fontSize: 15 }, sans('700')]} numberOfLines={1}>{s ? s.title : 'חוזרים הביתה'}</T>
              <T style={[{ fontSize: 12.5, color: MUT }, sans('600')]} numberOfLines={1}>
                {s?.place ? `${s.place} · ` : ''}{l.to === null ? 'לא מצאתי את המקום' : l.min != null ? `${l.min} דק׳${l.leave != null ? ` · לצאת ב-${hm(l.leave)}` : ''}` : 'מחשב...'}
              </T>
            </View>
            {l.key && l.min != null && (
              <Row style={{ gap: 2 }}>
                <Pressable onPress={() => hd({ type: 'drive', key: l.key!, min: l.min! + 5, hand: true })} style={st.step} accessibilityLabel="עוד 5 דקות"><T style={st.stepT}>+</T></Pressable>
                <Pressable onPress={() => hd({ type: 'drive', key: l.key!, min: Math.max(5, l.min! - 5), hand: true })} style={st.step} accessibilityLabel="5 דקות פחות"><T style={st.stepT}>−</T></Pressable>
              </Row>
            )}
            <Pressable onPress={() => open(l)} style={st.waze} accessibilityLabel="לנווט בווייז"><T style={[{ fontSize: 12.5, color: '#0B2230' }, sans('700')]}>ווייז</T></Pressable>
          </Row>
        );
      })}
      {first && <Pressable onPress={() => open(first)} style={[st.waze, { height: 50, borderRadius: 25 }]}><T style={[{ fontSize: 16, color: '#0B2230' }, sans('700')]}>לנסוע בווייז</T></Pressable>}
      <T style={[{ fontSize: 11.5, color: MUT }, sans('600')]}>זמני הנסיעה הם הערכה לפי הכביש ועוד רבע לפקקים, לא פקקים חיים. אם אתה יודע שלוקח יותר, ה-+ ו-− נזכרים בזה. ההתראה "עוד 10 דקות יוצאים" נשלחת לפי השעה כאן.</T>
    </Sheet>
  );
}

/** A clean drawing of the day's points, home in green, without map tiles. */
function MiniMap({ legs, home, height, labels }: { legs: Leg[]; home?: Geo; height: number; labels?: boolean }) {
  const [wd, setW] = useState(340);
  const pts = useMemo(() => {
    const list: { g: Geo; t: string; home?: boolean }[] = home ? [{ g: home, t: 'בית', home: true }] : [];
    for (const l of legs) if (l.stop !== 'home' && l.to) list.push({ g: l.to, t: l.stop.title });
    return list;
  }, [legs, home]);
  const pad = 30;
  const lat0 = pts[0]?.g.lat ?? 32;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = pts.map((p) => p.g.lon * k), ys = pts.map((p) => -p.g.lat);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // A drawing, not a map: each axis may stretch up to 3 times the other so the points spread out.
  let sx = (wd - pad * 2) / Math.max(1e-4, x1 - x0), sy = (height - pad * 2) / Math.max(1e-4, y1 - y0);
  sx = Math.min(sx, sy * 3); sy = Math.min(sy, sx * 3);
  const P = pts.map((p, i) => ({ ...p, x: wd / 2 + (xs[i] - (x0 + x1) / 2) * sx, y: height / 2 + (ys[i] - (y0 + y1) / 2) * sy }));
  const curve = (q: { x: number; y: number }, p: { x: number; y: number }, k: number) => {
    const mx = (q.x + p.x) / 2, my = (q.y + p.y) / 2;
    return ` Q${mx - (p.y - q.y) * k} ${my + (p.x - q.x) * k} ${p.x} ${p.y}`;
  };
  let d = P.length ? `M${P[0].x} ${P[0].y}` : '';
  P.forEach((p, i) => { if (i) d += curve(P[i - 1], p, 0.12); });
  const back = P.length > 1 ? `M${P[P.length - 1].x} ${P[P.length - 1].y}${curve(P[P.length - 1], P[0], 0.12)}` : '';
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, backgroundColor: '#F1F4F0' }}>
      <Svg width={wd} height={height}>
        {[0.3, 0.7].map((f) => <Path key={f} d={`M0 ${height * f} L${wd} ${height * (f - 0.08)}`} stroke="#fff" strokeWidth={9} />)}
        {[0.28, 0.66].map((f) => <Path key={f} d={`M${wd * f} 0 L${wd * (f + 0.05)} ${height}`} stroke="#fff" strokeWidth={9} />)}
        {P.length > 1 && <Path d={back} stroke="#9AA09C" strokeWidth={2} strokeDasharray="3 6" fill="none" strokeLinecap="round" />}
        {P.length > 1 && <Path d={d} stroke={INK} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        {P.map((p, i) => (
          <React.Fragment key={i}>
            <Circle cx={p.x} cy={p.y} r={p.home ? 8 : 6.5} fill={p.home ? BRAND_GREEN : '#fff'} stroke={INK} strokeWidth={3} />
            {(labels || p.home || i === 1) && <SvgText x={p.x} y={p.y - 13} fontSize={11.5} fontWeight="800" fill={INK} textAnchor="middle">{p.t.length > 14 ? p.t.slice(0, 13) + '…' : p.t}</SvgText>}
          </React.Fragment>
        ))}
      </Svg>
    </View>
  );
}

function ProgressRing({ size, width, p, children }: { size: number; width: number; p: number; children: React.ReactNode }) {
  const r = (size - width) / 2, c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#E9ECEA" strokeWidth={width} fill="none" />
        {p > 0.005 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={INK} strokeWidth={width} fill="none" strokeLinecap="round"
          strokeDasharray={`${c} ${c}`} strokeDashoffset={c * (1 - Math.min(1, p))} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </Svg>
      <View style={{ alignItems: 'center' }}>{children}</View>
    </View>
  );
}

function Toggle({ on, onPress }: { on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel="שעון מעורר"
      style={{ width: 52, height: 32, borderRadius: 16, backgroundColor: on ? INK : '#E3E6E4', padding: 3, alignItems: on ? 'flex-start' : 'flex-end' }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: on ? BRAND_GREEN : '#fff', ...shadow }} />
    </Pressable>
  );
}

const ITEM = 52;
function Wheel({ values, value, onChange }: { values: number[]; value: number; onChange: (v: number) => void }) {
  const ref = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const idx = Math.max(0, values.indexOf(value));
  useEffect(() => { const t = setTimeout(() => ref.current?.scrollTo({ y: idx * ITEM, animated: false }), 30); return () => clearTimeout(t); }, []);
  const settle = (y: number) => { const i = Math.max(0, Math.min(values.length - 1, Math.round(y / ITEM))); if (values[i] !== value) onChange(values[i]); };
  return (
    <ScrollView ref={ref} style={{ height: ITEM * 3, width: 86 }} showsVerticalScrollIndicator={false} snapToInterval={ITEM} decelerationRate="fast"
      onMomentumScrollEnd={(e) => settle(e.nativeEvent.contentOffset.y)}
      onScroll={web ? (e) => settle(e.nativeEvent.contentOffset.y) : undefined} scrollEventThrottle={64}>
      <View style={{ height: ITEM }} />
      {values.map((v) => (
        <Pressable key={v} onPress={() => { onChange(v); ref.current?.scrollTo({ y: values.indexOf(v) * ITEM, animated: true }); }} style={{ height: ITEM, justifyContent: 'center' }}>
          <T style={[{ fontSize: 40, textAlign: 'center', fontVariant: ['tabular-nums'], color: v === value ? INK : '#C3C6C4' }, serif('700')]}>{String(v).padStart(2, '0')}</T>
        </Pressable>
      ))}
      <View style={{ height: ITEM }} />
    </ScrollView>
  );
}

function AlarmSheet({ visible, w, leave, today, onClose, onSave }: { visible: boolean; w: typeof DEFAULT_WAKE; leave?: number; today?: boolean; onClose: () => void; onSave: (w: typeof DEFAULT_WAKE) => void }) {
  const [f, setF] = useState(w);
  useEffect(() => { if (visible) setF(w); }, [visible]);
  const t = f.hour * 60 + f.minute;
  const early = leave != null && leave - t < 45 ? leave - 75 : undefined;
  return (
    <Sheet visible={visible} onClose={onClose} title="השכמה">
      {visible && (
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, direction: 'ltr' } as any}>
          <View style={st.band} pointerEvents="none" />
          <Wheel values={Array.from({ length: 24 }, (_, i) => i)} value={f.hour} onChange={(hour) => setF((x) => ({ ...x, hour }))} />
          <T style={[{ fontSize: 36 }, serif('700')]}>:</T>
          <Wheel values={Array.from({ length: 12 }, (_, i) => i * 5)} value={f.minute - (f.minute % 5)} onChange={(minute) => setF((x) => ({ ...x, minute }))} />
        </View>
      )}
      <T style={[{ fontSize: 13, color: MUT }, sans('600')]}>חוזר בימים</T>
      <Row style={{ gap: 5 }}>
        {hebrewDayLetters.map((d, i) => {
          const on = f.days.includes(i);
          return <Pressable key={d} onPress={() => setF((x) => ({ ...x, days: on ? x.days.filter((y) => y !== i) : [...x.days, i].sort() }))} style={[st.day, { height: 40 }, on && st.dayOn]} accessibilityRole="checkbox" accessibilityState={{ checked: on }}><T style={[st.dayT, on && { color: '#fff' }]}>{d}</T></Pressable>;
        })}
      </Row>
      {early != null && (
        <Pressable onPress={() => setF((x) => ({ ...x, hour: Math.floor(early / 60), minute: early % 60 - (early % 5) }))} style={[st.glass, { backgroundColor: '#4FD18B22' }]}>
          <T style={[{ fontSize: 14 }, sans('700')]}>{today ? 'הבוקר' : 'מחר'} יוצאים ב-{hm(leave!)}. להעיר אותך ב-{hm(early - (early % 5))}?</T>
        </Pressable>
      )}
      <Btn label={`לשמור ${hm(t)}`} onPress={() => onSave(f)} style={{ borderRadius: 24 }} />
      <T style={[{ fontSize: 11.5, color: MUT }, sans('600')]}>השעון עצמו מצלצל באפליקציית השעון של אייפון, עם הצליל שבוחרים שם. ככה הוא עובד גם כשהטלפון נעול ובשקט.</T>
    </Sheet>
  );
}

function ClockSetup({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(CLOCK_SHORTCUT); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  const step = (n: number, t: string) => <Row key={n} style={{ gap: 10, alignItems: 'flex-start' }}><View style={st.num}><T style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{n}</T></View><T style={[{ flex: 1, fontSize: 13.5, lineHeight: 20 }, sans('600')]}>{t}</T></Row>;
  return (
    <Sheet visible={visible} onClose={onClose} title="חיבור לשעון של אייפון">
      <T style={[{ fontSize: 13, color: MUT }, sans('600')]}>אפליקציה ממסך הבית לא יכולה לצלצל כשהיא סגורה. קיצור באייפון מכוון את השעון באפליקציית השעון, ושם הוא תמיד מצלצל. בונים אותו פעם אחת, בערך 2 דקות.</T>
      {step(1, 'קיצורים ← + ← קיצור חדש. בשם הקיצור כותבים בדיוק:')}
      <Btn dark={false} label={copied ? 'הועתק' : `להעתיק: ${CLOCK_SHORTCUT}`} onPress={copy} />
      {step(2, 'פעולה "חפש שעונים מעוררים" (Find Alarms) עם מסנן "תווית היא Tachlit", ואחריה "הפעל/כבה שעון מעורר" על כבוי. ככה השעון הקודם לא נשאר.')}
      {step(3, 'פעולה "צור שעון מעורר" (Create Alarm): בשעה בוחרים "קלט קיצור", ובתווית כותבים Tachlit.')}
      {step(4, 'בהגדרות הקיצור מדליקים "קבל קלט מ..." טקסט. זהו.')}
      <T style={[{ fontSize: 12, color: MUT }, sans('600')]}>בפעם הראשונה אייפון ישאל אם לאפשר. אחר כך כל שמירה של שעה כאן פותחת את הקיצור לשנייה ומכוונת את השעון.</T>
      <Btn label="בניתי, לנסות עכשיו" onPress={onDone} style={{ borderRadius: 24 }} />
    </Sheet>
  );
}

const st = StyleSheet.create({
  glass: { backgroundColor: '#fff', borderRadius: 24, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: '#0000000f', ...shadow },
  day: { flex: 1, height: 30, borderRadius: 11, backgroundColor: '#F0F2F1', alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: INK },
  dayT: { fontSize: 12.5, fontWeight: '800', color: '#6B716D', textAlign: 'center' },
  chip: { height: 28, paddingHorizontal: 10, borderRadius: 14, borderWidth: 1.2, borderColor: INK, justifyContent: 'center' },
  dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: INK },
  waze: { backgroundColor: '#33CCFF', height: 34, paddingHorizontal: 12, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  step: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#F0F2F1', alignItems: 'center', justifyContent: 'center' },
  stepT: { fontSize: 16, fontWeight: '800', textAlign: 'center' },
  band: { position: 'absolute', left: 30, right: 30, top: ITEM, height: ITEM, borderRadius: 16, backgroundColor: '#F0F2F1' },
  num: { width: 24, height: 24, borderRadius: 12, backgroundColor: INK, alignItems: 'center', justifyContent: 'center' },
});
