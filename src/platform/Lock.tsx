import React, { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Btn, Row, T } from '../components/ui';
import { colors } from '../theme';
import { LogoMark } from '../components/Logo';
import { BootDone } from '../components/Splash';
import { encryptionOn, hasCode, lockNow, lockState, onLockChange, removeCode, setCode, unlock } from './secure';

const input = { backgroundColor: '#fff', borderRadius: 14, padding: 14, fontSize: 22, letterSpacing: 8, textAlign: 'center' as const, borderWidth: 1, borderColor: colors.line, minWidth: 200 };

/** Shows the code screen until the data is unlocked; the app (and its stores) mount only after. */
export function LockGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(lockState());
  useEffect(() => onLockChange(() => setState(lockState())), []);
  if (state === 'open') return <>{children}</>;
  return <LockScreen />;
}

function LockScreen() {
  const [code, setC] = useState('');
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async (c = code) => {
    if (c.length < 4 || busy) return;
    setBusy(true);
    const ok = await unlock(c);
    setBusy(false);
    if (!ok) { setErr(true); setC(''); }
  };
  return (
    <View style={{ flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 }}>
      <BootDone />
      <LogoMark size={64} />
      <T style={{ fontSize: 22, fontWeight: '800' }}>Tachlit נעולה</T>
      <T style={{ color: colors.muted, textAlign: 'center' }}>הנתונים שלך מוצפנים. הזן את הקוד כדי לפתוח.</T>
      <TextInput
        value={code}
        onChangeText={(t) => { const v = t.replace(/\D/g, '').slice(0, 8); setC(v); setErr(false); }}
        onSubmitEditing={() => go()}
        secureTextEntry keyboardType="number-pad" autoFocus style={input} accessibilityLabel="קוד נעילה"
      />
      {err && <T style={{ color: '#c0392b', fontWeight: '700' }}>קוד שגוי</T>}
      <Btn label={busy ? "פותח..." : "פתח"} onPress={() => go()} style={{ paddingHorizontal: 40 }} />
    </View>
  );
}

export function SecuritySettings() {
  const [has, setHas] = useState(hasCode());
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [msg, setMsg] = useState<string>();
  const [open, setOpen] = useState(false);
  if (!encryptionOn()) return null;
  const small = { ...input, fontSize: 18, padding: 10, minWidth: 0, flex: 1 };
  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 18, padding: 14, marginTop: 12, gap: 8 }}>
      <T style={{ fontWeight: '800' }}>נעילה</T>
      <T style={{ fontSize: 13 }}>כל מה שנשמר בטלפון מוצפן.</T>
      <T style={{ fontSize: 12, color: colors.muted }}>
        {has ? 'נעילה בקוד פעילה: בלי הקוד אי אפשר לקרוא את הנתונים, גם לא מהקבצים.' : 'להגנה מלאה, הוסף קוד נעילה. בלי קוד, מפתח ההצפנה שמור במכשיר עצמו.'}
      </T>
      {has ? (
        <Row style={{ gap: 8, flexWrap: 'wrap' }}>
          <Btn label="נעל עכשיו" onPress={lockNow} style={{ paddingHorizontal: 20 }} />
          <Btn dark={false} label="הסר קוד" style={{ paddingHorizontal: 20 }} onPress={async () => { await removeCode(); setHas(false); setMsg('הקוד הוסר. הנתונים עדיין מוצפנים.'); }} />
        </Row>
      ) : open ? (
        <>
          <Row style={{ gap: 8 }}>
            <TextInput value={a} onChangeText={(t) => setA(t.replace(/\D/g, '').slice(0, 8))} placeholder="קוד (6 ספרות)" secureTextEntry keyboardType="number-pad" style={small} placeholderTextColor={colors.muted} />
            <TextInput value={b} onChangeText={(t) => setB(t.replace(/\D/g, '').slice(0, 8))} placeholder="שוב" secureTextEntry keyboardType="number-pad" style={small} placeholderTextColor={colors.muted} />
          </Row>
          <Btn label="שמור קוד" onPress={async () => {
            if (a.length < 6) return setMsg('לפחות 6 ספרות');
            if (a !== b) return setMsg('הקודים לא זהים');
            await setCode(a); setHas(true); setOpen(false); setA(''); setB('');
            setMsg('נשמר. מהפתיחה הבאה תתבקש להזין קוד. אם תשכח אותו, אי אפשר לשחזר את הנתונים במכשיר.');
          }} />
        </>
      ) : (
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button"><T style={{ fontWeight: '800', textDecorationLine: 'underline' }}>הוסף קוד נעילה</T></Pressable>
      )}
      {msg && <T style={{ fontSize: 12, fontWeight: '700' }}>{msg}</T>}
    </View>
  );
}
