import React, { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { addDays, formatDM, fromKey, hebrewDayLetters } from '../store/dates';
import { parseEvent } from '../store/parseEvent';
import { route } from '../store/router';
import { useStore } from '../store/store';
import type { State } from '../store/types';
import { parseQuick as parseMoney } from '../money/logic';
import { useMoney } from '../money/store';
import { categories, incomeCategories } from '../money/types';
import { colors, worlds } from '../theme';
import { AddMark, markListening } from './AddMark';
import { answer, Ask, lineOf, nextAsk, question, startTalk, Talk } from '../store/followUp';
import { aheadText } from '../notify/schedule';
import { BRAND_GREEN } from './Logo';
import { toTask, toTasks } from './QuickAdd';
import { hush, preloadVoice, secondsLeft, speak, useVoice, VOICE_ERROR_TEXT } from './voice';
import { VoiceMic } from './VoiceMic';
import { Row, T } from './ui';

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
export function Capture({ visible, onClose, onSaved, day }: { visible: boolean; onClose: () => void; onSaved: (msg: string) => void; day?: string }) {
  const { state, today, dispatch } = useStore();
  const { md } = useMoney();
  // The day picked on the board before the plus: what is said without a day goes there.
  const onDay = day && day > today ? day : undefined;
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind>();
  const [autoSend, setAutoSend] = useState(false);
  // The voice conversation: only what is missing is asked, then it saves by itself.
  const [talk, setTalk] = useState<Talk>();
  const [ask, setAsk] = useState<Ask>();
  const [phase, setPhase] = useState<'ask' | 'listen'>('ask');
  const [reply, setReply] = useState('');
  const [heard, setHeard] = useState<{ t: string }>();
  const [finish, setFinish] = useState(false);
  const talkOn = useRef(false);
  talkOn.current = !!talk;
  const turn = useRef(0);

  useEffect(() => {
    if (visible) { setText(''); setKind(undefined); setAutoSend(false); }
    setTalk(undefined); setAsk(undefined); setReply(''); setFinish(false); turn.current += 1;
    if (visible) preloadVoice();
  }, [visible]);
  useEffect(() => { if (!talkOn.current) setKind(undefined); }, [text]);

  // The mic starts by itself; after 3 quiet seconds what was said is sent (or answers the question).
  const voice = useVoice({
    open: visible,
    onText: (t) => (talkOn.current ? setReply(t) : setText(t)),
    onSilence: (t) => (talkOn.current ? setHeard({ t }) : setAutoSend(true)),
  });
  const listening = voice.listening;

  const line = text.trim();
  const src = talk ? lineOf(talk) : line;
  const k: Kind = talk?.kind ?? kind ?? classify(line, today, state);
  // A long spoken message can hold a few tasks ("להתקשר לספק מחר ב-9 ואז לקנות חלב").
  const many = k === 'task' && src ? toTasks(src, today, state, { inbox: talk?.noDate, date: onDay }) : [];
  const task = many.length === 1 ? many[0] : undefined;
  const ev = k === 'event' && src ? parseEvent(src, today, new Date(), onDay) : undefined;
  const evWorld = ev?.title ? route(ev.title, state.learned)?.world : undefined;
  const money = k === 'money' && line ? parseMoney(line, [...categories, ...incomeCategories]) : null;
  const title = task?.title || ev?.title || (money ? money.merchant || money.category : '');
  const ready = !!line && (k === 'money' ? !!money : many.length > 1 ? many.every((t) => !!t.title) : !!title);

  const chips: string[] = [];
  if (task) {
    chips.push(worlds[task.world].label);
    chips.push(task.inbox ? 'איסוף' : dayLabel(task.date, today));
    if (task.hour !== undefined) chips.push(hm(task.hour, task.minute ?? 0));
    if (task.personName) chips.push(`עם ${task.personName}`);
    if (task.place) chips.push(task.place);
    if (task.minutes && task.minutes !== 30) chips.push(task.minutes >= 60 && task.minutes % 30 === 0 ? `${task.minutes / 60} שע׳` : `${task.minutes} דק׳`);
  }
  if (many.length > 1) chips.push(`${many.length} משימות`);
  if (ev) {
    chips.push(dayLabel(ev.date ?? onDay ?? today, today));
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
    if (k === 'task' && many.length > 1) {
      for (const { why, saidDate, ...t } of many) dispatch({ type: 'addTask', task: t });
      onSaved(`נכנסו ${many.length} משימות`);
    } else if (k === 'task' && task) {
      const { why, saidDate, ...rest } = task;
      const t = { ...rest, remindBefore: rest.hour !== undefined ? talk?.remind : undefined };
      dispatch({ type: 'addTask', task: t });
      if (talk) speak(`סגור, ${t.inbox ? 'בלי תאריך' : dayLabel(t.date, today)}${t.hour !== undefined ? ` ב-${hm(t.hour, t.minute ?? 0)}` : ''}`, undefined, 'done');
      onSaved(`נכנס ל${t.inbox ? 'איסוף' : 'משימות'}, ${t.inbox ? 'בלי תאריך' : dayLabel(t.date, today)}${t.hour !== undefined ? ` ב-${hm(t.hour, t.minute ?? 0)}` : ''}`);
    } else if (k === 'event' && ev) {
      const date = ev.date ?? onDay ?? today, hour = ev.hour ?? 9, minute = ev.minute ?? 0;
      dispatch({ type: 'upsertEvent', e: { title: ev.title, date, hour, minute, minutes: ev.minutes ?? 60, place: ev.place, world: evWorld } });
      onSaved(`נכנס ליומן, ${dayLabel(date, today)} ב-${hm(hour, minute)}`);
      if (talk) speak(`סגור, ${dayLabel(date, today)} ב-${hm(hour, minute)}`, undefined, 'done');
    } else if (k === 'money' && money) {
      md({ type: 'addTx', tx: { kind: money.kind, amount: money.amount, category: money.category, wallet: money.wallet, merchant: money.merchant, date: today, hour: new Date().getHours() } });
      onSaved(`נרשם בכסף: ₪${money.amount.toLocaleString('he-IL')} ${money.merchant ?? money.category}`);
    }
    setText('');
    onClose();
  };

  /** Asks one question aloud, then listens for the answer. */
  const askNow = (t: Talk, a: Ask) => {
    const my = ++turn.current;
    setTalk(t); setAsk(a); setReply(''); setPhase('ask');
    voice.stop(); voice.cancelCountdown();
    markListening(true);
    const q = question(a, t, today, new Date());
    speak(q.text, () => {
      if (turn.current !== my) return;
      setPhase('listen');
      voice.start();
    }, q.clip);
  };

  /** An answer, said or tapped: the next missing thing is asked, or it saves. */
  const onAnswer = (said: string) => {
    if (!talk || !ask) return;
    const t2 = answer(talk, ask, said, today, new Date());
    const a2 = nextAsk(t2, today, new Date());
    if (a2) askNow(t2, a2);
    else { turn.current += 1; voice.stop(); setTalk(t2); setAsk(undefined); setReply(''); setFinish(true); }
  };
  useEffect(() => { if (heard) onAnswer(heard.t); }, [heard]);
  useEffect(() => { if (finish) { setFinish(false); save(); } }, [finish]);

  // Said in one breath and quiet: if something is missing (when, morning or evening), ask; otherwise save.
  useEffect(() => {
    if (!autoSend) return;
    setAutoSend(false);
    const conv = (k === 'task' && many.length === 1) || (k === 'event' && !!ev?.title);
    const t0 = conv ? startTalk(k as 'task' | 'event', line, onDay) : undefined;
    const a0 = t0 && nextAsk(t0, today, new Date());
    if (t0 && a0) askNow(t0, a0);
    else save();
  }, [autoSend]);

  const go = many.length > 1 ? `להכניס ${many.length} משימות` : k === 'event' ? 'להכניס ליומן' : k === 'money' ? (money?.kind === 'income' ? 'לרשום הכנסה' : 'לרשום הוצאה') : task?.date === today ? 'להכניס להיום' : 'להכניס למשימות';

  // A real example types itself in grey, only while nothing has been said or typed and after 3 quiet seconds.
  const hint = useHint(visible && !line);
  const status = talk ? (phase === 'ask' ? 'שואל' : listening ? 'מקשיב' : '') : voice.counting ? `נשלח בעוד ${secondsLeft(voice.progress)}` : listening ? 'מקשיב' : voice.error ? VOICE_ERROR_TEXT[voice.error] : '';

  // Grow out of the plus, from the bottom.
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (visible) { grow.setValue(0); Animated.spring(grow, { toValue: 1, friction: 8, tension: 90, useNativeDriver: false }).start(); }
  }, [visible]);
  const lift = useKeyboardLift(visible);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={() => { hush(); onClose(); }} statusBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => { hush(); onClose(); }} accessibilityLabel="סגירה" />
      <Animated.View style={[s.bubble, GLASS, {
        bottom: BAR_GAP,
        opacity: grow.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }),
        transform: [{ translateY: Animated.subtract(grow.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }), lift) }, { scaleY: grow.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
        transformOrigin: 'bottom',
      } as any]}>
        <Row style={{ gap: 8, marginBottom: 6 }}>
          <AddMark size={30} word={false} />
          {status ? (
            <View style={[s.pill, voice.error && { backgroundColor: '#F2F2F0' }]} accessibilityLiveRegion="polite">
              {!voice.error && <View style={s.dot} />}
              <T style={[s.pillT, voice.error && { color: colors.muted }]}>{status}</T>
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          <Pressable onPress={() => { hush(); onClose(); }} hitSlop={10} accessibilityRole="button" accessibilityLabel="סגירה" style={s.close}>
            <T style={{ fontSize: 12, color: colors.muted }}>✕</T>
          </Pressable>
        </Row>
        <ScrollView style={{ maxHeight: 110 }} keyboardShouldPersistTaps="handled">
          {line
            ? <T style={s.big}>{text}</T>
            : hint
              ? <T style={[s.big, { color: '#C4C7CA', fontWeight: '600' }]}>{hint}<T style={{ color: BRAND_GREEN }}>|</T></T>
              : <T style={[s.big, { color: '#B9BCBF', fontWeight: '600' }]}>מה להוסיף?</T>}
        </ScrollView>
        {talk ? (
          <TalkCard
            rows={talkRows(k, task, ev, talk, today)}
            active={ask === 'when' ? 'מתי' : ask === 'hour' || ask === 'exact' || ask === 'part' ? 'שעה' : ask === 'remind' ? 'תזכורת' : undefined}
            q={ask ? question(ask, talk, today, new Date()) : undefined}
            reply={reply}
            onPick={onAnswer}
          />
        ) : line ? (
          <View style={{ marginTop: 8 }}>
            <Row style={{ flexWrap: 'wrap', gap: 6 }}>
              <Pressable onPress={() => setKind(KINDS[(KINDS.indexOf(k) + 1) % KINDS.length])} style={[s.chip, { backgroundColor: colors.ink }]} accessibilityRole="button" accessibilityLabel={`${KIND_LABEL[k]}, לשינוי`}>
                <T style={{ fontSize: 12, fontWeight: '700', color: '#fff' }}>{KIND_LABEL[k]} ⇄</T>
              </Pressable>
              {chips.map((c, i) => <View key={c + i} style={[s.chip, i < 2 && { backgroundColor: '#E3F6EB' }]}><T style={{ fontSize: 12, fontWeight: '600', color: i < 2 ? '#0F5A36' : colors.ink }}>{c}</T></View>)}
            </Row>
            {many.length > 1 ? (
              <View style={{ marginTop: 6, gap: 2 }}>
                {many.map((t, i) => (
                  <T key={i} style={{ fontSize: 12, color: colors.muted }}>
                    {i + 1}. {t.title} · {t.inbox ? 'איסוף' : dayLabel(t.date, today)}{t.hour !== undefined ? ` ${hm(t.hour, t.minute ?? 0)}` : ''}{t.place ? ` · ${t.place}` : ''}
                  </T>
                ))}
              </View>
            ) : title && title !== line ? <T style={{ fontSize: 12, color: colors.muted, marginTop: 6 }}>יישמר בשם: {title}</T> : null}
            {k === 'money' && !money && <T style={{ fontSize: 11, color: colors.muted, marginTop: 4 }}>חסר סכום</T>}
          </View>
        ) : null}
        <Row style={{ gap: 8, marginTop: 10 }}>
          <View style={s.field}>
            <TextInput
              autoFocus={!voice.supported}
              value={talk ? reply : text}
              onChangeText={(t) => { voice.cancelCountdown(); if (voice.listening) voice.stop(); if (talk) { turn.current += 1; hush(); setReply(t); } else setText(t); }}
              onSubmitEditing={() => (talk ? onAnswer(reply) : save())}
              blurOnSubmit
              placeholder={talk ? 'או לכתוב תשובה' : 'או לכתוב כאן'}
              placeholderTextColor={colors.muted}
              style={s.input}
              accessibilityLabel="מה להוסיף"
              returnKeyType="send"
            />
            {ready && (talk || !voice.counting) && (
              <Pressable onPress={() => { turn.current += 1; hush(); save(); }} style={s.send} accessibilityRole="button" accessibilityLabel={talk ? 'לשמור כך' : go} hitSlop={6}>
                <T style={{ color: '#fff', fontSize: 12.5, fontWeight: '700' }}>{talk ? 'לשמור כך' : go}</T>
              </Pressable>
            )}
          </View>
          {voice.supported && <VoiceMic listening={listening} progress={voice.progress} pulse={voice.pulse} onPress={voice.toggle} size={48} />}
        </Row>
      </Animated.View>
    </Modal>
  );
}

