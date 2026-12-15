import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Chip, Row, T } from '../components/ui';
import { RELIGIONS } from '../store/holidays';
import { useStore } from '../store/store';
import { colors, shadow } from '../theme';
import { CloudSettings } from '../cloud/CloudSettings';
import { NotifySettings } from '../notify/push';
import { SecuritySettings } from '../platform/Lock';
import { SiriSettings } from '../notify/siri';

const FEATURES: { key: string; label: string; desc: string; icon?: string }[] = [
  { key: 'rollover', label: 'גלגול אוטומטי למחר', desc: 'משימות שלא בוצעו עוברות למחר בשעה שבחרת, עם מונה דחיות' },
  { key: 'tips', label: 'טיפים לפי תפקיד', desc: 'טיפ יומי קצר למנהל, ליזם ולסטודנט' },
  { key: 'renewals', label: 'מרכז תוקף', desc: 'רישיון, ביטוח, טסט ודרכון, עם התראה לפני שפג' },
  { key: 'heatStrip', label: 'פס עומס שעתי', desc: 'במסך היום, לפי משימות עם שעה' },
  { key: 'habits', label: 'הרגלים', desc: 'משבצת טבעות במסך היום' },
  { key: 'study', label: 'לימודים', desc: 'פלטפורמת לימודים עם סוכן, שיבוץ ומצב שבוע מבחנים' },
  { key: 'dev', label: 'פיתוח אישי', desc: 'עולם משימות נפרד' },
  { key: 'projects', label: 'פרויקטים', desc: 'מעקב עם רמזור וצעד הבא' },
  { key: 'people', label: 'אנשים', desc: 'פרופילים, סגירת לולאה וקשר כהרגל' },
  { key: 'money', label: 'כסף', desc: 'פלטפורמת ניהול הכסף' },
  { key: 'health', label: 'בריאות וכושר', desc: 'תרופות, אימונים, שינה, תורים. נשמר רק במכשיר' },
  { key: 'summary', label: 'סיכום ערב', desc: 'כפתור סיכום במסך היום מ-18:00' },
  { key: 'ai', label: 'עוזר AI', desc: 'שפיכת מוח, פירוק משימה, קבלות וניתוח כסף. דורש מפתח Anthropic בתשלום' },
];
const ICONS: Record<string, string> = {"rollover": "↻", "tips": "💡", "renewals": "📄", "heatStrip": "▦", "habits": "◎", "study": "🎓", "dev": "🌱", "projects": "🚦", "people": "👥", "money": "₪", "health": "♥", "summary": "🌙", "ai": "✦"};
export const ROLES = [{ key: 'manager', label: 'מנהל' }, { key: 'founder', label: 'יזם' }, { key: 'student', label: 'סטודנט' }];
const PRESET_LABELS = [
  { k: 'simple', l: 'פשוט' },
  { k: 'balanced', l: 'מאוזן' },
  { k: 'all', l: 'הכול' },
] as const;

