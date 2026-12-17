import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Platform, Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useFonts } from 'expo-font';
import { FrankRuhlLibre_900Black } from '@expo-google-fonts/frank-ruhl-libre/900Black';
import { Assistant_600SemiBold } from '@expo-google-fonts/assistant/600SemiBold';
import { Assistant_700Bold } from '@expo-google-fonts/assistant/700Bold';
import { BRAND_GREEN } from './Logo';
import { Row, T } from './ui';

const MONTHS = ['בינואר', 'בפברואר', 'במרץ', 'באפריל', 'במאי', 'ביוני', 'ביולי', 'באוגוסט', 'בספטמבר', 'באוקטובר', 'בנובמבר', 'בדצמבר'];
const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

export function hebrewLongDate(d: Date) {
  return `יום ${DAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

const LETTERS: [number, string][] = [[20, 'כ'], [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א']];
/** A day of the Hebrew month in letters: 7 → ז׳, 25 → כ״ה, 15 → ט״ו. */
function dayLetters(n: number) {
  let r = n === 15 ? 'טו' : n === 16 ? 'טז' : '';
  if (!r) for (const [v, c] of LETTERS) while (n >= v) { r += c; n -= v; }
  return r.length === 1 ? `${r}׳` : `${r.slice(0, -1)}״${r.slice(-1)}`;
}

/** Hebrew calendar date (e.g. ז׳ בטבת) where the engine supports it, else empty. */
export function jewishDate(d: Date) {
  try {
    const parts = new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long' }).formatToParts(d);
    const day = Number(parts.find((x) => x.type === 'day')?.value);
    const month = parts.find((x) => x.type === 'month')?.value ?? '';
    if (!/[א-ת]/.test(month)) return '';
    return day ? `${dayLetters(day)} ב${month.replace(/^ב/, '')}` : month;
  } catch {
    return '';
  }
}

type Weather = { temp: number; code: number; precip: number[]; sunset?: string };
let cache: { at: number; w: Weather } | undefined;

/** Free weather (Open-Meteo, no key). Uses the location when allowed, else central Israel. */
export function useWeather() {
  const [w, setW] = useState<Weather | undefined>(cache?.w);
  useEffect(() => {
    if (cache && Date.now() - cache.at < 30 * 60e3) return;
    const load = (lat: number, lon: number) =>
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&hourly=precipitation_probability&daily=sunset&forecast_days=1&timezone=auto`)
        .then((r) => r.json())
        .then((j) => {
          const next: Weather = { temp: Math.round(j.current.temperature_2m), code: j.current.weather_code, precip: j.hourly?.precipitation_probability ?? [], sunset: j.daily?.sunset?.[0]?.slice(11, 16) };
          cache = { at: Date.now(), w: next };
          setW(next);
        })
        .catch(() => {});
    const fallback = () => load(32.08, 34.78);
    const geo = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
    if (geo) geo.getCurrentPosition((p) => load(p.coords.latitude, p.coords.longitude), fallback, { timeout: 4000, maximumAge: 3600e3 });
    else fallback();
  }, []);
  return w;
}

export function weatherIcon(code: number) {
  if (code === 0) return '☀️';
  if (code <= 3) return '⛅';
  if (code <= 48) return '🌫️';
  if (code <= 67 || (code >= 80 && code <= 82)) return '🌧️';
  if (code <= 77) return '❄️';
  return '⛈️';
}

/** Rain warning for the next hours, for "plan by weather". */
export function rainSoon(w: Weather | undefined, fromHour: number) {
  if (!w?.precip?.length) return undefined;
  const i = w.precip.slice(fromHour, fromHour + 6).findIndex((p) => p >= 50);
  return i < 0 ? undefined : fromHour + i;
}

/**
 * The mark beside the title draws itself like the add window (16/12): the green check first,
 * a thin grey line closes the ring and fills to green. It holds about 3 seconds, fades, and draws again,
 * for as long as the app is open. Paused while the app is in the background; still under reduce motion.
 */
const RING = 2 * Math.PI * 34;
const CHECK = 'M25 41l10 10 20-22';
const CHECK_LEN = 46;
const CHECK_AT = [300, 1500] as const;
const RING_AT = [1100, 3100] as const;
const FILL_AT = [2300, 3800] as const;
const DRAWN = 3800, HOLD = 3000, FADE = 600;
const CYCLE = DRAWN + HOLD + FADE;
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const seg = (t: number, [a, b]: readonly [number, number]) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
const mix = (a: number, b: number, p: number) => Math.round(a + (b - a) * p);
/** Thin grey line that fills to the brand green (same mark as Logo.tsx). */
const grey2green = (p: number) => `rgb(${mix(0xc9, 0x4f, p)},${mix(0xcb, 0xd1, p)},${mix(0xc9, 0x8b, p)})`;

export function DrawingMark({ size, kick }: { size: number; kick: number }) {
  const tl = useRef(new Animated.Value(0)).current;
  const [t, setT] = useState(0);
  const [still, setStill] = useState(false);
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {});
    const a = AccessibilityInfo.addEventListener('reduceMotionChanged', setStill);
    const b = AppState.addEventListener('change', (st) => setActive(st === 'active'));
    return () => { a.remove(); b.remove(); };
  }, []);
  useEffect(() => {
    if (still || !active) return;
    const id = tl.addListener(({ value }) => setT(value));
    tl.setValue(0);
    const loop = Animated.loop(Animated.timing(tl, { toValue: CYCLE, duration: CYCLE, easing: Easing.linear, useNativeDriver: false }));
    loop.start();
    return () => { loop.stop(); tl.removeListener(id); };
  }, [still, active, kick]);
  const at = still ? DRAWN : t;
  const fill = seg(at, FILL_AT);
  const opacity = at > DRAWN + HOLD ? 1 - (at - DRAWN - HOLD) / FADE : 1;
  return (
    <Svg width={size} height={size} viewBox="0 0 80 80" style={{ opacity }} accessibilityLabel="Tachlit">
      <Circle cx={40} cy={40} r={34} fill="none" stroke={grey2green(fill)} strokeWidth={1.5 + 3.5 * fill} strokeLinecap="round"
        strokeDasharray={`${RING} ${RING}`} strokeDashoffset={RING * (1 - seg(at, RING_AT))} transform="rotate(-40 40 40)" />
      <Path d={CHECK} fill="none" stroke={BRAND_GREEN} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={`${CHECK_LEN} ${CHECK_LEN}`} strokeDashoffset={CHECK_LEN * (1 - seg(at, CHECK_AT))} />
    </Svg>
  );
}

