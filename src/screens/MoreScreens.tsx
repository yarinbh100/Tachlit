import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Row, T } from '../components/ui';
import { useStore } from '../store/store';
import { colors } from '../theme';

const FEATURES: { key: string; label: string; desc: string }[] = [
  { key: 'rollover', label: 'גלגול אוטומטי למחר', desc: 'משימות שלא בוצעו עוברות למחר ב-22:00, עם מונה דחיות' },
  { key: 'heatStrip', label: 'פס עומס שעתי', desc: 'במסך היום, לפי משימות עם שעה' },
  { key: 'habits', label: 'הרגלים', desc: 'משבצת טבעות במסך היום' },
  { key: 'study', label: 'לימודים', desc: 'עולם משימות נפרד' },
  { key: 'dev', label: 'פיתוח אישי', desc: 'עולם משימות נפרד' },
];

/** Core principle: every feature has an on/off switch. */
export function SettingsScreen() {
  const { state, dispatch } = useStore();
  return (
    <ScrollView contentContainerStyle={s.page}>
      <T style={s.h1}>הגדרות</T>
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
      <T style={{ fontSize: 12, color: colors.muted, marginTop: 10 }}>
        הנתונים נשמרים כרגע רק במכשיר הזה. סנכרון בין מכשירים יגיע בשלב הבא.
      </T>
    </ScrollView>
  );
}

export function PeopleScreen() {
  const { state } = useStore();
  return (
    <ScrollView contentContainerStyle={s.page}>
      <T style={s.h1}>אנשים</T>
      <T style={{ fontSize: 12, color: colors.muted }}>אנשים נוצרים מתוך משימות. פרופיל מלא יגיע בשלב הבא.</T>
      {state.people.length === 0 && <T style={{ marginTop: 16 }}>עוד אין. כשמוסיפים אדם למשימה, הוא מופיע כאן.</T>}
      {state.people.map((p) => {
        const open = state.tasks.filter((t) => t.personId === p.id && !t.done);
        return (
          <View key={p.id} style={s.card}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ fontWeight: '700', fontSize: 16 }}>{p.name}</T>
              <T style={{ fontSize: 12, color: colors.muted }}>{open.length} פתוחות</T>
            </Row>
            {open.slice(0, 3).map((t) => <T key={t.id} style={{ fontSize: 13, marginTop: 4 }}>· {t.title}</T>)}
          </View>
        );
      })}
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
});
