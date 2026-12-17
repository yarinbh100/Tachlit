import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { toTask } from '../components/QuickAdd';
import { Btn, Row, T } from '../components/ui';
import AsyncStorage from '../platform/secure';
import { splitMessage } from '../store/router';
import { useStore } from '../store/store';
import { colors } from '../theme';
import { useHealth } from '../health/store';
import { parseHealth } from '../health/AppleHealth';
import { dayKey } from '../store/dates';
import { useMoney } from '../money/store';
import { isCardSms, parseCardSms } from '../money/sms';

const FN = 'https://ysdnfthbmqysppusvxhi.supabase.co/functions/v1/push';
export const CAPTURE_KEY = 'tachlit/capture/v1';
const KEY = CAPTURE_KEY;
const web = Platform.OS === 'web' && typeof window !== 'undefined';
export const captureUrl = (token: string) => `${FN}?a=capture&t=${token}`;
export async function ensureCaptureToken() {
  let t = await AsyncStorage.getItem(KEY);
  if (!t) { t = newToken(); await AsyncStorage.setItem(KEY, t); }
  return t;
}
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (x) => x.toString(16).padStart(2, '0')).join('');

/**
 * Two ways in from outside the app, both end in the same parser:
 *  - a link: https://tachlit.pages.dev/?add=<text> (or ?inbox=<text>)
 *  - Siri / iOS Shortcuts: the shortcut sends the dictated text to a private capture link;
 *    the app collects it on open (and every minute while open) and the server copy is deleted.
 */
export function useLinkCapture(): string | undefined {
  const { ready, state, today, dispatch } = useStore();
  const { hd } = useHealth();
  const { md } = useMoney();
  const [msg, setMsg] = useState<string>();
  const latest = useRef({ state, today });
  latest.current = { state, today };

  const addText = (text: string, inbox = false) => {
    const { state: st, today: td } = latest.current;
    const parts = splitMessage(text);
    const lines = parts.length ? parts : [text];
    let n = 0;
    for (const line of lines) {
      const { why, ...task } = toTask(line, td, st, { inbox });
      if (task.title) { dispatch({ type: 'addTask', task }); n++; }
    }
    return { n, first: lines[0] };
  };
  const show = (m: string) => { setMsg(m); setTimeout(() => setMsg(undefined), 3500); };

  useEffect(() => {
    if (!ready || !web) return;
    const q = new URLSearchParams(window.location.search);
    const text = q.get('add') ?? q.get('inbox');
    if (text?.trim()) {
      const { n, first } = addText(text, q.has('inbox'));
      window.history.replaceState(null, '', window.location.pathname);
      show(n > 1 ? `נוספו ${n} משימות` : `נוסף: ${first.slice(0, 40)}`);
    }
    const pull = async () => {
      const token = await AsyncStorage.getItem(KEY);
      if (!token) return;
      try {
        const r = await fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'pull', token }) });
        const { items } = await r.json();
        if (!items?.length) return;
        let total = 0;
        let health = 0;
        let money = 0;
        for (const it of items) {
          if (isCardSms(String(it.text))) {
            const p = parseCardSms(String(it.text), new Date(it.at));
            if (p) { md({ type: 'smsTx', tx: p }); money++; }
            continue;
          }
          const h = parseHealth(String(it.text));
          if (h) { hd({ type: 'appleDay', date: dayKey(new Date(it.at)), v: h }); health++; continue; }
          total += addText(String(it.text)).n;
        }
        if (total) show(`${total === 1 ? 'משימה אחת נוספה' : `${total} משימות נוספו`} מסירי`);
        else if (money) show(money === 1 ? 'עסקה חדשה נכנסה לכסף' : `${money} עסקאות נכנסו לכסף`);
        else if (health) show('נתוני הבריאות התעדכנו');
      } catch {}
    };
    pull();
    const i = setInterval(pull, 60_000);
    const onVis = () => { if (document.visibilityState === 'visible') pull(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', onVis); };
  }, [ready]);
  return msg;
}

/** Settings card: create the private Siri link and the steps to build the shortcut. */
export function SiriSettings() {
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => { AsyncStorage.getItem(KEY).then(setToken); }, []);
  if (!web) return null;
  const create = async () => { const t = newToken(); await AsyncStorage.setItem(KEY, t); setToken(t); };
  const copy = async () => { try { await navigator.clipboard.writeText(captureUrl(token!)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  const step = (n: number, t: string) => <T key={n} style={{ fontSize: 13, lineHeight: 20 }}>{n}. {t}</T>;
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 14, marginTop: 12, gap: 6 }}>
      <T style={{ fontWeight: '800' }}>הוספה דרך סירי</T>
      <T style={{ fontSize: 12, color: colors.muted }}>"היי סירי, תכלית" ← מכתיבים ← המשימה נכנסת, בלי לפתוח את האפליקציה. אפשר גם כמה דברים ברצף.</T>
      {!token ? (
        <Btn label="ליצור קישור לסירי" onPress={create} />
      ) : (
        <>
          <Pressable onPress={copy} style={{ backgroundColor: colors.soft, borderRadius: 10, padding: 10 }} accessibilityRole="button" accessibilityLabel="העתק קישור">
            <T style={{ fontSize: 11, textAlign: 'left', writingDirection: 'ltr' }} numberOfLines={2}>{captureUrl(token)}</T>
            <T style={{ fontSize: 12, fontWeight: '800', marginTop: 4 }}>{copied ? 'הועתק' : 'הקש להעתקה'}</T>
          </Pressable>
          {step(1, 'פתח את אפליקציית "קיצורים" ← + (קיצור חדש).')}
          {step(2, 'הוסף פעולה "הכתבת טקסט" (Dictate Text), ובחר שפה: עברית.')}
          {step(3, 'הוסף פעולה "קבלת תוכן של URL" (Get Contents of URL), והדבק בה את הקישור שהעתקת.')}
          {step(4, 'בפעולה הזו פתח "הצג עוד": שיטה POST, גוף בקשה "טופס" (Form), הוסף שדה בשם text וערך "טקסט מוכתב".')}
          {step(5, 'תן לקיצור שם: "תכלית". מעכשיו: "היי סירי, תכלית".')}
          <T style={{ fontSize: 11, color: colors.muted }}>הקישור אישי, אל תשתף אותו. הטקסט נשמר בשרת רק עד שהאפליקציה אוספת אותו, ואז נמחק.</T>
          <Row style={{ gap: 8 }}><Btn dark={false} label="החלף קישור" onPress={create} /></Row>
        </>
      )}
    </View>
  );
}
