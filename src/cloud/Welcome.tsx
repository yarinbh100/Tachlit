import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { T } from '../components/ui';
import Svg, { Path } from 'react-native-svg';
import { LogoMark, Wordmark } from '../components/Logo';
import { useCloud } from './cloud';
import { weakPassword } from '../platform/crypto';
import { isNight, NIGHT_BG } from '../components/Splash';

/** Google-style accent: a deep green that holds white text (the logo green is too light for that). */
const DAY = { ACCENT: '#16794A', INK: '#1F1F1F', SUB: '#444746', OUTLINE: '#747775', ERR: '#B3261E', BG: '#fff', PAGE: '#F0F4F9', ON: '#fff', LINK: '#16794A', PRESS: '#E8F3EC', PRESS2: '#F2F7F4' };
/** Night palette (19:00 to 06:00), matching the dark opening screen. */
const NIGHT = { ACCENT: '#4FD18B', INK: '#F2F4F3', SUB: '#A9B2AD', OUTLINE: '#5C6661', ERR: '#F2B8B5', BG: NIGHT_BG, PAGE: NIGHT_BG, ON: NIGHT_BG, LINK: '#7FE3AE', PRESS: '#16241C', PRESS2: '#121A15' };
let P = DAY;
let { ACCENT, INK, SUB, OUTLINE, ERR } = P;

type Step = 'start' | 'email' | 'password' | 'create' | 'reset-sent' | 'check-mail' | 'passphrase';

const noRing = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null;

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

/** Hebrew messages for the errors Supabase returns most. */
function heb(msg?: string) {
  if (!msg) return undefined;
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'הסיסמה שגויה. נסה שוב או לחץ על "שכחת את הסיסמה?"';
  if (m.includes('already registered') || m.includes('already been registered')) return 'כבר יש חשבון עם האימייל הזה. נסה להיכנס.';
  if (m.includes('email not confirmed')) return 'צריך קודם לאשר את המייל ששלחנו לך.';
  if (m.includes('password should be')) return 'הסיסמה צריכה להיות באורך 10 תווים לפחות, עם אותיות ומספרים.';
  if (m.includes('rate limit')) return 'יותר מדי ניסיונות. נסה שוב בעוד כמה דקות.';
  if (m.includes('network') || m.includes('fetch')) return 'אין חיבור לאינטרנט. בדוק את החיבור ונסה שוב.';
  return msg;
}

/** Outlined text field with a floating label, like Google's sign-in. */
function Field({ label, value, onChange, secure, email, error, autoFocus, onSubmit }: {
  label: string; value: string; onChange: (v: string) => void; secure?: boolean; email?: boolean; error?: string; autoFocus?: boolean; onSubmit?: () => void;
}) {
  const [focus, setFocus] = useState(false);
  const up = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(up, { toValue: focus || value ? 1 : 0, duration: 150, useNativeDriver: false }).start();
  }, [focus, value]);
  const color = error ? ERR : focus ? ACCENT : SUB;
  return (
    <View style={{ gap: 6 }}>
      <View style={[s.field, { borderColor: error ? ERR : focus ? ACCENT : OUTLINE, borderWidth: focus || error ? 2 : 1 }]}>
        <Animated.Text
          pointerEvents="none"
          style={[s.label, {
            color,
            top: up.interpolate({ inputRange: [0, 1], outputRange: [17, -9] }),
            fontSize: focus || value ? 12 : 16,
            lineHeight: focus || value ? 16 : 20,
          }]}
        >
          {label}
        </Animated.Text>
        <TextInput
          value={value}
          onChangeText={onChange}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          secureTextEntry={secure}
          autoCapitalize="none"
          autoCorrect={false}
          autoFocus={autoFocus}
          keyboardType={email ? 'email-address' : 'default'}
          textContentType={email ? 'username' : secure !== undefined ? 'password' : 'none'}
          autoComplete={email ? 'email' : secure !== undefined ? 'password' : 'off'}
          returnKeyType="next"
          keyboardAppearance={P === NIGHT ? 'dark' : 'light'}
          selectionColor={ACCENT}
          onSubmitEditing={onSubmit}
          style={[s.input, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any)]}
          accessibilityLabel={label}
        />
      </View>
      {error && <T style={{ color: ERR, fontSize: 12 }}>ⓘ {error}</T>}
    </View>
  );
}

