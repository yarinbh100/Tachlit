import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { formatDM, fromKey, hebrewDayLetters } from '../store/dates';
import { parseQuick } from '../store/parse';
import { useStore } from '../store/store';
import { colors, priorities, World, worlds } from '../theme';
import { Sheet } from './Sheet';
import { Btn, Row, T } from './ui';

/** Web Speech API (Chrome, Safari). On native, the keyboard's own mic does the dictation. */
function speech(): any {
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

/**
 * One-line capture: type or speak, the sentence is parsed on the device (date, hour, section,
 * priority, person, length), shown as chips, and added in one tap.
 */
export function QuickAdd({ visible, onClose, onMore, defaultHour, voice }: {
  visible: boolean; onClose: () => void; onMore: (text: string) => void; defaultHour?: number; voice?: boolean;
}) {
  const { state, today, dispatch } = useStore();
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const rec = useRef<any>(null);
  const Speech = speech();

  useEffect(() => {
    if (!visible) {
      rec.current?.stop?.();
      setListening(false);
      return;
    }
    setText('');
    if (voice && Speech) setTimeout(listen, 250);
  }, [visible]);

  const listen = () => {
    if (!Speech) return;
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new Speech();
    r.lang = 'he-IL';
    r.interimResults = true;
    r.onresult = (e: any) => setText(Array.from(e.results).map((x: any) => x[0].transcript).join(' '));
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  const p = parseQuick(text, today, state.people.map((x) => x.name));
  const date = p.date ?? today;
  const hour = p.hour ?? defaultHour;
  const world: World = p.world ?? 'personal';
  const chips = [
    date === today ? 'היום' : `${hebrewDayLetters[fromKey(date).getDay()]}׳ ${formatDM(date)}`,
    hour !== undefined ? `${String(hour).padStart(2, '0')}:00` : '',
    worlds[world].label,
    p.priority ? priorities[p.priority].label : '',
    p.personName ? `👤 ${p.personName}` : '',
    p.minutes ? `${p.minutes} דק׳` : '',
  ].filter(Boolean);

  const add = () => {
    if (!p.title) return;
    dispatch({ type: 'addTask', task: { title: p.title, world, priority: p.priority ?? 0, date, hour, minutes: p.minutes ?? 30, personName: p.personName } });
    setText('');
    onClose();
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="מה על הראש?">
      <Row style={{ gap: 8 }}>
        <TextInput
          autoFocus={!voice}
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
          placeholder="להתקשר ליוסי מחר ב-10 #עבודה !"
          placeholderTextColor={colors.muted}
          style={s.input}
          accessibilityLabel="משימה חדשה בשורה אחת"
          returnKeyType="done"
        />
        {Speech && (
          <Pressable onPress={listen} style={[s.mic, listening && { backgroundColor: '#E5484D' }]} accessibilityRole="button" accessibilityLabel={listening ? 'עצור הקלטה' : 'הכתבה קולית'}>
            <MicIcon color={listening ? '#fff' : colors.ink} />
          </Pressable>
        )}
      </Row>
      {listening && <T style={{ color: '#E5484D', fontSize: 12 }}>מקשיב... דבר בחופשיות</T>}
      {p.title ? (
        <View style={s.preview}>
          <T style={{ fontWeight: '700', fontSize: 15 }}>{p.title}</T>
          <Row style={{ flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {chips.map((c) => (
              <View key={c} style={[s.chip, c === worlds[world].label && { backgroundColor: worlds[world].color }]}>
                <T style={[{ fontSize: 12, fontWeight: '600' }, c === worlds[world].label && { color: '#fff' }]}>{c}</T>
              </View>
            ))}
          </Row>
        </View>
      ) : (
        <T style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>
          אפשר לכתוב חופשי: מחר, ביום חמישי, 12/01, ב-10, בערב, 30 דק׳, #עבודה, #לימודים, ! או !! לעדיפות, @שם לאדם.
        </T>
      )}
      <Row style={{ gap: 8 }}>
        <Btn label="הוסף" onPress={add} style={{ flex: 1 }} />
        <Btn dark={false} label="עוד פרטים" onPress={() => onMore(p.title)} style={{ flex: 1 }} />
      </Row>
    </Sheet>
  );
}

const s = StyleSheet.create({
  input: { flex: 1, backgroundColor: '#fff', borderRadius: 14, padding: 14, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  mic: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  preview: { backgroundColor: '#fff', borderRadius: 14, padding: 12 },
  chip: { backgroundColor: colors.soft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});
