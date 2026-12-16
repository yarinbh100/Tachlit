import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { addDays, formatDM, fromKey, hebrewDayLetters } from '../store/dates';
import { parseEvent } from '../store/parseEvent';
import { route } from '../store/router';
import { useStore } from '../store/store';
import type { State } from '../store/types';
import { parseQuick as parseMoney } from '../money/logic';
import { useMoney } from '../money/store';
import { categories, incomeCategories } from '../money/types';
import { colors, worlds } from '../theme';
import { AddMark } from './AddMark';
import { MicIcon, speech, toTask } from './QuickAdd';
import { Btn, Row, T } from './ui';

export type Kind = 'task' | 'event' | 'money';
const KINDS: Kind[] = ['task', 'event', 'money'];
const KIND_LABEL: Record<Kind, string> = { task: 'משימה', event: 'אירוע', money: 'כסף' };

const EVENT_WORDS = /(^|\s)(אירוע|פגישה|פגישת|יום הולדת|חתונה|בר מצווה|בת מצווה|מסיבה|הופעה|כנס|תור ל|ארוחת ערב עם|ארוחה עם|משמרת|טקס|ברית)/;
const MONEY_WORDS = /₪|שקל|ש"ח|ש״ח|שילמתי|קיבלתי|הוצאה|הכנסה|משכורת|עלה לי|קניתי/;

/** What a line most likely is: an event, money, or a task. On the device, no AI. */
export function classify(text: string, today: string, state: State): Kind {
  const line = text.trim();
  if (!line) return 'task';
  if (EVENT_WORDS.test(line)) return 'event';
  const m = parseMoney(line, [...categories, ...incomeCategories]);
  if (m) {
    const t = toTask(line, today, state);
    const timed = !!t.saidDate || t.hour !== undefined;
    const verb = /^ל[א-ת]{2,}/.test(line.split(/\s+/)[0]);
    if (MONEY_WORDS.test(line)) return 'money';
    if (!timed && !verb && (m.category !== 'אחר' || line.split(/\s+/).length <= 2)) return 'money';
  }
  return 'task';
}

const dayLabel = (key: string, today: string) => key === today ? 'היום' : key === addDays(today, 1) ? 'מחר' : `${hebrewDayLetters[fromKey(key).getDay()]}׳ ${formatDM(key)}`;
const hm = (h: number, m = 0) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

/**
 * The plus above the bar: one line, typed or said, goes to the right place by itself:
 * an event into the calendar, an amount into money, anything else into tasks with its section, day and time.
 */
