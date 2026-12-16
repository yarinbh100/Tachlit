import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { Row, T } from '../components/ui';
import { addDays, formatDM, fromKey } from '../store/dates';
import { useStore } from '../store/store';
import type { Season, SeasonKind } from '../store/types';
import { useStudy } from '../study/store';
import { useMoney } from '../money/store';
import { weekly } from '../money/forecast';
import { useHealth } from '../health/store';
import { colors, shadow } from '../theme';
import { draftSeason, seasonChanges, seasonOn, seasonOver, seasonReport, SEASONS, suggestSeason } from './season';

const daysTo = (a: string, b: string) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 864e5);
const ORDER: (SeasonKind | 'normal')[] = ['normal', 'exams', 'shifts', 'off'];
const NORMAL = { name: 'רגיל', color: '#16794A', tint: '#E3F6EC' };

/** Pick a period, see exactly what changes, switch it on. */
export function SeasonSheet({ visible, onClose, start }: { visible: boolean; onClose: () => void; start?: SeasonKind }) {
  const { state, today, dispatch } = useStore();
  const { st: study } = useStudy();
  const { m } = useMoney();
  const cur = seasonOn(state.settings, today);
  const weekCap = weekly(m, today).cap;
  const ctx = { state, study, today, weekCap };
  const [kind, setKind] = useState<SeasonKind | 'normal'>(cur?.kind ?? start ?? 'exams');
  const [draft, setDraft] = useState<Season | undefined>();
  useEffect(() => {
    if (!visible) return;
    const k = cur?.kind ?? start ?? 'exams';
    setKind(k);
    setDraft(cur ? { ...cur } : draftSeason(start ?? 'exams', ctx));
  }, [visible]);
  const pick = (k: SeasonKind | 'normal') => {
    setKind(k);
    setDraft(k === 'normal' ? undefined : cur?.kind === k ? { ...cur } : draftSeason(k, ctx));
  };
  const meta = kind === 'normal' ? NORMAL : SEASONS[kind];
  const changes = useMemo(() => (draft ? seasonChanges(draft, ctx) : []), [draft, state.habits, state.tasks]);
  const toggleKeep = (id: string) => draft && setDraft({ ...draft, keep: draft.keep?.includes(id) ? draft.keep.filter((x) => x !== id) : [...(draft.keep ?? []), id] });

  const apply = () => {
    if (kind === 'normal') {
      if (cur) dispatch({ type: 'patchSettings', patch: { season: undefined, seasons: [...(state.settings.seasons ?? []), { ...cur, until: today, ended: today }].slice(-12) } });
    } else if (draft) dispatch({ type: 'patchSettings', patch: { season: { ...draft, from: cur?.kind === draft.kind ? cur.from : today } } });
    onClose();
  };
  const same = kind === 'normal' ? !cur : !!cur && cur.kind === kind && JSON.stringify(cur) === JSON.stringify(draft);

  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={[s.head, { backgroundColor: meta.color }]}>
        <T style={{ color: 'rgba(255,255,255,.85)', fontSize: 13 }}>{cur ? 'התקופה שלך עכשיו' : 'איזו תקופה עכשיו?'}</T>
        <Row style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <T style={{ color: '#fff', fontSize: 30, fontWeight: '800' }}>{meta.name}</T>
          {draft?.until ? <T style={s.until}>עד {formatDM(draft.until)} · עוד {Math.max(0, daysTo(today, draft.until))} ימים</T> : <T style={s.until}>בלי תאריך סיום</T>}
        </Row>
        <Row style={{ gap: 6 }}>
          {ORDER.map((k) => {
            const on = k === kind;
            const mm = k === 'normal' ? NORMAL : SEASONS[k];
            return (
              <Pressable key={k} onPress={() => pick(k)} style={[s.mode, on && { backgroundColor: '#fff' }]} accessibilityRole="button" accessibilityState={{ selected: on }}>
                <T style={{ fontWeight: '800', fontSize: 14, textAlign: 'center', color: on ? mm.color : '#fff' }}>{mm.name}</T>
              </Pressable>
            );
          })}
        </Row>
      </View>

      {draft && (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={{ fontWeight: '800', fontSize: 15 }}>מה משתנה בלחיצה אחת</T>
            <T style={{ fontSize: 12, color: colors.muted }}>{changes.length} שינויים</T>
          </Row>
          {changes.map((c, i) => (
            <View key={i} style={s.row}>
              <View style={[s.tag, { backgroundColor: meta.tint }]}><T style={{ fontSize: 11, fontWeight: '800', color: meta.color }}>{c.k}</T></View>
              <View style={{ flex: 1, gap: 2 }}>
                <T style={{ fontSize: 12, color: colors.muted, textDecorationLine: 'line-through' }}>{c.from}</T>
                <T style={{ fontSize: 14 }}>{c.to}</T>
              </View>
            </View>
          ))}

          <T style={s.h}>עד מתי</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {[-7, -1, 1, 7].map((d) => (
              <Pressable key={d} onPress={() => draft.until && setDraft({ ...draft, until: addDays(draft.until, d) < today ? today : addDays(draft.until, d) })} style={s.chip}>
                <T style={{ fontSize: 13 }}>{d > 0 ? `+${d}` : d} {Math.abs(d) === 1 ? 'יום' : 'ימים'}</T>
              </Pressable>
            ))}
          </Row>
          {draft.kind === 'exams' && <T style={s.note}>נגמר לבד ביום שאחרי המבחן האחרון בלוח הבחינות.</T>}

          {state.habits.length > 0 && (
            <>
              <T style={s.h}>אילו הרגלים נשארים</T>
              <Row style={{ gap: 6, flexWrap: 'wrap' }}>
                {state.habits.map((h) => {
                  const on = !!draft.keep?.includes(h.id);
                  return (
                    <Pressable key={h.id} onPress={() => toggleKeep(h.id)} style={[s.chip, on && { backgroundColor: meta.color, borderColor: meta.color }]} accessibilityState={{ selected: on }}>
                      <T style={{ fontSize: 13, color: on ? '#fff' : colors.ink }}>{h.name}</T>
                    </Pressable>
                  );
                })}
              </Row>
              <T style={s.note}>מה שלא נשאר מוקפא: לא מופיע, לא מזכיר, והרצף שלו נשמר.</T>
            </>
          )}

          <T style={s.h}>{draft.kind === 'off' ? 'תקציב לכל החופש' : 'תקרה שבועית בתקופה'}</T>
          <TextInput
            value={draft.cap ? String(draft.cap) : ''}
            onChangeText={(v) => setDraft({ ...draft, cap: Number(v.replace(/\D/g, '')) || undefined })}
            keyboardType="number-pad" placeholder="₪" style={s.input} accessibilityLabel="תקרה"
          />
        </>
      )}
      {!draft && cur && <T style={s.note}>חוזרים לשבוע רגיל: ההרגלים, התקרה והתזכורות חוזרים בדיוק כמו שהיו.</T>}
      {!draft && !cur && <T style={s.note}>ככה נראה שבוע רגיל. כשתבחר תקופה, הוא נשמר בצד ויחזור כמו שהוא.</T>}

      <Pressable onPress={same ? onClose : apply} style={[s.go, same && { backgroundColor: colors.soft }]} accessibilityRole="button">
        <T style={{ color: same ? colors.ink : '#fff', fontWeight: '800', fontSize: 16, textAlign: 'center' }}>
          {same ? 'סגור' : kind === 'normal' ? 'לחזור לשבוע רגיל' : cur?.kind === kind ? 'לשמור שינויים' : `להפעיל ${meta.name}`}
        </T>
      </Pressable>
    </Sheet>
  );
}