type TalkRowT = { label: string; value?: string };

/** The card of the conversation: when, hour, reminder. What is filled shows; what is asked now glows green. */
function talkRows(k: Kind, task: ReturnType<typeof toTasks>[number] | undefined, ev: ReturnType<typeof parseEvent> | undefined, talk: Talk, today: string): TalkRowT[] {
  if (k === 'event') return [
    { label: 'מתי', value: ev?.date ? dayLabel(ev.date, today) : undefined },
    { label: 'שעה', value: ev?.hour !== undefined ? hm(ev.hour, ev.minute ?? 0) : undefined },
  ];
  const rows: TalkRowT[] = [
    { label: 'מתי', value: task?.inbox ? 'בלי תאריך' : task && (task.saidDate || task.hour !== undefined || talk.asked.includes('when')) ? dayLabel(task.date, today) : undefined },
    { label: 'שעה', value: task?.hour !== undefined ? hm(task.hour, task.minute ?? 0) : task?.inbox || talk.noTime ? 'בלי שעה' : undefined },
  ];
  if (task?.hour !== undefined) rows.push({ label: 'תזכורת', value: talk.remind === undefined ? undefined : talk.remind === 0 ? 'בלי' : `${aheadText(talk.remind)} לפני` });
  return rows;
}

function TalkCard({ rows, active, q, reply, onPick }: { rows: TalkRowT[]; active?: string; q?: { text: string; options: string[] }; reply: string; onPick: (s: string) => void }) {
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 900, useNativeDriver: false }),
      Animated.timing(glow, { toValue: 0.25, duration: 900, useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <View style={{ marginTop: 8 }}>
      <View style={s.card}>
        {rows.map((r, i) => {
          const on = r.label === active;
          return (
            <View key={r.label} style={[s.row, i > 0 && s.rowLine]}>
              {on && <Animated.View pointerEvents="none" style={[s.rowGlow, GLOW, { opacity: glow }]} />}
              <T style={s.rowLabel}>{r.label}</T>
              <View style={{ flex: 1 }} />
              {on
                ? <T style={[s.rowVal, { color: '#16794A' }]}>{reply || r.value || '...'}</T>
                : <T style={[s.rowVal, !r.value && { color: '#C4C7CA' }]}>{r.value ?? '—'}</T>}
            </View>
          );
        })}
      </View>
      {q ? (
        <View style={{ marginTop: 10 }}>
          <T style={{ fontSize: 16, fontWeight: '800', color: colors.ink }}>{q.text}</T>
          <Row style={{ flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
            {q.options.map((o) => (
              <Pressable key={o} onPress={() => onPick(o)} style={[s.chip, { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E3E5E7' }]} accessibilityRole="button" accessibilityLabel={o}>
                <T style={{ fontSize: 13, fontWeight: '600', color: colors.ink }}>{o}</T>
              </Pressable>
            ))}
          </Row>
        </View>
      ) : null}
    </View>
  );
}

const GLOW: any = Platform.OS === 'web' ? { boxShadow: '0 0 0 1.5px #4FD18B, 0 0 18px rgba(79,209,139,0.55)' } : { borderWidth: 1.5, borderColor: BRAND_GREEN };

const EXAMPLES = ['מחר ב-9 להתקשר לספק', 'דלק 250', 'אירוע לג׳וני ב-5 בינואר', 'לקנות חלב בדרך הביתה'];

/** After 3 quiet seconds, a real example writes itself, waits, erases, and the next one comes. Stops once something is said. */
function useHint(on: boolean) {
  const [txt, setTxt] = useState('');
  useEffect(() => {
    setTxt('');
    if (!on) return;
    let alive = true, t: any;
    const wait = (ms: number) => new Promise<void>((r) => { t = setTimeout(r, ms); });
    (async () => {
      await wait(3000);
      for (let k = 0; alive; k++) {
        const ex = EXAMPLES[k % EXAMPLES.length];
        for (let i = 1; i <= ex.length && alive; i++) { setTxt(ex.slice(0, i)); await wait(70); }
        await wait(1500);
        for (let i = ex.length; i >= 0 && alive; i--) { setTxt(ex.slice(0, i)); await wait(22); }
        await wait(300);
      }
    })();
    return () => { alive = false; clearTimeout(t); };
  }, [on]);
  return txt;
}

/** On a phone, keep the bubble above the on-screen keyboard (web: the visual viewport shrinks). */
function useKeyboardLift(on: boolean) {
  const lift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on || Platform.OS !== 'web' || typeof window === 'undefined' || !(window as any).visualViewport) return;
    const vv = (window as any).visualViewport;
    const fit = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - (vv.offsetTop || 0));
      Animated.timing(lift, { toValue: kb > 80 ? kb - BAR_ABOVE + 8 : 0, duration: 180, useNativeDriver: false }).start();
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); fit();
    return () => { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); lift.setValue(0); };
  }, [on]);
  return lift;
}

