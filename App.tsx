import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { I18nManager, Platform, Pressable, SafeAreaView, StyleSheet, View } from 'react-native';
import { T } from './src/components/ui';
import { HabitsScreen } from './src/screens/HabitsScreen';
import { PeopleScreen, SettingsScreen } from './src/screens/MoreScreens';
import { TodayScreen } from './src/screens/TodayScreen';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { MoneyScreen } from './src/money/MoneyScreen';
import { MoneyProvider } from './src/money/store';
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
        {tab === 'calendar' && <CalendarScreen />}
        {tab === 'money' && <MoneyScreen />}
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
      <MoneyProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar style="dark" />
        <Shell />
      </SafeAreaView>
      </MoneyProvider>
    </StoreProvider>
  );
}

const s = StyleSheet.create({
  nav: { flexDirection: 'row-reverse', borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: '#fff', paddingVertical: 8 },
  navItem: { flex: 1, alignItems: 'center', gap: 3 },
  navDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  navT: { fontSize: 12, color: colors.muted, textAlign: 'center' },
});
