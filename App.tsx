import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Animated, I18nManager, PanResponder, ScrollView, Platform, Pressable, SafeAreaView, StyleSheet, View } from 'react-native';
import { T } from './src/components/ui';
import { BootDone, bootLeft, hasBoot, isNight, NIGHT_BG, Splash } from './src/components/Splash';
import { QuickItem, TabBar, useScrollFold } from './src/components/TabBar';
import { askQuick } from './src/components/quick';
import { Capture } from './src/components/Capture';
import { pickedDay } from './src/store/pickedDay';
import { primeVoice } from './src/components/voice';
import { useUrgent } from './src/components/urgent';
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
const SEEN_KEY = 'tachlit/tabbar/seen';

/** On the web, a swipe that starts inside a sideways scroller, a slider or a field belongs to it, not to the tabs. */
let swipeBlocked = false;
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.addEventListener('touchstart', (e) => {
    swipeBlocked = false;
    for (let el = e.target as HTMLElement | null; el && el !== document.body; el = el.parentElement) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.getAttribute?.('role') === 'slider') { swipeBlocked = true; return; }
      if (el.scrollWidth > el.clientWidth + 4) {
        const ox = getComputedStyle(el).overflowX;
        if (ox === 'auto' || ox === 'scroll') { swipeBlocked = true; return; }
      }
    }
  }, { capture: true, passive: true });
}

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
  const urgentSig = useUrgent();
  const [seen, setSeen] = useState<Record<string, string>>({});
  useEffect(() => { AsyncStorage.getItem(SEEN_KEY).then((v) => { if (v) setSeen(JSON.parse(v)); }).catch(() => {}); }, []);
  const barKey = MORE.some((m) => m.key === tab) ? 'more' : tab;
  useEffect(() => {
    const sig = urgentSig[barKey];
    if (sig && seen[barKey] !== sig) {
      const next = { ...seen, [barKey]: sig };
      setSeen(next);
      AsyncStorage.setItem(SEEN_KEY, JSON.stringify(next)).catch(() => {});
    }
  }, [barKey, urgentSig[barKey]]);
  const folded = useScrollFold(tab);
  const [capture, setCapture] = useState(false);
  const [captureDay, setCaptureDay] = useState<string>();
  // Replay the plus's opening animation when the app comes back to the front (a home-screen app is rarely reloaded).
  const [launch, setLaunch] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const on = () => { if (document.visibilityState === 'visible') setLaunch((n) => n + 1); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  const [saved, setSaved] = useState<string>();
  useEffect(() => { if (!saved) return; const t = setTimeout(() => setSaved(undefined), 2200); return () => clearTimeout(t); }, [saved]);
  const slide = React.useRef(new Animated.Value(0)).current;
  const prevIdx = React.useRef(0);
  const tabsRef = React.useRef<{ key: Tab; label: string }[]>([]);
  const go = (k: Tab) => {
    const list = tabsRef.current;
    const from = prevIdx.current, to = list.findIndex((t) => t.key === k);
    if (to >= 0 && to !== from) {
      // Right to left: the next tab comes in from the left.
      slide.setValue(to > from ? -28 : 28);
      Animated.spring(slide, { toValue: 0, friction: 9, tension: 120, useNativeDriver: Platform.OS !== 'web' }).start();
      prevIdx.current = to;
    }
    setTab(k);
  };
  const goRef = React.useRef(go);
  goRef.current = go;
  const swipe = React.useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => !swipeBlocked && Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2.2,
    onPanResponderRelease: (_, g) => {
      if (Math.abs(g.dx) < 60 && Math.abs(g.vx) < 0.5) return;
      const list = tabsRef.current;
      const i = prevIdx.current;
      // Finger to the right = the next tab (it sits to the left).
      const j = i + (g.dx > 0 ? 1 : -1);
      if (j >= 0 && j < list.length) goRef.current(list[j].key);
    },
  })).current;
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
  if (!state.onboarded && state.tasks.length === 0) return <View style={{ flex: 1, backgroundColor: colors.bg }}><BootDone /><KeepWarning /><Onboarding /></View>;
  const f = state.settings.features;
  const tabs = TABS.filter((t) => (t.key !== 'money' || f.money) && (t.key !== 'projects' || f.projects) && (t.key !== 'people' || f.people) && (t.key !== 'habits' || f.habits) && (t.key !== 'study' || f.study) && (t.key !== 'health' || f.health !== false));
  const more = MORE.filter((t) => (t.key !== 'biz' || f.biz !== false) && (t.key !== 'projects' || f.projects) && (t.key !== 'people' || f.people) && (t.key !== 'renewals' || f.renewals !== false));
  const inMore = more.some((m) => m.key === tab) || tab === 'more';
  tabsRef.current = tabs;
  prevIdx.current = Math.max(0, tabs.findIndex((t) => t.key === (inMore ? 'more' : tab)));
  const urgent: Partial<Record<string, boolean>> = {};
  for (const t of tabs) { const sig = urgentSig[t.key]; urgent[t.key] = !!sig && seen[t.key] !== sig; }
  const jump = (k: Tab, action?: string) => () => { go(k); if (action) setTimeout(() => askQuick(action), 0); };
  const quick = (k: string): QuickItem[] => {
    switch (k) {
      case 'today': return [{ label: 'משימה חדשה', run: jump('today', 'today:add') }, { label: 'להגיד בקול', run: jump('today', 'today:voice') }, { label: 'מה נכנס עכשיו?', run: jump('today', 'today:fit') }];
      case 'calendar': return [{ label: 'אירוע חדש', run: jump('calendar', 'cal:add') }, { label: 'משמרות', run: jump('calendar', 'cal:shifts') }];
      case 'study': return [{ label: 'סשן פוקוס', run: jump('study', 'study:focus') }, { label: 'מבחנים', run: jump('study', 'study:exams') }];
      case 'habits': return [{ label: 'הרגל חדש', run: jump('habits', 'habits:add') }];
      case 'money': return [{ label: 'הוצאה חדשה', run: jump('money', 'money:add') }, { label: 'תנועות', run: jump('money', 'money:tx') }];
      case 'health': return [{ label: 'תרופות', run: jump('health', 'health:meds') }, { label: 'אימון', run: jump('health', 'health:work') }, { label: 'תור לרופא', run: jump('health', 'health:appt') }, { label: 'שעון מעורר', run: jump('health', 'health:sleep') }];
      case 'more': return [{ label: 'תיבת איסוף', run: jump('inbox') }, { label: 'חיפוש בהיסטוריה', run: jump('search') }, { label: 'הגדרות', run: jump('settings') }].filter((q) => q.label !== 'תיבת איסוף' || more.some((m) => m.key === 'inbox'));
      default: return [];
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <BootDone />
      <KeepWarning />
      <Animated.View style={{ flex: 1, transform: [{ translateX: slide }] }} {...swipe.panHandlers}>
        {tab === 'today' && <TodayScreen onMorning={f.morning !== false ? () => setMorning(true) : undefined} planSignal={planSignal} onOpenInbox={() => setTab('inbox')} onOpenHabits={() => go('habits')} onSummary={f.summary ? () => setSummary(true) : undefined} />}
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
      </Animated.View>
      <TabBar tabs={tabs} active={inMore ? 'more' : tab} onSelect={(k) => go(k as Tab)} urgent={urgent} compact={folded} quick={quick} onPlus={() => { primeVoice(); setCaptureDay(pickedDay()); setCapture(true); }} launch={launch} hold={morning || summary} />
      <Capture visible={capture} day={captureDay} onClose={() => setCapture(false)} onSaved={setSaved} />
      {saved && (
        <View style={s.toast} pointerEvents="none"><T style={{ color: '#fff', fontWeight: '700' }}>{saved}</T></View>
      )}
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
      {/* On the iPhone home screen app the strip under the tab bar (home indicator) takes this color, so it matches the white bar. */}
      <SafeAreaView style={{ flex: 1, backgroundColor: Platform.OS === 'web' ? '#fff' : colors.bg }}>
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
});
