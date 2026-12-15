import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { Btn, Row, T } from '../components/ui';
import { captureUrl, ensureCaptureToken } from '../notify/siri';
import { addDays } from '../store/dates';
import { useStore } from '../store/store';
import { colors } from '../theme';
import { AppleDay, useHealth } from './store';

const FIELDS: Record<string, keyof Omit<AppleDay, 'at'>> = { צעדים: 'steps', אנרגיה: 'energy', קלוריות: 'energy', משקל: 'weight', אימון: 'workout', אימונים: 'workout', שינה: 'sleep', דופק: 'hr', steps: 'steps', energy: 'energy', weight: 'weight', workout: 'workout', sleep: 'sleep', hr: 'hr' };
const num = (v: string) => Number(v.replace(/,(?=\d{3}(\D|$))/g, '').replace(',', '.'));

/** "#health צעדים=8,123 שינה=432 ..." from the shortcut → numbers. Sleep over 24 is minutes. */
export function parseHealth(text: string): Omit<AppleDay, 'at'> | null {
  if (!/^#(health|בריאות)/.test(text.trim())) return null;
  const out: Omit<AppleDay, 'at'> = {};
  for (const m of text.matchAll(/([\p{L}]+)\s*[=:]\s*([\d.,]+)/gu)) {
    const k = FIELDS[m[1].toLowerCase()];
    const v = num(m[2]);
    if (k && isFinite(v) && v > 0) out[k] = v;
  }
  if (out.sleep && out.sleep > 24) out.sleep = out.sleep / 60;
  if (out.workout && out.workout > 600) out.workout = out.workout / 60; // seconds → minutes
  return out;
}

const fmt = (n?: number, d = 0) => (n == null ? '—' : n.toLocaleString('he-IL', { maximumFractionDigits: d }));

/** Dashboard card: today's numbers from Apple Health, or how to connect. */
export function AppleHealthCard() {
  const { h } = useHealth();
  const { today } = useStore();
  const [setup, setSetup] = useState(false);
  const d = h.apple?.[today] ?? h.apple?.[addDays(today, -1)];
  const which = h.apple?.[today] ? 'היום' : 'אתמול';
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={{ fontWeight: '800' }}>🍎 אפל בריאות</T>
        <Pressable onPress={() => setSetup(true)}><T style={{ fontSize: 12, color: colors.muted }}>{d ? 'הגדרות' : ''}</T></Pressable>
      </Row>
      {d ? (
        <>
          <Row style={{ gap: 8, flexWrap: 'wrap' }}>
            {[['👣', fmt(d.steps), 'צעדים'], ['🔥', fmt(d.energy), 'קלוריות'], ['😴', fmt(d.sleep, 1), 'שעות שינה'], ['🏃', fmt(d.workout), 'דק׳ אימון'], ['⚖️', fmt(d.weight, 1), 'ק״ג'], ['❤️', fmt(d.hr), 'דופק']]
              .filter(([, v]) => v !== '—')
              .map(([i, v, l]) => (
                <View key={l} style={{ backgroundColor: colors.soft, borderRadius: 12, padding: 8, minWidth: 88 }}>
                  <T style={{ fontSize: 18, fontWeight: '800' }}>{i} {v}</T>
                  <T style={{ fontSize: 11, color: colors.muted }}>{l}</T>
                </View>
              ))}
          </Row>
          <T style={{ fontSize: 11, color: colors.muted }}>עודכן {which}. שינה ואימונים נכנסים גם ללשוניות שלהם.</T>
        </>
      ) : (
        <>
          <T style={{ fontSize: 13, color: colors.muted }}>צעדים, שינה, אימונים ומשקל נכנסים לבד כל ערב, דרך קיצור באייפון.</T>
          <Btn label="חבר את אפל בריאות" onPress={() => setSetup(true)} />
        </>
      )}
      <AppleSetup visible={setup} onClose={() => setSetup(false)} />
    </View>
  );
}

function AppleSetup({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [token, setToken] = useState<string>();
  const [copied, setCopied] = useState<string>();
  useEffect(() => { if (visible) ensureCaptureToken().then(setToken); }, [visible]);
  const text = '#health צעדים=[צעדים] אנרגיה=[אנרגיה] שינה=[שינה] אימון=[אימון] משקל=[משקל]';
  const copy = async (what: string, v: string) => { try { await navigator.clipboard.writeText(v); setCopied(what); setTimeout(() => setCopied(undefined), 2000); } catch {} };
  const st = (n: number, t: string) => <T key={n} style={{ fontSize: 13, lineHeight: 20 }}>{n}. {t}</T>;
  return (
    <Sheet visible={visible} onClose={onClose} title="חיבור אפל בריאות">
      <T style={{ fontSize: 12, color: colors.muted }}>אפל לא נותנת לאפליקציות אינטרנט גישה ישירה לבריאות, אז קיצור באייפון קורא את הנתונים ושולח אותם. בונים אותו פעם אחת, בערך 5 דקות.</T>
      {token && (
        <Row style={{ gap: 8 }}>
          <Btn label={copied === 'url' ? 'הועתק ✓' : 'העתק קישור'} onPress={() => copy('url', captureUrl(token))} style={{ flex: 1 }} />
          <Btn dark={false} label={copied === 'text' ? 'הועתק ✓' : 'העתק תבנית טקסט'} onPress={() => copy('text', text)} style={{ flex: 1 }} />
        </Row>
      )}
      {st(1, 'קיצורים ← אוטומציה ← + ← "שעה ביום": 23:30, כל יום, "הפעל מיד".')}
      {st(2, 'פעולה "חפש דוגמאות בריאות": סוג צעדים, תאריך התחלה היום. אחריה "חשב סטטיסטיקה": סכום. שמור כמשתנה "צעדים".')}
      {st(3, 'אותו דבר ל"אנרגיה פעילה" (משתנה "אנרגיה") ול"דקות אימון" (משתנה "אימון").')}
      {st(4, 'שינה: "חפש דוגמאות בריאות", סוג ניתוח שינה, ב-24 השעות האחרונות. "חשב סטטיסטיקה" על משך, סכום בדקות. משתנה "שינה".')}
      {st(5, 'משקל: "חפש דוגמאות בריאות", סוג משקל, מיון לפי האחרון, הגבלה 1. משתנה "משקל". (לא חובה)')}
      {st(6, 'פעולה "טקסט": הדבק את התבנית, והחלף כל [..] במשתנה שלו.')}
      {st(7, 'פעולה "קבלת תוכן של URL": הדבק את הקישור, שיטה POST, גוף "טופס", שדה text = הטקסט.')}
      <T style={{ fontSize: 12, color: colors.muted }}>מספיק גם רק צעדים ושינה. כשהאפליקציה נפתחת, היא אוספת את הנתונים ומציגה אותם כאן.</T>
      <T style={{ fontSize: 11, color: colors.muted }}>🔒 המספרים עוברים בשרת רק עד שהאפליקציה אוספת אותם, ואז נמחקים. בטלפון הם נשמרים מוצפנים, ולענן לא עולים.</T>
    </Sheet>
  );
}
