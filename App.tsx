import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { I18nManager, Platform, Pressable, SafeAreaView, StyleSheet, View } from 'react-native';
import { T } from './src/components/ui';
import { HabitsScreen } from './src/screens/HabitsScreen';
import { PeopleScreen, SettingsScreen, SoonScreen } from './src/screens/MoreScreens';
import { TodayScreen } from './src/screens/TodayScreen';
import { StoreProvider, useStore } from './src/store/store';
import { colors } from './src/theme';

// Layout is mirrored by hand (row-reverse, right-aligned text), so the system RTL flip must stay off
// to look the same on every device and on the web.
if (Platform.OS !== 'web') {
  I18nManager.allowRTL(false);
  I18nManager.forceRTL(false);
}

type Tab = 'today' | 'calendar' | 'habits' | 'people' | 'money' | 'settings';
const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: 'היום' },
  { key: 'calendar', label: 'יומן' },
  { key: 'habits', label: 'הרגלים' },
  { key: 'people', label: 'אנשים' },
  { key: 'money', label: 'כסף' },
  { key: 'settings', label: 'הגדרות' },
];

function Shell() {
  const { ready } = useStore();
  const [tab, setTab] = useState<Tab>('today');
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {tab === 'today' && <TodayScreen onOpenHabits={() => setTab('habits')} />}
        {tab === 'habits' && <HabitsScreen />}
        {tab === 'people' && <PeopleScreen />}
        {tab === 'settings' && <SettingsScreen />}
        {tab === 'calendar' && <SoonScreen title="יומן" items={['סנכרון Google ו-Apple', 'אירוע חדש (סקיצה 12)', 'חגים לפי דת']} />}
        {tab === 'money' && (
          <SoonScreen title="כסף" items={['מסך בית: פנוי באמת עד החיוב הבא', 'הוצאות קבועות', 'הכנסה מול הוצאה', 'מפת חום הוצאות', 'סקירה חודשית מול הקודם', 'השקעות והפרשה', 'מד שקט כלכלי', 'רווחיות למכונה ב-Juice Lab', 'אירועים ומתנות', 'מה אם', 'אתגר חודשי', 'רישום מהיר ותובנות']} />
        )}
      </View>
      <View style={s.nav}>
        {TABS.map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={s.navItem}>
            <View style={[s.navDot, tab === t.key && { backgroundColor: colors.ink }]} />
            <T style={[s.navT, tab === t.key && { color: colors.ink, fontWeight: '700' }]}>{t.label}</T>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar style="dark" />
        <Shell />
      </SafeAreaView>
    </StoreProvider>
  );
}

const s = StyleSheet.create({
  nav: { flexDirection: 'row-reverse', borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: '#fff', paddingVertical: 8 },
  navItem: { flex: 1, alignItems: 'center', gap: 3 },
  navDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  navT: { fontSize: 12, color: colors.muted, textAlign: 'center' },
});
