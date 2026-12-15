import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Row, T } from '../components/ui';
import { useStore } from '../store/store';
import { colors } from '../theme';
import { CloudSettings } from '../cloud/CloudSettings';

const FEATURES: { key: string; label: string; desc: string }[] = [
  { key: 'rollover', label: 'גלגול אוטומטי למחר', desc: 'משימות שלא בוצעו עוברות למחר ב-22:00, עם מונה דחיות' },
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
const PRESET_LABELS = [
  { k: 'simple', l: 'פשוט' },
  { k: 'balanced', l: 'מאוזן' },
  { k: 'all', l: 'הכול' },
] as const;

/** Core principle: every feature has an on/off switch. */
export function SettingsScreen() {
  const { state, dispatch } = useStore();
  return (
    <ScrollView contentContainerStyle={s.page}>
      <T style={s.h1}>הגדרות</T>
      <View style={s.card}>
        <T style={{ fontWeight: '700', marginBottom: 6 }}>ערכה</T>
        <Row style={{ gap: 6 }}>
          {PRESET_LABELS.map((p) => (
            <Pressable key={p.k} onPress={() => dispatch({ type: 'applyPreset', preset: p.k })} style={[s.preset, state.preset === p.k && { backgroundColor: colors.ink }]}>
              <T style={{ textAlign: 'center', fontWeight: '700', color: state.preset === p.k ? '#fff' : colors.ink }}>{p.l}</T>
            </Pressable>
          ))}
        </Row>
        <T style={{ fontSize: 12, color: colors.muted, marginTop: 6 }}>ערכה מדליקה פיצ׳רים. מתחת אפשר להוסיף או לכבות כל אחד.</T>
      </View>
      {FEATURES.map((f) => (
        <View key={f.key} style={s.card}>
          <Row style={{ gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontWeight: '700' }}>{f.label}</T>
              <T style={{ fontSize: 12, color: colors.muted }}>{f.desc}</T>
            </View>
            <Switch value={!!state.settings.features[f.key]} onValueChange={() => dispatch({ type: 'toggleFeature', key: f.key })} />
          </Row>
        </View>
      ))}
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
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 12 },
  preset: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: colors.line },
});
