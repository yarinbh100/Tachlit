import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { I18nManager, ScrollView, Platform, Pressable, SafeAreaView, StyleSheet, View } from 'react-native';
import { T } from './src/components/ui';
import { BootDone, bootLeft, hasBoot, isNight, NIGHT_BG, Splash } from './src/components/Splash';
import { TabIcon } from './src/components/Icons';
import { RenewalsScreen, SearchScreen } from './src/screens/Centers';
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
import { StudyProvider } from './src/study/store';
import { HealthProvider } from './src/health/store';
import { HealthScreen } from './src/health/HealthScreen';
import { StudyScreen } from './src/study/StudyScreen';
import { CloudProvider, useCloud } from './src/cloud/cloud';
import { Welcome } from './src/cloud/Welcome';
import AsyncStorage from './src/platform/secure';
import { PushScheduler, registerSW } from './src/notify/push';
import { LockGate } from './src/platform/Lock';
import { InboxScreen } from './src/screens/Planner';
import { BizScreen } from './src/biz/BizScreen';
import { MorningScreen } from './src/morning/MorningScreen';
import { morningDue } from './src/morning/morning';
import { GcalSync } from './src/cloud/GcalCards';
import { APP_URL, ShareInstallCard } from './src/platform/Install';
import { inArtifact, mirrorStatus } from './src/platform/mirror';
import { useLinkCapture } from './src/notify/siri';
import { StoreProvider, useStore } from './src/store/store';
import { colors, shadow } from './src/theme';

// Layout is mirrored by hand (row-reverse, right-aligned text), so the system RTL flip must stay off
// to look the same on every device and on the web.
if (Platform.OS !== 'web') {
  I18nManager.allowRTL(false);
  I18nManager.forceRTL(false);
}

type Tab = 'biz' | 'today' | 'calendar' | 'study' | 'habits' | 'people' | 'money' | 'health' | 'projects' | 'settings' | 'more' | 'renewals' | 'search' | 'inbox' | 'plan';
const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: 'היום' },
  { key: 'calendar', label: 'יומן' },
  { key: 'study', label: 'לימודים' },
  { key: 'habits', label: 'הרגלים' },
  { key: 'money', label: 'כסף' },
  { key: 'health', label: 'בריאות' },
  { key: 'more', label: 'עוד' },
];
/** Behind "עוד", so the bottom bar stays readable on a phone. */
const MORE: { key: Tab; label: string; desc: string }[] = [
  { key: 'biz', label: 'עסקים', desc: 'Juice Lab ותומר לנדאו, בנפרד מהפרטי' },
  { key: 'inbox', label: 'תיבת איסוף', desc: 'זורקים בלי תאריך, ממיינים אחר כך' },
  { key: 'plan' as Tab, label: 'תכנון שבועי', desc: 'רבע שעה בראשון, ויש שבוע' },
  { key: 'people', label: 'אנשים', desc: 'עם מי צריך לדבר, ומה פתוח מולו' },
  { key: 'projects', label: 'פרויקטים', desc: 'מה זז ומה נתקע' },
  { key: 'renewals', label: 'מרכז תוקף', desc: 'רישיונות, ביטוחים, טסט ודרכון' },
  { key: 'search', label: 'חיפוש בהיסטוריה', desc: '"מתי עשיתי ספירת מלאי לאחרונה?"' },
  { key: 'settings', label: 'הגדרות', desc: 'מה מופיע, גיבוי ונעילה' },
];

const WELCOME_KEY = 'tachlit/welcome/done';