/** Strip on the home screen: the period in force, an offer when one has started, or the end report. */
export function SeasonStrip({ onOpen }: { onOpen: (k?: SeasonKind) => void }) {
  const { state, today, dispatch } = useStore();
  const { st: study } = useStudy();
  const { m } = useMoney();
  const { h } = useHealth();
  const cur = seasonOn(state.settings, today);
  const over = seasonOver(state.settings, today);
  const offer = suggestSeason(state, study, today);
  const [hideOffer, setHideOffer] = useState(false);

  if (over) {
    const spendOn = (a: string, b: string) => m.txs.filter((t) => t.kind === 'expense' && t.wallet === 'personal' && t.date >= a && t.date <= b).reduce((q, t) => q + t.amount, 0);
    const sleep = h.sleep.map((x) => ({ date: x.date, hours: x.hours }));
    const r = seasonReport(over, over.until!, state, sleep, spendOn);
    const meta = SEASONS[over.kind];
    const close = () => dispatch({ type: 'patchSettings', patch: { season: undefined, seasons: [...(state.settings.seasons ?? []), { ...over, ended: today }].slice(-12) } });
    const cmp = (a: number, b: number) => (b ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)}%` : '');
    return (
      <View style={[s.strip, { backgroundColor: meta.color }]}>
        <T style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>תקופת ה{meta.name} נגמרה</T>
        <T style={{ color: 'rgba(255,255,255,.85)', fontSize: 12 }}>{r.days} ימים, מול {r.days} הימים שלפניה</T>
        <Row style={{ gap: 8, marginTop: 6 }}>
          <Stat l="משימות שסגרת" v={String(r.done)} d={cmp(r.done, r.doneBefore)} />
          <Stat l="שינה בממוצע" v={r.sleep ? r.sleep.toFixed(1) : '—'} d={r.sleep && r.sleepBefore ? cmp(r.sleep, r.sleepBefore) : ''} />
          <Stat l="הוצאות" v={`${Math.round(r.spend).toLocaleString('he-IL')} ₪`} d={cmp(r.spend, r.spendBefore)} />
        </Row>
        <Pressable onPress={close} style={s.stripBtn} accessibilityRole="button"><T style={{ fontWeight: '800', textAlign: 'center' }}>חוזרים לשבוע רגיל</T></Pressable>
      </View>
    );
  }
  if (cur) {
    const meta = SEASONS[cur.kind];
    return (
      <Pressable onPress={() => onOpen()} style={[s.strip, { backgroundColor: meta.tint, paddingVertical: 10 }]} accessibilityRole="button">
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={{ fontWeight: '800', color: meta.color }}>מצב {meta.name}</T>
          <T style={{ fontSize: 12, color: '#4a4752' }}>{cur.until ? `עוד ${Math.max(0, daysTo(today, cur.until))} ימים` : 'עד שתכבה'}</T>
        </Row>
      </Pressable>
    );
  }
  if (offer && !hideOffer) {
    const meta = SEASONS[offer];
    return (
      <View style={[s.strip, { backgroundColor: meta.tint }]}>
        <T style={{ fontWeight: '800', color: meta.color }}>{offer === 'exams' ? 'המבחנים מתקרבים' : 'שבוע עמוס במשמרות'}</T>
        <T style={{ fontSize: 12, color: '#4a4752' }}>{offer === 'exams' ? 'לעבור למצב מבחנים? ההרגלים, התקרה והתזכורות יתאימו את עצמם.' : 'לעבור למצב משמרות? שקט בזמן משמרת, והלימודים נכנסים לימים הפנויים.'}</T>
        <Row style={{ gap: 8, marginTop: 6 }}>
          <Pressable onPress={() => onOpen(offer)} style={[s.small, { backgroundColor: meta.color }]}><T style={{ color: '#fff', fontWeight: '700' }}>לראות מה משתנה</T></Pressable>
          <Pressable onPress={() => setHideOffer(true)} style={s.small}><T style={{ color: '#4a4752' }}>לא עכשיו</T></Pressable>
        </Row>
      </View>
    );
  }
  return null;
}

function Stat({ l, v, d }: { l: string; v: string; d: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,.16)', borderRadius: 12, padding: 8 }}>
      <T style={{ color: 'rgba(255,255,255,.85)', fontSize: 11 }}>{l}</T>
      <T style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>{v}</T>
      {!!d && <T style={{ color: 'rgba(255,255,255,.85)', fontSize: 11 }}>{d} מהתקופה שלפני</T>}
    </View>
  );
}

const s = StyleSheet.create({
  head: { borderRadius: 20, padding: 16, gap: 10 },
  until: { color: '#fff', fontSize: 12, fontWeight: '600', backgroundColor: 'rgba(255,255,255,.18)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  mode: { flex: 1, minHeight: 44, borderRadius: 12, backgroundColor: 'rgba(255,255,255,.16)', justifyContent: 'center' },
  row: { flexDirection: 'row-reverse', gap: 10, backgroundColor: '#fff', borderRadius: 16, padding: 12, alignItems: 'flex-start', ...shadow },
  tag: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, marginTop: 2 },
  h: { fontWeight: '800', fontSize: 14, marginTop: 6 },
  note: { fontSize: 12, color: colors.muted },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', minHeight: 36 },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, textAlign: 'right', fontSize: 16, borderWidth: 1, borderColor: colors.line },
  go: { backgroundColor: colors.ink, borderRadius: 14, minHeight: 50, justifyContent: 'center', marginTop: 8 },
  strip: { borderRadius: 16, padding: 14, gap: 2 },
  stripBtn: { backgroundColor: '#fff', borderRadius: 12, minHeight: 44, justifyContent: 'center', marginTop: 10 },
  small: { borderRadius: 999, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', backgroundColor: 'rgba(255,255,255,.7)' },
});