export function Capture({ visible, onClose, onSaved }: { visible: boolean; onClose: () => void; onSaved: (msg: string) => void }) {
  const { state, today, dispatch } = useStore();
  const { md } = useMoney();
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind>();
  const [listening, setListening] = useState(false);
  const rec = useRef<any>(null);
  const Speech = speech();

  useEffect(() => {
    if (!visible) { rec.current?.stop?.(); setListening(false); return; }
    setText(''); setKind(undefined);
  }, [visible]);
  useEffect(() => setKind(undefined), [text]);

  const listen = () => {
    if (!Speech) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new Speech();
    r.lang = 'he-IL'; r.interimResults = true; r.continuous = true;
    r.onresult = (e: any) => setText(Array.from(e.results).map((x: any) => x[0].transcript).join(' '));
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r; setListening(true); r.start();
  };

  const line = text.trim();
  const k: Kind = kind ?? classify(line, today, state);
  const task = k === 'task' && line ? toTask(line, today, state) : undefined;
  const ev = k === 'event' && line ? parseEvent(line, today) : undefined;
  const evWorld = ev?.title ? route(ev.title, state.learned)?.world : undefined;
  const money = k === 'money' && line ? parseMoney(line, [...categories, ...incomeCategories]) : null;
  const title = task?.title || ev?.title || (money ? money.merchant || money.category : '');
  const ready = !!line && (k === 'money' ? !!money : !!title);

  const chips: string[] = [];
  if (task) {
    chips.push(worlds[task.world].label);
    chips.push(task.inbox ? 'איסוף' : dayLabel(task.date, today));
    if (task.hour !== undefined) chips.push(hm(task.hour, task.minute ?? 0));
    if (task.personName) chips.push(`עם ${task.personName}`);
  }
  if (ev) {
    chips.push(dayLabel(ev.date ?? today, today));
    chips.push(ev.hour !== undefined ? hm(ev.hour, ev.minute ?? 0) : '09:00');
    if (ev.minutes) chips.push(ev.minutes >= 60 ? `${ev.minutes / 60} שע׳` : `${ev.minutes} דק׳`);
    if (ev.place) chips.push(ev.place);
    if (evWorld) chips.push(worlds[evWorld].label);
  }
  if (money) {
    chips.push(`₪${money.amount.toLocaleString('he-IL')}`);
    chips.push(money.kind === 'income' ? 'הכנסה' : money.category);
    if (money.wallet === 'juicelab') chips.push('Juice Lab');
  }

  const save = () => {
    if (!ready) return;
    if (k === 'task' && task) {
      const { why, saidDate, ...t } = task;
      dispatch({ type: 'addTask', task: t });
      onSaved(`נכנס ל${t.inbox ? 'איסוף' : 'משימות'}, ${t.inbox ? 'בלי תאריך' : dayLabel(t.date, today)}${t.hour !== undefined ? ` ב-${hm(t.hour, t.minute ?? 0)}` : ''}`);
    } else if (k === 'event' && ev) {
      const date = ev.date ?? today, hour = ev.hour ?? 9, minute = ev.minute ?? 0;
      dispatch({ type: 'upsertEvent', e: { title: ev.title, date, hour, minute, minutes: ev.minutes ?? 60, place: ev.place, world: evWorld } });
      onSaved(`נכנס ליומן, ${dayLabel(date, today)} ב-${hm(hour, minute)}`);
    } else if (k === 'money' && money) {
      md({ type: 'addTx', tx: { kind: money.kind, amount: money.amount, category: money.category, wallet: money.wallet, merchant: money.merchant, date: today, hour: new Date().getHours() } });
      onSaved(`נרשם בכסף: ₪${money.amount.toLocaleString('he-IL')} ${money.merchant ?? money.category}`);
    }
    setText('');
    onClose();
  };

  const go = k === 'event' ? 'להכניס ליומן' : k === 'money' ? (money?.kind === 'income' ? 'לרשום הכנסה' : 'לרשום הוצאה') : task?.date === today ? 'להכניס להיום' : 'להכניס למשימות';

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.screen}>
        <View style={s.inner}>
          <Pressable onPress={onClose} style={s.close} accessibilityRole="button" accessibilityLabel="סגירה" hitSlop={10}>
            <T style={{ fontSize: 14, color: colors.ink }}>✕</T>
          </Pressable>
          <View style={{ paddingTop: 6, paddingBottom: 18 }}><AddMark live={listening} /></View>
          <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
            {line
              ? <T style={s.big}>{text}</T>
              : <T style={[s.big, { color: '#B9BCBF', fontSize: 24 }]}>מה להוסיף?</T>}
            {!line && (
              <T style={{ color: colors.muted, fontSize: 13, lineHeight: 20, marginTop: 10 }}>
                כותבים או אומרים כמו לחבר: "אירוע לג׳וני ב-5 בינואר ב-18:00", "דלק 250", "להתקשר לספק מחר ב-9". הוא כבר יודע לאן זה הולך.
              </T>
            )}
          </ScrollView>
          {line ? (
            <View style={{ marginBottom: 12 }}>
              <Row style={{ flexWrap: 'wrap', gap: 6 }}>
                <Pressable onPress={() => setKind(KINDS[(KINDS.indexOf(k) + 1) % KINDS.length])} style={[s.chip, { backgroundColor: colors.ink }]} accessibilityRole="button" accessibilityLabel={`${KIND_LABEL[k]}, לשינוי`}>
                  <T style={{ fontSize: 12, fontWeight: '700', color: '#fff' }}>{KIND_LABEL[k]} ⇄</T>
                </Pressable>
                {chips.map((c, i) => <View key={c + i} style={[s.chip, i < 2 && { backgroundColor: '#E3F6EB' }]}><T style={{ fontSize: 12, fontWeight: '600', color: i < 2 ? '#0F5A36' : colors.ink }}>{c}</T></View>)}
              </Row>
              {title ? <T style={{ fontSize: 12, color: colors.muted, marginTop: 6 }}>יישמר בשם: {title}</T> : null}
              {k === 'money' && !money && <T style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>חסר סכום</T>}
            </View>
          ) : null}
          <Row style={{ gap: 8 }}>
            <TextInput
              autoFocus
              value={text}
              onChangeText={setText}
              onSubmitEditing={save}
              blurOnSubmit
              placeholder="או לכתוב כאן"
              placeholderTextColor={colors.muted}
              style={s.input}
              accessibilityLabel="מה להוסיף"
              returnKeyType="done"
            />
            {Speech && (
              <Pressable onPress={listen} style={[s.mic, listening && { backgroundColor: '#E5484D' }]} accessibilityRole="button" accessibilityLabel={listening ? 'לעצור הקלטה' : 'להגיד בקול'}>
                <MicIcon color="#fff" />
              </Pressable>
            )}
          </Row>
          {listening && <T style={{ color: '#E5484D', fontSize: 12, marginTop: 6 }}>מקשיב...</T>}
          <Btn label={ready ? go : 'להוסיף'} onPress={save} style={{ marginTop: 10, borderRadius: 16, paddingVertical: 15, opacity: ready ? 1 : 0.25 }} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff' },
  inner: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 54, paddingBottom: 24 },
  close: { position: 'absolute', top: 48, left: 16, width: 34, height: 34, borderRadius: 17, backgroundColor: '#F2F2F0', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  big: { fontSize: 28, lineHeight: 36, fontWeight: '800', color: colors.ink },
  input: { flex: 1, backgroundColor: '#F5F5F3', borderRadius: 18, padding: 14, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', outlineStyle: 'none' } as any,
  mic: { width: 50, height: 50, borderRadius: 25, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  chip: { backgroundColor: colors.soft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});
