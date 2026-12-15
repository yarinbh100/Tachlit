import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Chip, Btn, Row, T } from '../components/ui';
import { useStore } from '../store/store';
import { colors } from '../theme';
import { CheckCircle } from '../components/CheckCircle';
import { RELIGIONS } from '../store/holidays';
import { ROLES } from './MoreScreens';

type Preset = 'simple' | 'balanced' | 'all';
const SOURCES = [
  { k: 'google', label: 'יומן Google', note: 'סנכרון יגיע בשלב הבא' },
  { k: 'apple', label: 'יומן Apple', note: 'סנכרון יגיע בשלב הבא' },
  { k: 'whatsapp', label: 'וואטסאפ', note: 'פתיחת צ׳אט מתוך משימה' },
  { k: 'shifts', label: 'משמרות', note: 'העלאת קובץ או תמונה' },
  { k: 'money', label: 'כסף', note: 'רישום מהיר, ובהמשך קובץ חודשי' },
  { k: 'studies', label: 'לימודים', note: 'מצב סמסטר ומבחנים' },
];
const PRESETS: { k: Preset; title: string; desc: string }[] = [
  { k: 'simple', title: 'פשוט', desc: 'היום, משימות, הרגלים וגלגול למחר. בלי רעש.' },
  { k: 'balanced', title: 'מאוזן', desc: 'גם פס עומס, לימודים, פרויקטים, אנשים, כסף וסיכום ערב.' },
  { k: 'all', title: 'הכול', desc: 'כל הפיצ׳רים, ואפשר לכוונן כל אחד בהגדרות.' },
];

/** Onboarding 6+7+10: import first → presets with a recommendation → "ready". */
export function Onboarding() {
  const { dispatch } = useStore();
  const [step, setStep] = useState(0);
  const [src, setSrc] = useState<Record<string, boolean>>({ whatsapp: true, money: true });
  const n = Object.values(src).filter(Boolean).length;
  const rec: Preset = n <= 1 ? 'simple' : n <= 4 ? 'balanced' : 'all';
  const [preset, setPreset] = useState<Preset>();
  const chosen = preset ?? rec;
  const [roles, setRoles] = useState<string[]>(['manager']);
  const [rel, setRel] = useState<string[]>(['jewish']);
  const tg = (l: string[], k: string) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]);
  return (
    <ScrollView contentContainerStyle={s.page}>
      <Row style={{ gap: 6, justifyContent: 'center' }}>{[0, 1, 2].map((i) => <View key={i} style={[s.dot, i === step && { backgroundColor: colors.ink, width: 22 }]} />)}</Row>
      {step === 0 && (
        <>
          <T style={s.h1}>מה לחבר?</T>
          <T style={s.sub}>נתחיל ממה שכבר יש לך. אפשר לשנות הכול אחר כך.</T>
          {SOURCES.map((x) => (
            <View key={x.k} style={s.card}>
              <Row style={{ gap: 10 }}>
                <View style={{ flex: 1 }}><T style={{ fontWeight: '700' }}>{x.label}</T><T style={s.note}>{x.note}</T></View>
                <Switch value={!!src[x.k]} onValueChange={(v) => setSrc({ ...src, [x.k]: v })} />
              </Row>
            </View>
          ))}
          <Btn label="המשך" onPress={() => setStep(1)} />
        </>
      )}
      {step === 1 && (
        <>
          <T style={s.h1}>כמה Tachlit אתה רוצה?</T>
          <T style={s.sub}>לפי {n} מקורות שבחרת, אני ממליץ על "{PRESETS.find((p) => p.k === rec)!.title}".</T>
          {PRESETS.map((p) => (
            <Pressable key={p.k} onPress={() => setPreset(p.k)} style={[s.card, chosen === p.k && { borderColor: colors.ink, borderWidth: 2 }]}>
              <Row style={{ gap: 8 }}>
                <T style={{ fontWeight: '800', fontSize: 17 }}>{p.title}</T>
                {p.k === rec && <View style={s.rec}><T style={{ fontSize: 11, color: '#fff' }}>מומלץ</T></View>}
              </Row>
              <T style={s.note}>{p.desc}</T>
            </Pressable>
          ))}
          <T style={{ fontWeight: '800', marginTop: 6 }}>מה אתה? (לטיפים מותאמים)</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {ROLES.map((r) => <Chip key={r.key} label={r.label} active={roles.includes(r.key)} onPress={() => setRoles(tg(roles, r.key))} />)}
          </Row>
          <T style={{ fontWeight: '800', marginTop: 6 }}>אילו חגים להציג ביומן?</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {RELIGIONS.map((r) => <Chip key={r.key} label={r.label} active={rel.includes(r.key)} onPress={() => setRel(tg(rel, r.key))} />)}
          </Row>
          <Btn label="המשך" onPress={() => setStep(2)} />
          <Btn dark={false} label="חזרה" onPress={() => setStep(0)} />
        </>
      )}
      {step === 2 && (
        <View style={{ alignItems: 'center', gap: 14, paddingTop: 60 }}>
          <CheckCircle done priority={2} onPress={() => {}} size={92} />
          <T style={[s.h1, { textAlign: 'center' }]}>Tachlit שלך מוכן</T>
          <T style={[s.sub, { textAlign: 'center' }]}>לא רק לעשות, אלא לדעת בשביל מה.</T>
          <Btn label="יאללה" style={{ alignSelf: 'stretch' }} onPress={() => { dispatch({ type: 'finishOnboarding', preset: chosen, sources: src }); dispatch({ type: 'patchSettings', patch: { roles, holidays: rel } }); }} />
        </View>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 20, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  sub: { color: '#55525a', fontSize: 14 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 14, gap: 4, borderWidth: 1, borderColor: colors.line },
  note: { fontSize: 12, color: colors.muted },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#d6d1c6' },
  rec: { backgroundColor: '#27ae60', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  check: { width: 96, height: 96, borderRadius: 48, backgroundColor: '#4fd18b', alignItems: 'center', justifyContent: 'center' },
});