function Shell() {
  const { ready, state } = useStore();
  const [tab, setTab] = useState<Tab>('today');
  const [summary, setSummary] = useState(false);
  const [intro, setIntro] = useState(true);
  const cloud = useCloud();
  // Landing/sign-in shows until the person signs in or picks "continue without an account".
  const [welcome, setWelcome] = useState<'wait' | 'show' | 'done'>('wait');
  useEffect(() => { AsyncStorage.getItem(WELCOME_KEY).then((v) => setWelcome(v ? 'done' : 'show')).catch(() => setWelcome('show')); }, []);
  const [authWaitOver, setAuthWaitOver] = useState(false);
  useEffect(() => { const t = setTimeout(() => setAuthWaitOver(true), 2500); return () => clearTimeout(t); }, []);
  const [keyLater, setKeyLater] = useState(false);
  const finishWelcome = () => { AsyncStorage.setItem(WELCOME_KEY, '1').catch(() => {}); setWelcome('done'); };
  const captured = useLinkCapture();
  const [planSignal, setPlanSignal] = useState(0);
  const [morning, setMorning] = useState(false);
  const shown = React.useRef(false);
  useEffect(() => {
    if (shown.current || intro || !ready || !state.onboarded) return;
    shown.current = true;
    if (morningDue(state, new Date())) setMorning(true);
  }, [intro, ready, state.onboarded]);
  // On the web the opening animation is already playing from index.html; wait only for what's left of it.
  useEffect(() => { if (!hasBoot) return; const t = setTimeout(() => setIntro(false), bootLeft()); return () => clearTimeout(t); }, []);
  if (intro) return hasBoot ? <View style={{ flex: 1 }} /> : <Splash onDone={() => setIntro(false)} />;
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (welcome === 'wait' || (welcome === 'show' && !cloud.authReady && !authWaitOver)) return <View style={{ flex: 1, backgroundColor: isNight() ? NIGHT_BG : '#fff' }} />;
  const needPass = !!cloud.session && cloud.needsKey && cloud.oauth && !keyLater;
  if ((welcome === 'show' && !cloud.session) || needPass) return <><BootDone /><Welcome onDone={() => { if (needPass) setKeyLater(true); finishWelcome(); }} /></>;
  if (!state.onboarded && state.tasks.length === 0) return <View style={{ flex: 1 }}><BootDone /><KeepWarning /><Onboarding /></View>;
  const f = state.settings.features;
  const tabs = TABS.filter((t) => (t.key !== 'money' || f.money) && (t.key !== 'projects' || f.projects) && (t.key !== 'people' || f.people) && (t.key !== 'habits' || f.habits) && (t.key !== 'study' || f.study) && (t.key !== 'health' || f.health !== false));
  const more = MORE.filter((t) => (t.key !== 'biz' || f.biz !== false) && (t.key !== 'projects' || f.projects) && (t.key !== 'people' || f.people) && (t.key !== 'renewals' || f.renewals !== false));
  const inMore = more.some((m) => m.key === tab) || tab === 'more';
  return (
    <View style={{ flex: 1 }}>
      <BootDone />
      <KeepWarning />
      <View style={{ flex: 1 }}>
        {tab === 'today' && <TodayScreen onMorning={f.morning !== false ? () => setMorning(true) : undefined} planSignal={planSignal} onOpenInbox={() => setTab('inbox')} onOpenHabits={() => setTab('habits')} onSummary={f.summary ? () => setSummary(true) : undefined} />}
        {tab === 'habits' && <HabitsScreen />}
        {tab === 'people' && <PeopleScreen />}
        {tab === 'projects' && <ProjectsScreen />}
        {tab === 'settings' && <SettingsScreen />}
        {tab === 'calendar' && <CalendarScreen />}
        {tab === 'money' && <MoneyScreen />}
        {tab === 'study' && <StudyScreen />}
        {tab === 'health' && <HealthScreen />}
        {tab === 'renewals' && <RenewalsScreen />}
        {tab === 'search' && <SearchScreen />}
        {tab === 'inbox' && <InboxScreen />}
        {tab === 'biz' && <BizScreen />}
        {tab === 'more' && (
          <ScrollView contentContainerStyle={{ padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
            <T style={{ fontSize: 26, fontWeight: '800' }}>עוד</T>
            <ShareInstallCard />
            {more.map((m) => (
              <Pressable key={m.key} onPress={() => { if (m.key === 'plan') { setTab('today'); setPlanSignal(Date.now()); } else setTab(m.key); }} style={{ backgroundColor: '#fff', borderRadius: 18, padding: 16, gap: 2, ...shadow }} accessibilityRole="button">
                <T style={{ fontWeight: '800', fontSize: 16 }}>{m.label}</T>
                <T style={{ fontSize: 12, color: colors.muted }}>{m.desc}</T>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </View>
      <View style={s.nav}>
        {tabs.map((t) => (
          <Pressable key={t.key} onPress={() => setTab(t.key)} style={s.navItem} accessibilityRole="tab" accessibilityLabel={t.label} accessibilityState={{ selected: tab === t.key || (t.key === 'more' && inMore) }}>
            <View style={[s.navPill, (tab === t.key || (t.key === 'more' && inMore)) && { backgroundColor: colors.soft }]}>
              <TabIcon name={t.key} color={tab === t.key || (t.key === 'more' && inMore) ? colors.ink : colors.muted} />
            </View>
            <T style={[s.navT, (tab === t.key || (t.key === 'more' && inMore)) && { color: colors.ink, fontWeight: '700' }]}>{t.label}</T>
          </Pressable>
        ))}
      </View>
      {captured && (
        <View style={s.toast} pointerEvents="none"><T style={{ color: '#fff', fontWeight: '700' }}>{captured}</T></View>
      )}
      <EveningSummary visible={summary} onClose={() => setSummary(false)} />
      <MorningScreen visible={morning} onClose={() => setMorning(false)} />
      <GcalSync />
    </View>
  );
}

registerSW();

/** Inside Claude, when the viewer can't keep data, say so and point to the real address. */
function KeepWarning() {
  if (!inArtifact() || mirrorStatus === 'ok') return null;
  return (
    <Pressable onPress={() => { try { window.open(APP_URL, '_blank'); } catch {} }} style={{ backgroundColor: '#FDECEA', padding: 10 }} accessibilityRole="link">
      <T style={{ color: '#B42318', fontWeight: '800', fontSize: 13 }}>שים לב: כאן הנתונים לא נשמרים</T>
      <T style={{ color: '#55525a', fontSize: 12 }}>כדאי לפתוח את tachlit.pages.dev בספארי ולהוסיף למסך הבית. שם הכול נשמר.</T>
    </Pressable>
  );
}

export default function App() {
  return (
    <LockGate>
    <StoreProvider>
      <MoneyProvider>
        <StudyProvider>
        <HealthProvider>
        <CloudProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <StatusBar style="dark" />
        <Shell />
        <PushScheduler />
      </SafeAreaView>
        </CloudProvider>
        </HealthProvider>
        </StudyProvider>
      </MoneyProvider>
    </StoreProvider>
    </LockGate>
  );
}

const s = StyleSheet.create({
  toast: { position: 'absolute', top: 16, right: 16, left: 16, backgroundColor: colors.ink, borderRadius: 14, padding: 14, alignItems: 'center' },
  nav: { flexDirection: 'row-reverse', borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: '#fff', paddingTop: 6, paddingBottom: 8 },
  navItem: { flex: 1, alignItems: 'center', gap: 2, minHeight: 44 },
  navPill: { paddingHorizontal: 12, paddingVertical: 3, borderRadius: 999 },
  navT: { fontSize: 11, color: colors.muted, textAlign: 'center' },
});
