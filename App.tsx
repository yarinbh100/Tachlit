import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { I18nManager, Platform, Pressable, SafeAreaView, StyleSheet, View } from 'react-native';
import { T } from './src/components/ui';
import { HabitsScreen } from './src/screens/HabitsScreen';
import { SettingsScreen } from './src/screens/MoreScreens';
import { PeopleScreen } from './src/screens/PeopleScreen';
import { ProjectsScreen } from './src/screens/ProjectsScreen';
import { Onboarding } from './src/screens/Onboarding';
import { EveningSummary } from './src/screens/Summary';
import { TodayScreen } from './src/screens/TodayScreen';
import { CalendarScreen } from './src/screens/CalendarScreen';
import { MoneyScreen } from './src/money/MoneyScreen';
import { MoneyProvider } from './src/money/store';
import { CloudProvider } from './src/cloud/cloud';
import { StoreProvider, useStore } from './src/store/store';
import { colors } from './src/theme';

// Layout is mirrored by hand (row-reverse, right-aligned text), so the system RTL flip must stay off
// to look the same on every device and on the web.
if (Platform.OS !== 'web') {
  I18nManager.allowRTL(false);
  I18nManager.forceRTL(false);
}

type Tab = 'today' | 'calendar' | 'habits' | 'people' | 'money' | 'projects' | 'settings';
const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: 'היום' },
  { key: 'calendar', label: 'יומן' },
  { key: 'habits', label: 'הרגלים' },
  { key: 'people', label: 'אנשים' },
  { key: 'money', label: 'כסף' },
  { key: 'projects', label: 'פרויקטים' },
  { key: 'settings', label: 'הגדרות' },
];

function Shell() {
  const { ready, state } = useStore();
  const [tab, setTab] = useState<Tab>('today');
  const [summary, setSummary] = useState(false);
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (!state.onboarded && state.tasks.length === 0) return <Onboarding />;
  const f = state.settings.features;
  const tabs = TABS.filter((t) => (t.key !== 'money' || f.money) && (t.key !== 'projects' || f.projects) && (t.key !== 'people' || f.people) && (t.key !== 'habits' || f.habits));
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {tab === 'today' && <TodayScreen onOpenHabits={() => setTab('habits')} onSummary={f.summary ? () => setSummary(true) : undefined} />}
        {tab === 'habits' && <HabitsScreen />}
        {tab === 'people' && <PeopleScreen />}
        {tab === 'projects' && <ProjectsScreen />}
        {tab === 'settings' && <SettingsScreen />}
        {tab === 'calendar' && <CalendarScreen />}
        {tab === 'money' && <MoneyScreen />}
      </View>
      <View style={s.nav}>
        {tabs.map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={s.navItem}>
            <View style={[s.navDot, tab === t.key && { backgroundColor: colors.ink }]} />
            <T style={[s.navT, tab === t.key && { color: colors.ink, fontWeight: '700' }]}>{t.label}</T>
          </Pressable>
        ))}
      </View>
      <EveningSummary visible={summary} onClose={() => setSummary(false)} />
    </View>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <MoneyProvider>
        <CloudProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar style="dark" />
        <Shell />
      </SafeAreaView>
        </CloudProvider>
      </MoneyProvider>
    </StoreProvider>
  );
}

const s = StyleSheet.create({
  nav: { flexDirection: 'row-reverse', borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: '#fff', paddingVertical: 8 },
  navItem: { flex: 1, alignItems: 'center', gap: 3 },
  navDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'transparent' },
  navT: { fontSize: 11, color: colors.muted, textAlign: 'center' },
});