function Filled({ label, onPress, busy }: { label: string; onPress: () => void; busy?: boolean }) {
  return (
    <Pressable onPress={busy ? undefined : onPress} style={({ pressed }) => [noRing, s.filled, pressed && { opacity: 0.85 }]} accessibilityRole="button">
      {busy ? <ActivityIndicator color={P.ON} size="small" /> : <T style={s.filledT}>{label}</T>}
    </Pressable>
  );
}
function Text_({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [noRing, s.textBtn, pressed && { backgroundColor: P.PRESS }]} accessibilityRole="button">
      <T style={s.textBtnT}>{label}</T>
    </Pressable>
  );
}
function Outlined({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [noRing, s.outlined, pressed && { backgroundColor: P.PRESS2 }]} accessibilityRole="button">
      <T style={s.textBtnT}>{label}</T>
    </Pressable>
  );
}
/** Google's "G", for the sign-in button. */
function GoogleG() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}
function GoogleBtn({ onPress, busy }: { onPress: () => void; busy?: boolean }) {
  return (
    <Pressable onPress={busy ? undefined : onPress} style={({ pressed }) => [noRing, s.outlined, { flexDirection: 'row-reverse', gap: 10 }, pressed && { backgroundColor: P.PRESS2 }]} accessibilityRole="button" accessibilityLabel="המשך עם Google">
      {busy ? <ActivityIndicator color={ACCENT} size="small" /> : <><GoogleG /><T style={{ color: INK, fontWeight: '600', fontSize: 14 }}>המשך עם Google</T></>}
    </Pressable>
  );
}

function Check({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <Pressable onPress={onToggle} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 12, paddingVertical: 6 }} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
      <View style={[s.box, on && { backgroundColor: ACCENT, borderColor: ACCENT }]}>{on && <T style={{ color: P.ON, fontSize: 13, fontWeight: '800', textAlign: 'center' }}>✓</T>}</View>
      <T style={{ color: INK, fontSize: 14 }}>{label}</T>
    </Pressable>
  );
}
/** The account chip under the title on the password step: tap to change the email. */
function AccountChip({ email, onPress }: { email: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={s.chip} accessibilityRole="button" accessibilityLabel={`החלפת חשבון, ${email}`}>
      <View style={s.avatar}><T style={{ color: P.ON, fontWeight: '700', fontSize: 12, textAlign: 'center' }}>{email[0]?.toUpperCase()}</T></View>
      <T style={{ color: INK, fontSize: 14, writingDirection: 'ltr' }}>{email}</T>
      <T style={{ color: SUB, fontSize: 12 }}>⌄</T>
    </Pressable>
  );
}

/**
 * First screen after the splash for anyone not signed in: Google-style landing, sign-in in two steps
 * (email, then password), account creation and password reset. "Continue without an account" keeps
 * everything on this device only.
 */