/** A green dot on the day line that softly pulses at the current time. */
function NowDot() {
  const p = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(p, { toValue: 1, duration: 2600, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <View style={{ width: 9, height: 9, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: 9, height: 9, borderRadius: 5, backgroundColor: BRAND_GREEN,
        opacity: p.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] }), transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [1, 3] }) }] }} />
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: BRAND_GREEN }} />
    </View>
  );
}

/** A chip that shows a second value on tap, with a short fade. */
function SwapChip({ a, b, label, children }: { a: string; b: string; label?: string; children?: React.ReactNode }) {
  const [alt, setAlt] = useState(false);
  const o = useRef(new Animated.Value(1)).current;
  const flip = () => {
    Animated.timing(o, { toValue: 0, duration: 140, useNativeDriver: Platform.OS !== 'web' }).start(() => {
      setAlt((x) => !x);
      Animated.timing(o, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== 'web' }).start();
    });
  };
  return (
    <Pressable onPress={flip} style={({ pressed }) => [chip, pressed && { transform: [{ scale: 0.94 }] }]} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={{ opacity: o, flexDirection: 'row-reverse', alignItems: 'center', gap: 5 }}>
        {!alt && children}
        <T style={chipT}>{alt ? b : a}</T>
      </Animated.View>
    </Pressable>
  );
}

/**
 * Today header (sketch 3, serif): same layout as before, Frank Ruhl Libre title with the self-drawing mark, hairline day line.
 * After the rollover hour (22:00) `ahead` adds a small line: the list below is already tomorrow's, the date above is still today's.
 */
export function DayHeader({ now, title, load, right, ahead }: { now: Date; title: string; load: number; right?: React.ReactNode; ahead?: boolean }) {
  useFonts({ FrankRuhlLibre_900Black, Assistant_600SemiBold, Assistant_700Bold });
  const w = useWeather();
  const [kick, setKick] = useState(0);
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const jd = jewishDate(now);
  const loadColor = load > 85 ? '#E5484D' : load > 60 ? '#E8A33B' : '#34C77B';
  const day = Math.min(1, Math.max(0, (now.getHours() * 60 + now.getMinutes() - 420) / 960)); // 07:00–23:00
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flexShrink: 1 }}>
          <Pressable onPress={() => setKick((k) => k + 1)} style={{ flexDirection: 'row-reverse', alignSelf: 'flex-end', alignItems: 'center', gap: 8 }} accessibilityRole="header">
            <T style={{ fontSize: 34, lineHeight: 40, fontFamily: 'FrankRuhlLibre_900Black', fontWeight: Platform.OS === 'web' ? '900' : undefined }}>{title}</T>
            <DrawingMark size={30} kick={kick} />
          </Pressable>
          <T style={{ fontSize: 13, color: '#7E7B84', fontFamily: 'Assistant_600SemiBold' }} numberOfLines={1}>{hebrewLongDate(now)}{jd ? ` · ${jd}` : ''}</T>
          {ahead && (
            <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 6, marginTop: 3 }} accessibilityRole="text" accessibilityLabel="מתכננים כבר למחר">
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: BRAND_GREEN }} />
              <T style={{ fontSize: 14, lineHeight: 18, color: '#1F7A4A', fontFamily: 'FrankRuhlLibre_900Black', fontWeight: Platform.OS === 'web' ? '900' : undefined }}>מתכננים כבר למחר</T>
            </View>
          )}
        </View>
        <Row style={{ gap: 6, paddingBottom: 1 }}>
          {right}
          <SwapChip a={time} b={`${now.getDate()}.${now.getMonth() + 1}`} label={`השעה ${time}`} />
          {w && <SwapChip a={`${w.temp}°`} b={w.sunset ? `שקיעה ${w.sunset}` : `${w.temp}°`} label={`${w.temp} מעלות`}><T style={chipT}>{weatherIcon(w.code)}</T></SwapChip>}
          <SwapChip a={`${load}%`} b={`עומס ${load}%`} label={`עומס היום ${load} אחוז`}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: loadColor }} />
          </SwapChip>
        </Row>
      </Row>
      <View style={{ height: 9, justifyContent: 'center' }} accessibilityLabel={`עבר ${Math.round(day * 100)} אחוז מהיום`}>
        <View style={{ height: 1.5, backgroundColor: '#D6D2C9', borderRadius: 1 }} />
        <View style={{ position: 'absolute', right: 0, height: 1.5, width: `${day * 100}%`, backgroundColor: '#141418', borderRadius: 1 }} />
        <View style={{ position: 'absolute', right: `${day * 100}%`, marginRight: -4.5 }}><NowDot /></View>
      </View>
    </View>
  );
}

const chip = { borderRadius: 999, paddingHorizontal: 10, height: 30, justifyContent: 'center', borderWidth: 1.2, borderColor: '#141418' } as const;
const chipT = { fontSize: 13, fontFamily: 'Assistant_700Bold', fontWeight: '700' as const };
