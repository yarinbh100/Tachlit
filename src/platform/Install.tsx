import React, { useEffect, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { Btn, Row, T } from '../components/ui';
import AsyncStorage from './secure';
import { colors, shadow } from '../theme';

export const APP_URL = 'https://tachlit.pages.dev';
const web = Platform.OS === 'web' && typeof window !== 'undefined';
const HIDE = 'tachlit/install/hidden';

// Chrome/Android/desktop offer a real install prompt; keep it from the moment the page loads.
let deferred: any = null;
const subs = new Set<() => void>();
if (web) {
  window.addEventListener('beforeinstallprompt', (e: any) => { e.preventDefault(); deferred = e; subs.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; subs.forEach((f) => f()); });
}

export const standalone = () => web && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);
const ios = () => web && /iPhone|iPad|iPod/.test(navigator.userAgent);
const inClaude = () => web && !location.hostname.endsWith('pages.dev') && location.hostname !== 'localhost';

export async function shareApp(): Promise<string | undefined> {
  const data = { title: 'Tachlit · תכלית', text: 'אפליקציית המשימות שלי: לא רק לעשות, אלא לדעת בשביל מה.', url: APP_URL };
  try {
    if ((navigator as any).share) { await (navigator as any).share(data); return undefined; }
    await navigator.clipboard.writeText(APP_URL);
    return 'הקישור הועתק ✓';
  } catch { return undefined; }
}

function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((x) => x + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return { canPrompt: !!deferred, installed: standalone() };
}

/** Steps for iPhone, or the native prompt elsewhere. */
export function InstallSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { canPrompt } = useInstall();
  const install = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; onClose(); };
  const step = (n: number, icon: string, t: string) => (
    <Row key={n} style={{ gap: 10, alignItems: 'center' }}>
      <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' }}><T style={{ fontSize: 16 }}>{icon}</T></View>
      <T style={{ flex: 1, fontSize: 14 }}>{t}</T>
    </Row>
  );
  return (
    <Sheet visible={visible} onClose={onClose} title="הוספה למסך הבית">
      {inClaude() ? (
        <>
          <T style={{ fontSize: 13 }}>כדי להתקין, צריך לפתוח את האפליקציה בכתובת שלה, ולא מתוך Claude:</T>
          <T style={{ fontWeight: '800', textAlign: 'left', writingDirection: 'ltr' }}>{APP_URL}</T>
          <Btn label="פתח בספארי / בדפדפן" onPress={() => window.open(APP_URL, '_blank')} />
        </>
      ) : canPrompt ? (
        <>
          <T style={{ fontSize: 13 }}>אייקון במסך הבית, מסך מלא והתראות.</T>
          <Btn label="התקן עכשיו" onPress={install} />
        </>
      ) : ios() ? (
        <View style={{ gap: 12 }}>
          {step(1, '⬆️', 'בספארי, לחץ על כפתור השיתוף בתחתית המסך')}
          {step(2, '➕', 'גלול ובחר "הוסף למסך הבית"')}
          {step(3, '✓', 'לחץ "הוסף" למעלה, ופתח את Tachlit מהאייקון')}
          <T style={{ fontSize: 12, color: colors.muted }}>חשוב: רק מספארי. בכרום ובאינסטגרם האפשרות לא מופיעה.</T>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          {step(1, '⋮', 'פתח את תפריט הדפדפן (שלוש הנקודות)')}
          {step(2, '➕', 'בחר "הוסף למסך הבית" או "התקן אפליקציה"')}
        </View>
      )}
    </Sheet>
  );
}

/** Two buttons for Settings / More: share the app, add it to the home screen. */
export function ShareInstallCard() {
  const { installed } = useInstall();
  const [sheet, setSheet] = useState(false);
  const [msg, setMsg] = useState<string>();
  if (!web) return null;
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 8, ...shadow }}>
      <T style={{ fontWeight: '800' }}>📲 שיתוף והתקנה</T>
      <Row style={{ gap: 8 }}>
        <Btn label="שתף את האפליקציה" onPress={async () => setMsg(await shareApp())} style={{ flex: 1 }} />
        {!installed && <Btn dark={false} label="הוסף למסך הבית" onPress={() => setSheet(true)} style={{ flex: 1 }} />}
      </Row>
      {installed && <T style={{ fontSize: 12, color: colors.muted }}>✓ מותקנת במסך הבית</T>}
      {msg && <T style={{ fontSize: 12, fontWeight: '700' }}>{msg}</T>}
      <InstallSheet visible={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}

/** A small banner on Today until installed or dismissed. */
export function InstallBanner() {
  const { installed } = useInstall();
  const [hidden, setHidden] = useState(true);
  const [sheet, setSheet] = useState(false);
  useEffect(() => { AsyncStorage.getItem(HIDE).then((v) => setHidden(!!v)); }, []);
  if (!web || installed || hidden) return null;
  return (
    <View style={{ backgroundColor: '#E9F8EF', borderRadius: 14, padding: 12, flexDirection: 'row-reverse', alignItems: 'center', gap: 10 }}>
      <T style={{ fontSize: 22 }}>📲</T>
      <Pressable style={{ flex: 1 }} onPress={() => setSheet(true)} accessibilityRole="button">
        <T style={{ fontWeight: '800', color: '#1F8A53' }}>הוסף את Tachlit למסך הבית</T>
        <T style={{ fontSize: 12, color: '#55525a' }}>אייקון, מסך מלא והתראות. 3 לחיצות.</T>
      </Pressable>
      <Pressable onPress={() => { setHidden(true); AsyncStorage.setItem(HIDE, '1'); }} accessibilityLabel="סגור" hitSlop={10}><T style={{ color: colors.muted, fontSize: 16 }}>✕</T></Pressable>
      <InstallSheet visible={sheet} onClose={() => setSheet(false)} />
    </View>
  );
}