export function Welcome({ onDone }: { onDone: () => void }) {
  const night = useRef(isNight()).current;
  applyTheme(night);
  const cloud = useCloud();
  const { width } = useWindowDimensions();
  // Landing entrance after the opening screen: the logo settles, then the text and buttons rise in.
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(rise, { toValue: 1, duration: 520, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, []);
  const riseStyle = { opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }] };
  const logoStyle = { transform: [{ scale: rise.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) }] };
  const wide = width >= 600;
  const [step, setStep] = useState<Step>('start');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<{ email?: string; pw?: string; pw2?: string }>({});
  const [busy, setBusy] = useState(false);
  const go = (n: Step) => { setErr({}); setShow(false); setStep(n); };

  const needPass = !!cloud.session && cloud.needsKey && cloud.oauth;
  useEffect(() => {
    if (!cloud.session) return;
    if (needPass) { setStep('passphrase'); setErr({}); } else onDone();
  }, [cloud.session, needPass]);
  useEffect(() => { if (needPass && cloud.error) setErr({ pw: cloud.error }); }, [cloud.error, needPass]);
  const google = async () => {
    setBusy(true);
    const e = await cloud.signInWithGoogle();
    if (e) { setBusy(false); setErr({ email: heb(e) }); }
  };
  const savePass = async () => {
    const e: typeof err = {};
    const weak = cloud.hasBackup ? (pw.length < 8 ? 'לפחות 8 תווים' : undefined) : weakPassword(pw);
    if (weak) e.pw = weak;
    else if (!cloud.hasBackup && pw !== pw2) e.pw2 = 'הסיסמאות לא תואמות';
    if (Object.keys(e).length) return setErr(e);
    setBusy(true);
    const r = await cloud.setPassphrase(pw);
    setBusy(false);
    if (r) setErr({ pw: r });
  };

  const nextEmail = () => {
    if (!email.trim()) return setErr({ email: 'הזן אימייל' });
    if (!isEmail(email)) return setErr({ email: 'הזן כתובת אימייל תקינה' });
    go('password');
  };
  const signIn = async () => {
    if (!pw) return setErr({ pw: 'הזן סיסמה' });
    setBusy(true);
    const e = await cloud.signIn(email.trim(), pw);
    setBusy(false);
    if (e) setErr({ pw: heb(e) });
  };
  const create = async () => {
    const e: typeof err = {};
    if (!isEmail(email)) e.email = 'הזן כתובת אימייל תקינה';
    const weak = weakPassword(pw);
    if (weak) e.pw = weak;
    else if (pw !== pw2) e.pw2 = 'הסיסמאות לא תואמות';
    if (Object.keys(e).length) return setErr(e);
    setBusy(true);
    const r = await cloud.signUp(email.trim(), pw);
    setBusy(false);
    if (r && r.includes('נשלח מייל')) return go('check-mail');
    if (r) setErr({ email: heb(r) });
  };
  const reset = async () => {
    setBusy(true);
    const e = await cloud.resetPassword(email.trim());
    setBusy(false);
    if (e) return setErr({ pw: heb(e) });
    go('reset-sent');
  };

  const head = (title: string, sub?: React.ReactNode) => (
    <View style={{ gap: 12 }}>
      <View style={{ alignItems: 'flex-end' }}><LogoMark size={44} /></View>
      <T style={s.h1}>{title}</T>
      {typeof sub === 'string' ? <T style={s.sub}>{sub}</T> : sub}
    </View>
  );
  const actions = (primary: React.ReactNode, secondary?: React.ReactNode) => (
    <View style={s.actions}>{primary}{secondary ?? <View />}</View>
  );

  let body: React.ReactNode;
  if (step === 'start') {
    body = (
      <View style={{ gap: 28, alignItems: 'center' }}>
        <Animated.View style={[logoStyle, night && s.tile]}><LogoMark size={night ? 64 : 88} /></Animated.View>
        <Animated.View style={[{ gap: 8, alignItems: 'center' }, riseStyle]}>
          <Wordmark size={40} color={INK} letterSpacing={-0.5} />
          <T style={[s.sub, { textAlign: 'center', color: SUB }]}>לא רק לעשות. לדעת בשביל מה.</T>
        </Animated.View>
        <Animated.View style={[{ gap: 12, alignSelf: 'stretch' }, riseStyle]}>
          {cloud.googleEnabled && <GoogleBtn onPress={google} busy={busy} />}
          <Filled label="כניסה עם אימייל" onPress={() => go('email')} />
          <Outlined label="יצירת חשבון" onPress={() => go('create')} />
          {err.email && step === 'start' && <T style={{ color: ERR, fontSize: 12, textAlign: 'center' }}>{err.email}</T>}
          <Text_ label="המשך בלי חשבון" onPress={onDone} />
        </Animated.View>
        <T style={[s.small, { textAlign: 'center' }]}>עם חשבון, המשימות מגובות ומסונכרנות בין המכשירים, מוצפנות כך שרק אתה יכול לקרוא אותן. בלי חשבון, הכול נשמר רק במכשיר הזה.</T>
      </View>
    );
  } else if (step === 'email') {
    body = (
      <>
        {head('כניסה', 'להמשך ל-Tachlit')}
        <Field label="אימייל" value={email} onChange={(v) => { setEmail(v); setErr({}); }} email error={err.email} autoFocus onSubmit={nextEmail} />
        {cloud.googleEnabled && <GoogleBtn onPress={google} busy={busy} />}
        <T style={s.small}>לא המחשב שלך? כדאי לסגור את הדפדפן כשמסיימים.</T>
        {actions(<Filled label="הבא" onPress={nextEmail} />, <Text_ label="יצירת חשבון" onPress={() => go('create')} />)}
      </>
    );
  } else if (step === 'password') {
    body = (
      <>
        {head('ברוך הבא', <AccountChip email={email.trim()} onPress={() => { setPw(''); go('email'); }} />)}
        <Field label="הזן את הסיסמה" value={pw} onChange={(v) => { setPw(v); setErr({}); }} secure={!show} error={err.pw} autoFocus onSubmit={signIn} />
        <Check on={show} label="הצגת הסיסמה" onToggle={() => setShow(!show)} />
        {actions(<Filled label="הבא" onPress={signIn} busy={busy} />, <Text_ label="שכחת את הסיסמה?" onPress={reset} />)}
      </>
    );
  } else if (step === 'create') {
    body = (
      <>
        {head('יצירת חשבון Tachlit', 'אימייל וסיסמה, וזהו.')}
        <Field label="אימייל" value={email} onChange={(v) => { setEmail(v); setErr({}); }} email error={err.email} autoFocus />
        <Field label="סיסמה" value={pw} onChange={(v) => { setPw(v); setErr({}); }} secure={!show} error={err.pw} />
        <Field label="אישור הסיסמה" value={pw2} onChange={(v) => { setPw2(v); setErr({}); }} secure={!show} error={err.pw2} onSubmit={create} />
        <Check on={show} label="הצגת הסיסמה" onToggle={() => setShow(!show)} />
        <T style={s.small}>הסיסמה גם מצפינה את הנתונים שלך. אם תשכח אותה, הגיבוי בענן לא ייפתח, אבל מה שבמכשיר נשאר.</T>
        {actions(<Filled label="הבא" onPress={create} busy={busy} />, <Text_ label="יש לי חשבון" onPress={() => go('email')} />)}
      </>
    );
  } else if (step === 'passphrase') {
    const first = !cloud.hasBackup;
    body = (
      <>
        {head(first ? 'סיסמה להצפנה' : 'פתיחת הגיבוי', <>
          {cloud.session?.user.email ? <AccountChip email={cloud.session.user.email} onPress={() => {}} /> : null}
          <T style={s.sub}>{first
            ? 'כל מה שעולה לענן מוצפן, ורק אתה יכול לפתוח אותו. בחר סיסמה להצפנה. גוגל לא רואה אותה, וגם אנחנו לא.'
            : 'הזן את סיסמת ההצפנה שבחרת, כדי לפתוח את הגיבוי במכשיר הזה.'}</T>
        </>)}
        <Field label={first ? 'סיסמת הצפנה' : 'הזן את סיסמת ההצפנה'} value={pw} onChange={(v) => { setPw(v); setErr({}); }} secure={!show} error={err.pw} autoFocus onSubmit={first ? undefined : savePass} />
        {first && <Field label="אישור הסיסמה" value={pw2} onChange={(v) => { setPw2(v); setErr({}); }} secure={!show} error={err.pw2} onSubmit={savePass} />}
        <Check on={show} label="הצגת הסיסמה" onToggle={() => setShow(!show)} />
        {first && <T style={s.small}>שמור אותה במקום בטוח. בלי הסיסמה הזו הגיבוי בענן לא ייפתח, אבל מה שבמכשיר נשאר.</T>}
        {actions(<Filled label="הבא" onPress={savePass} busy={busy} />, <Text_ label="אחר כך" onPress={onDone} />)}
      </>
    );
  } else {
    const sent = step === 'reset-sent';
    body = (
      <>
        {head(sent ? 'בדוק את המייל' : 'כמעט סיימנו', sent ? `שלחנו קישור לאיפוס סיסמה ל-${email.trim()}.` : `שלחנו מייל אישור ל-${email.trim()}. לחץ על הקישור שבו וחזור לכאן כדי להיכנס.`)}
        {sent && <T style={s.small}>שים לב: סיסמה חדשה לא פותחת גיבוי שהוצפן בסיסמה הישנה. מה שבמכשיר הזה נשמר.</T>}
        {actions(<Filled label="לכניסה" onPress={() => { setPw(''); go('password'); }} />, <Text_ label="המשך בלי חשבון" onPress={onDone} />)}
      </>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: wide ? P.PAGE : P.BG }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: wide ? 24 : 0 }} keyboardShouldPersistTaps="handled">
        <View style={wide ? null : { flex: 1, justifyContent: 'center' }}><View style={[s.card, wide && s.cardWide]}>{body}</View></View>
        <View style={[s.footer, wide && { maxWidth: 460 }]}>
          <T style={s.footT}>עברית</T>
          <T style={s.footT}>המידע שלך מוצפן ונשאר שלך</T>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const makeStyles = () => StyleSheet.create({
  card: { backgroundColor: P.BG, paddingHorizontal: 24, paddingVertical: 36, gap: 22, width: '100%', maxWidth: 460, alignSelf: 'center' },
  cardWide: { borderRadius: 28, paddingHorizontal: 36, paddingVertical: 40 },
  h1: { fontSize: 30, fontWeight: '400', color: INK, lineHeight: 38 },
  sub: { fontSize: 16, color: INK },
  small: { fontSize: 13, color: SUB, lineHeight: 19 },
  field: { borderRadius: 4, height: 56, justifyContent: 'center', backgroundColor: P.BG },
  label: { position: 'absolute', right: 12, paddingHorizontal: 4, backgroundColor: P.BG, writingDirection: 'rtl' },
  input: { fontSize: 16, color: INK, paddingHorizontal: 15, height: '100%', textAlign: 'right' },
  actions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 },
  filled: { backgroundColor: ACCENT, borderRadius: 999, height: 40, minWidth: 92, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  filledT: { color: P.ON, fontWeight: '600', fontSize: 14, textAlign: 'center' },
  outlined: { borderRadius: 999, height: 40, borderWidth: 1, borderColor: OUTLINE, alignItems: 'center', justifyContent: 'center' },
  textBtn: { borderRadius: 999, height: 40, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  textBtnT: { color: P.LINK, fontWeight: '600', fontSize: 14, textAlign: 'center' },
  box: { width: 18, height: 18, borderRadius: 2, borderWidth: 2, borderColor: SUB, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, alignSelf: 'flex-end', borderWidth: 1, borderColor: OUTLINE, borderRadius: 999, paddingVertical: 4, paddingLeft: 12, paddingRight: 4 },
  avatar: { width: 24, height: 24, borderRadius: 12, backgroundColor: ACCENT, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row-reverse', justifyContent: 'space-between', width: '100%', maxWidth: 460, alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 16 },
  footT: { fontSize: 12, color: SUB },
  word: { fontSize: 40, fontWeight: '800', letterSpacing: -0.5, color: INK, textAlign: 'center', writingDirection: 'ltr' },
  tile: { width: 104, height: 104, borderRadius: 26, backgroundColor: '#141A16', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center', shadowColor: '#4FD18B', shadowOpacity: 0.3, shadowRadius: 36, shadowOffset: { width: 0, height: 0 } },
});
const SHEETS = new Map<typeof P, ReturnType<typeof makeStyles>>();
let s = makeStyles();
SHEETS.set(DAY, s);

/** Switch the module palette; the sub-components read it while rendering. */
function applyTheme(night: boolean) {
  P = night ? NIGHT : DAY;
  ({ ACCENT, INK, SUB, OUTLINE, ERR } = P);
  if (!SHEETS.has(P)) SHEETS.set(P, makeStyles());
  s = SHEETS.get(P)!;
}
