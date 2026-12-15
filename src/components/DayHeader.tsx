import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { skyFor } from '../theme';
import { Row, T } from './ui';

const MONTHS = ['בינואר', 'בפברואר', 'במרץ', 'באפריל', 'במאי', 'ביוני', 'ביולי', 'באוגוסט', 'בספטמבר', 'באוקטובר', 'בנובמבר', 'בדצמבר'];
const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

export function hebrewLongDate(d: Date) {
  return `יום ${DAY_NAMES[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Hebrew calendar date (e.g. כ״ה בכסלו) where the engine supports it, else empty. */
export function jewishDate(d: Date) {
  try {
    const s = new Intl.DateTimeFormat('he-u-ca-hebrew', { day: 'numeric', month: 'long' }).format(d);
    return /[א-ת]/.test(s) ? s : '';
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

/** Compact header (sketch 7 + chips): long date, Hebrew date, time and weather, over a thin sunset line. */
export function DayHeader({ now, title, load, right }: { now: Date; title: string; load: number; right?: React.ReactNode }) {
  const w = useWeather();
  const sky = skyFor(now.getHours());
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const jd = jewishDate(now);
  const loadColor = load > 85 ? '#E5484D' : load > 60 ? '#E8A33B' : '#34C77B';
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <T style={{ fontSize: 28, fontWeight: '800', letterSpacing: -0.5 }}>{title}</T>
          <T style={{ fontSize: 12, color: '#86838C', marginTop: 1 }}>{hebrewLongDate(now)}{jd ? ` · ${jd}` : ''}</T>
        </View>
        <Row style={{ gap: 6 }}>
          {right}
          <View style={chip}><T style={chipT}>{time}</T></View>
          {w && <View style={chip}><T style={chipT}>{weatherIcon(w.code)} {w.temp}°</T></View>}
          <View style={[chip, { flexDirection: 'row-reverse', alignItems: 'center', gap: 5 }]} accessibilityLabel={`עומס היום ${load} אחוז`}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: loadColor }} />
            <T style={chipT}>{load}%</T>
          </View>
        </Row>
      </Row>
      <Svg width="100%" height={4} viewBox="0 0 400 4" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="skyline" x1="1" y1="0" x2="0" y2="0">
            <Stop offset="0" stopColor={sky[0]} />
            <Stop offset="0.5" stopColor={sky[1]} />
            <Stop offset="1" stopColor={sky[2]} />
          </LinearGradient>
        </Defs>
        <Rect width={400} height={4} rx={2} fill="url(#skyline)" />
      </Svg>
    </View>
  );
}

const chip = { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, borderWidth: 1, borderColor: '#E6E2D9' } as const;
const chipT = { fontSize: 12, fontWeight: '700' as const };
