import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { MicIcon } from '../components/QuickAdd';
import { T } from '../components/ui';
import { freqLabel } from '../store/logic';
import { colors } from '../theme';

const GREEN = '#1E8A4C';
const GREEN_TEXT = '#16794A';
const MUTED = '#5F5C66';
const LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
const NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

type Mode = 'daily' | 'days' | 'week';
const modeOf = (perWeek?: number, days?: number[]): Mode => (days?.length ? 'days' : perWeek ? 'week' : 'daily');

/** "Which days": every day, fixed weekdays, or a few times a week. */
export function FreqCard({ perWeek, days, onChange, filled }: {
  perWeek?: number; days?: number[]; filled?: boolean;
  onChange: (v: { perWeek?: number; days?: number[] }) => void;
}) {
  const [mode, setMode] = useState<Mode>(modeOf(perWeek, days));
  useEffect(() => setMode(modeOf(perWeek, days)), [perWeek, days?.join()]);
  const pick = (m: Mode) => {
    setMode(m);
    if (m === 'daily') onChange({ perWeek: undefined, days: undefined });
    if (m === 'week') onChange({ perWeek: perWeek ?? 3, days: undefined });
    // fixed days start from today's weekday, so one tap gives "every <today>"
    if (m === 'days') onChange({ perWeek: undefined, days: days?.length ? days : [new Date().getDay()] });
  };
  const toggle = (i: number) => {
    const cur = days ?? [];
    const next = cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort();
    if (!next.length) return; // at least one day stays on
    onChange({ perWeek: undefined, days: next.length === 7 ? undefined : next });
  };
  const line = mode === 'daily' ? '' : freqLabel(perWeek, days);
  return (
    <View style={[s.card, filled && s.filled]}>
      <T style={s.label}>באילו ימים</T>
      <View style={s.seg} accessibilityRole="tablist">
        {([['daily', 'כל יום'], ['days', 'ימים קבועים'], ['week', 'X בשבוע']] as [Mode, string][]).map(([m, l]) => (
          <Pressable key={m} onPress={() => pick(m)} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} style={[s.segBtn, mode === m && s.segOn]}>
            <T style={{ fontSize: 13, fontWeight: mode === m ? '700' : '500' }}>{l}</T>
          </Pressable>
        ))}
      </View>
      {mode === 'days' && (
        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
          {LETTERS.map((l, i) => {
            const on = (days ?? []).includes(i);
            return (
              <Pressable key={i} onPress={() => toggle(i)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`יום ${NAMES[i]}`}
                style={[s.day, on && { backgroundColor: GREEN, borderColor: GREEN }]}>
                <T style={{ fontSize: 15, fontWeight: '700', color: on ? '#fff' : colors.ink }}>{l}</T>
              </Pressable>
            );
          })}
        </View>
      )}
      {mode === 'week' && (
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Pressable key={n} onPress={() => onChange({ perWeek: n, days: undefined })} accessibilityRole="radio" accessibilityState={{ checked: perWeek === n }}
              style={[s.chip, perWeek === n && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
              <T style={{ fontSize: 14, color: perWeek === n ? '#fff' : colors.ink }}>{freqLabel(n)}</T>
            </Pressable>
          ))}
        </View>
      )}
      {line ? <T style={{ fontSize: 12, fontWeight: '600', color: filled ? GREEN_TEXT : MUTED }}>{line}</T> : null}
    </View>
  );
}

function speech(): any {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/** Name field with a mic inside it (habits, events).  While listening, a dark card shows what was heard;
 *  when speech ends, onHeard gets the full sentence. */
export function NameWithMic({ value, onChangeText, onHeard, filled, placeholder = 'למשל: מים, קריאה, הליכה', hint = 'אפשר להגיד שם, ימים, שעה ותזכורת', example = 'לנקות את המטבח כל יום שישי בבוקר, תזכיר לי בתשע', label = 'שם ההרגל', autoFocus = true }: {
  value: string; onChangeText: (t: string) => void; onHeard: (t: string) => void; filled?: boolean;
  placeholder?: string; hint?: string; example?: string; label?: string; autoFocus?: boolean;
}) {
  const Speech = speech();
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const rec = useRef<any>(null);
  const last = useRef('');
  useEffect(() => () => rec.current?.abort?.(), []);
  const listen = () => {
    if (!Speech) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new Speech();
    r.lang = 'he-IL';
    r.interimResults = true;
    r.continuous = false;
    last.current = '';
    setHeard('');
    r.onresult = (e: any) => {
      const t = Array.from(e.results).map((x: any) => x[0].transcript).join(' ');
      last.current = t;
      setHeard(t);
    };
    r.onend = () => { setListening(false); if (last.current.trim()) onHeard(last.current.trim()); };
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };
  return (
    <View style={{ gap: 10 }}>
      {listening && (
        <View style={s.listen} accessibilityLiveRegion="polite">
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
            <View style={s.dot} />
            <T style={{ color: '#B8B5BE', fontSize: 12 }}>מקשיב... {hint}</T>
          </View>
          <T style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>{heard ? `"${heard}"` : `למשל: "${example}"`}</T>
        </View>
      )}
      <View>
        <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.muted}
          accessibilityLabel={label} autoFocus={autoFocus && !Speech}
          style={[s.input, Speech && { paddingLeft: 58 }, filled && s.filledInput]} />
        {Speech && (
          <Pressable onPress={listen} accessibilityRole="button" accessibilityLabel={listening ? 'לעצור' : 'להגיד בקול'}
            style={[s.mic, listening && { backgroundColor: GREEN }]}>
            <MicIcon size={20} color={listening ? '#fff' : GREEN_TEXT} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 12, gap: 10, borderWidth: 2, borderColor: 'transparent' },
  filled: { borderColor: GREEN },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a' },
  seg: { flexDirection: 'row-reverse', gap: 4, backgroundColor: '#E9E7E1', borderRadius: 12, padding: 4 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: '#fff', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  day: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', justifyContent: 'center' },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, minHeight: 52, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  filledInput: { borderColor: GREEN, backgroundColor: '#F2FAF5' },
  mic: { position: 'absolute', left: 4, top: 4, width: 44, height: 44, borderRadius: 22, backgroundColor: '#E6F3EA', alignItems: 'center', justifyContent: 'center' },
  listen: { backgroundColor: '#141418', borderRadius: 18, padding: 14, gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#4FD18B' },
});