/** Core principle: every feature has an on/off switch. */
export function SettingsScreen() {
  const { state, dispatch } = useStore();
  const st = state.settings;
  const rel = st.holidays ?? ['jewish'];
  const roles = st.roles ?? [];
  const toggle = (list: string[], k: string) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]);
  const saveWork = () => {
    const geo = typeof navigator !== 'undefined' ? navigator.geolocation : undefined;
    geo?.getCurrentPosition((p) => dispatch({ type: 'patchSettings', patch: { workPlace: { lat: p.coords.latitude, lon: p.coords.longitude } } }));
  };
  return (
    <ScrollView contentContainerStyle={s.page}>
      <T style={s.h1}>הגדרות</T>
      <View style={s.card}>
        <T style={{ fontWeight: '800', marginBottom: 8 }}>כמה אפליקציה?</T>
        <Row style={{ gap: 6 }}>
          {PRESET_LABELS.map((p) => (
            <Pressable key={p.k} onPress={() => dispatch({ type: 'applyPreset', preset: p.k })} style={[s.preset, state.preset === p.k && { backgroundColor: colors.ink, borderColor: colors.ink }]} accessibilityRole="radio" accessibilityState={{ selected: state.preset === p.k }}>
              <T style={{ textAlign: 'center', fontWeight: '800', color: state.preset === p.k ? '#fff' : colors.ink }}>{p.l}</T>
            </Pressable>
          ))}
        </Row>
        <T style={{ fontSize: 12, color: colors.muted, marginTop: 6 }}>ערכה מדליקה פיצ׳רים. מתחת אפשר להוסיף או לכבות כל אחד.</T>
      </View>

      <View style={s.card}>
        <T style={{ fontWeight: '800', marginBottom: 8 }}>כוונון</T>
        <T style={s.label}>סוף היום (גלגול למחר)</T>
        <Row style={{ gap: 6, flexWrap: 'wrap' }}>
          {[20, 21, 22, 23].map((h) => <Chip key={h} label={`${h}:00`} active={st.rolloverHour === h} onPress={() => dispatch({ type: 'patchSettings', patch: { rolloverHour: h } })} />)}
        </Row>
        <T style={s.label}>חגים ומועדים</T>
        <Row style={{ gap: 6, flexWrap: 'wrap' }}>
          {RELIGIONS.map((r) => <Chip key={r.key} label={r.label} active={rel.includes(r.key)} onPress={() => dispatch({ type: 'patchSettings', patch: { holidays: toggle(rel, r.key) } })} />)}
        </Row>
        <T style={s.label}>התפקידים שלי (לטיפים)</T>
        <Row style={{ gap: 6, flexWrap: 'wrap' }}>
          {ROLES.map((r) => <Chip key={r.key} label={r.label} active={roles.includes(r.key)} onPress={() => dispatch({ type: 'patchSettings', patch: { roles: toggle(roles, r.key) } })} />)}
        </Row>
        <T style={s.label}>מצב חנות / בית</T>
        <Row style={{ gap: 6, flexWrap: 'wrap' }}>
          <Chip label={st.workPlace ? 'מיקום העבודה נשמר ✓ (לעדכן)' : 'אני בעבודה עכשיו: שמור מיקום'} active={!!st.workPlace} onPress={saveWork} />
          {st.workPlace && <Chip label="מחק" onPress={() => dispatch({ type: 'patchSettings', patch: { workPlace: undefined } })} />}
        </Row>
        <T style={{ fontSize: 11, color: colors.muted }}>כשאתה ליד העבודה, עבודה מוצגת ראשונה. בבית, אישי ראשון. המיקום נשמר רק במכשיר.</T>
      </View>

      <View style={s.grid}>
        {FEATURES.map((f) => {
          const on = !!st.features[f.key];
          return (
            <Pressable key={f.key} onPress={() => dispatch({ type: 'toggleFeature', key: f.key })} style={[s.fcard, on && { borderColor: colors.ink }]} accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={f.label}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ fontSize: 20 }}>{ICONS[f.key] ?? '•'}</T>
                <View style={[s.dot, on && { backgroundColor: '#34C77B', borderColor: '#34C77B' }]}>{on && <T style={{ color: '#fff', fontSize: 10, textAlign: 'center', fontWeight: '800' }}>✓</T>}</View>
              </Row>
              <T style={{ fontWeight: '800', marginTop: 6 }}>{f.label}</T>
              <T style={{ fontSize: 11, color: colors.muted }}>{f.desc}</T>
            </Pressable>
          );
        })}
      </View>
      <SiriSettings />
      <SecuritySettings />
      <NotifySettings />
      <CloudSettings />
    </ScrollView>
  );
}

export function SoonScreen({ title, items }: { title: string; items: string[] }) {
  return (
    <ScrollView contentContainerStyle={s.page}>
      <T style={s.h1}>{title}</T>
      <T style={{ color: colors.muted }}>בשלב הבא. מה שאושר באפיון:</T>
      {items.map((i) => <View key={i} style={s.card}><T>{i}</T></View>)}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 6, ...shadow },
  preset: { flex: 1, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a', marginTop: 6 },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 },
  fcard: { width: '48%', flexGrow: 1, backgroundColor: '#fff', borderRadius: 16, padding: 12, borderWidth: 1.5, borderColor: 'transparent', ...shadow },
  dot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: colors.line, justifyContent: 'center' },
});
