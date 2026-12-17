import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { formatDM, fromKey, hebrewDayLetters } from '../store/dates';
import { parseQuick } from '../store/parse';
import { answer, isQuestion } from '../store/assistant';
import { splitMessage } from '../store/router';
import type { State } from '../store/types';
import type { NewTask } from '../store/store';
import { useStore } from '../store/store';
import { colors, priorities, World, worlds } from '../theme';
import { secondsLeft, useVoice, VOICE_ERROR_TEXT } from './voice';
import { VoiceMic } from './VoiceMic';
import { Sheet } from './Sheet';
import { Btn, Row, T } from './ui';

/** Web Speech API (Chrome, Safari). On native, the keyboard's own mic does the dictation. */
export function speech(): any {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function MicIcon({ size = 20, color = colors.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={9} y={3} width={6} height={12} rx={3} fill={color} />
      <Path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" stroke={color} strokeWidth={2} fill="none" strokeLinecap="round" />
    </Svg>
  );
}

const WORLD_ORDER: World[] = ['work', 'personal', 'study', 'dev'];
const nextWorld = (w: World) => WORLD_ORDER[(WORLD_ORDER.indexOf(w) + 1) % WORLD_ORDER.length];

/** Shared by quick add, the Siri link and the voice message: one line becomes a ready task. */
export function toTask(line: string, today: string, state: State, opts: { inbox?: boolean; hour?: number; date?: string; now?: Date } = {}): NewTask & { why?: string; saidDate?: string } {
  const p = parseQuick(line, today, state.people.map((x) => x.name), state.learned, opts.now ?? new Date(), opts.date);
  const inbox = opts.inbox || p.inbox;
  return {
    title: p.title, world: p.world ?? 'personal', priority: p.priority ?? 0,
    date: inbox && !p.date && !opts.date ? '' : p.date ?? opts.date ?? today, saidDate: p.date, hour: p.hour ?? opts.hour, minute: p.hour !== undefined ? p.minute : undefined, minutes: p.minutes ?? 30,
    personName: p.personName, place: p.place, inbox: inbox && !p.date ? true : undefined, why: p.why,
  };
}

/**
 * A spoken message to tasks: one sentence is one task; "להתקשר לספק מחר ב-9 ואז לקנות חלב" is two.
 * Later items keep the day said before them ("מחר ב-9 ... ובשתיים ...").
 */
export function toTasks(text: string, today: string, state: State, opts: { inbox?: boolean; hour?: number; date?: string; now?: Date } = {}) {
  const parts = splitMessage(text);
  const lines = parts.length > 1 ? parts : text.trim() ? [text] : [];
  let lastDate: string | undefined;
  return lines.map((line) => {
    const { saidDate, ...t } = toTask(line, today, state, { ...opts, hour: lines.length > 1 ? undefined : opts.hour, date: lastDate ?? opts.date });
    if (saidDate) lastDate = saidDate;
    return { ...t, saidDate };
  });
}

/**
 * Capture: type or speak. One sentence becomes a task; a long voice message becomes several;
 * a question gets an answer from your own data. The section is routed on the device and learns from you.
 */
export function QuickAdd({ visible, onClose, onMore, defaultHour, defaultDate, voice }: {
  visible: boolean; onClose: () => void; onMore: (text: string) => void; defaultHour?: number; defaultDate?: string; voice?: boolean;
}) {
  const { state, today, dispatch } = useStore();
  const [text, setText] = useState('');
  const [toInbox, setToInbox] = useState(false);
  const [over, setOver] = useState<Record<number, World>>({});
  const [autoSend, setAutoSend] = useState(false);

  useEffect(() => {
    if (visible) { setText(''); setOver({}); setToInbox(false); setAutoSend(false); }
  }, [visible]);
  useEffect(() => setOver({}), [text]);

  // The mic starts by itself when the window opens; 3 quiet seconds after speaking, it adds.
  const mic = useVoice({ open: visible, onText: setText, onSilence: () => setAutoSend(true) });
  const listening = mic.listening;

  const question = isQuestion(text) ? answer(text, state, today) : null;
  const items = (question ? [] : toTasks(text, today, state, { inbox: toInbox, hour: defaultHour, date: defaultDate && defaultDate > today ? defaultDate : undefined })).map(({ saidDate, ...t }, i) => ({ ...t, guess: t.world, world: over[i] ?? t.world }));

  const chipsFor = (t: (typeof items)[number]) => [
    t.inbox ? 'איסוף' : t.date === today ? 'היום' : `${hebrewDayLetters[fromKey(t.date).getDay()]}׳ ${formatDM(t.date)}`,
    t.hour !== undefined ? `${String(t.hour).padStart(2, '0')}:${String(t.minute ?? 0).padStart(2, '0')}` : '',
    t.priority ? priorities[t.priority].label : '',
    t.personName ? `עם ${t.personName}` : '',
    t.place ?? '',
    t.minutes && t.minutes !== 30 ? `${t.minutes} דק׳` : '',
  ].filter(Boolean);

  const add = () => {
    if (question || !items.length) return;
    for (const t of items) {
      if (!t.title) continue;
      const { guess, why, ...task } = t;
      dispatch({ type: 'addTask', task });
      if (task.world !== guess) dispatch({ type: 'learn', title: task.title, world: task.world });
    }
    setText('');
    onClose();
  };
  useEffect(() => { if (autoSend) { setAutoSend(false); if (question) mic.stop(); else add(); } }, [autoSend]);

  return (
    <Sheet visible={visible} onClose={onClose} title="מה על הראש?" mark>
      <Row style={{ gap: 8 }}>
        <TextInput
          autoFocus={!mic.supported}
          value={text}
          onChangeText={(t) => { mic.cancelCountdown(); if (mic.listening) mic.stop(); setText(t); }}
          onSubmitEditing={add}
          blurOnSubmit
          multiline
          placeholder="להתקשר לספק מחר ב-10, או: מה יש לי מחר?"
          placeholderTextColor={colors.muted}
          style={s.input}
          accessibilityLabel="משימה חדשה בשורה אחת"
          returnKeyType="done"
        />
        {mic.supported && <VoiceMic listening={listening} progress={mic.progress} pulse={mic.pulse} onPress={mic.toggle} size={50} />}
      </Row>
      {!listening && !mic.counting && mic.error ? <T style={{ color: colors.muted, fontSize: 12 }}>{VOICE_ERROR_TEXT[mic.error]}</T> : null}
      {(listening || mic.counting) && (
        <T style={{ color: '#16794A', fontSize: 12 }}>
          {mic.counting ? `שקט... נכנס בעוד ${secondsLeft(mic.progress)}` : 'מקשיב... אפשר להגיד כמה דברים ברצף'}
        </T>
      )}
      {question ? (
        <View style={[s.preview, { backgroundColor: colors.ink }]}>
          <T style={{ fontWeight: '800', fontSize: 15, color: '#fff' }}>{question.title}</T>
          {question.lines.map((l, i) => <T key={i} style={{ color: '#e8e5ee', fontSize: 13, marginTop: 4 }}>{l}</T>)}
        </View>
      ) : items.length ? (
        <View style={{ gap: 6 }}>
          {items.length > 1 && <T style={{ fontSize: 12, fontWeight: '700', color: colors.muted }}>יצאו {items.length} משימות</T>}
          {items.map((t, i) => (
            <View key={i} style={s.preview}>
              <T style={{ fontWeight: '700', fontSize: 15 }}>{t.title}</T>
              <Row style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                <Pressable onPress={() => setOver({ ...over, [i]: nextWorld(t.world) })} style={[s.chip, { backgroundColor: worlds[t.world].color }]} accessibilityRole="button" accessibilityLabel={`סקשן ${worlds[t.world].label}, לחץ לשינוי`}>
                  <T style={{ fontSize: 12, fontWeight: '700', color: '#fff' }}>{worlds[t.world].label} ⇄</T>
                </Pressable>
                {chipsFor(t).map((c) => <View key={c} style={s.chip}><T style={{ fontSize: 12, fontWeight: '600' }}>{c}</T></View>)}
              </Row>
              <T style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>{over[i] ? 'סגור, אזכור להבא' : t.why ? t.why : 'לא בטוח לאן זה שייך, אפשר ללחוץ ולבחור'}</T>
            </View>
          ))}
        </View>
      ) : (
        <T style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>
          פשוט לכתוב כמו שמדברים, למשל "מחר ב-10 להתקשר לספק". אפשר לזרוק כמה דברים ביחד, או לשאול "מה יש לי מחר?".
        </T>
      )}
      {!question && (
        <Row style={{ gap: 6 }}>
          <Pressable onPress={() => setToInbox(!toInbox)} style={[s.chip, toInbox && { backgroundColor: colors.ink }]} accessibilityRole="switch" accessibilityState={{ checked: toInbox }}>
            <T style={{ fontSize: 12, fontWeight: '700', color: toInbox ? '#fff' : colors.ink }}>לאיסוף, אסדר אחר כך</T>
          </Pressable>
        </Row>
      )}
      <Row style={{ gap: 8 }}>
        {question ? <Btn label="סגור" onPress={onClose} style={{ flex: 1 }} /> : <Btn label={items.length > 1 ? `הוסף ${items.length}` : 'הוסף'} onPress={add} style={{ flex: 1 }} />}
        {!question && items.length <= 1 && <Btn dark={false} label="עוד פרטים" onPress={() => onMore(text.trim())} style={{ flex: 1 }} />}
      </Row>
    </Sheet>
  );
}

const s = StyleSheet.create({
  input: { flex: 1, backgroundColor: '#fff', borderRadius: 14, padding: 14, fontSize: 16, maxHeight: 140, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  mic: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  preview: { backgroundColor: '#fff', borderRadius: 14, padding: 12 },
  chip: { backgroundColor: colors.soft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});