/** Height of the bar under the bubble, so the bubble floats just above it. */
const BAR_ABOVE = 84;
const BAR_GAP = Platform.OS === 'web' ? (`calc(${BAR_ABOVE + 8}px + env(safe-area-inset-bottom))` as any) : BAR_ABOVE + 8;
const GLASS: any = Platform.OS === 'web'
  ? { backgroundColor: 'rgba(255,255,255,0.62)', backdropFilter: 'blur(26px) saturate(1.7)', WebkitBackdropFilter: 'blur(26px) saturate(1.7)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.85)', boxShadow: 'inset 0 1px 0 #fff, 0 30px 60px -24px rgba(11,61,37,0.35)' }
  : { backgroundColor: 'rgba(255,255,255,0.96)', shadowColor: '#0B3D25', shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 12 } };

const s = StyleSheet.create({
  bubble: { position: 'absolute', left: 10, right: 10, maxWidth: 520, alignSelf: 'center', marginHorizontal: 'auto', borderRadius: 30, padding: 14 } as any,
  close: { width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.05)', alignItems: 'center', justifyContent: 'center' },
  pill: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, backgroundColor: '#E3F6EB', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3, flexShrink: 1 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: BRAND_GREEN },
  pillT: { fontSize: 12.5, color: '#16794A', fontWeight: '600' },
  big: { fontSize: 21, lineHeight: 28, fontWeight: '800', color: colors.ink },
  field: { flex: 1, flexDirection: 'row-reverse', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.7)', borderRadius: 18, paddingLeft: 6 },
  input: { flex: 1, padding: 13, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', outlineStyle: 'none' } as any,
  send: { backgroundColor: colors.ink, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8 },
  card: { backgroundColor: 'rgba(255,255,255,0.75)', borderRadius: 18, paddingHorizontal: 12 },
  row: { flexDirection: 'row-reverse', alignItems: 'center', paddingVertical: 10 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E3E5E7' },
  rowGlow: { position: 'absolute', left: -8, right: -8, top: 3, bottom: 3, borderRadius: 12 },
  rowLabel: { fontSize: 13, color: colors.muted, fontWeight: '600' },
  rowVal: { fontSize: 15, fontWeight: '700', color: colors.ink },
  chip: { backgroundColor: colors.soft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
});
