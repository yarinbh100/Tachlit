import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Line as SvgLine, Path } from 'react-native-svg';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { captureUrl, ensureCaptureToken } from '../notify/siri';
import { formatDM } from '../store/dates';
import { useStore } from '../store/store';
import { colors } from '../theme';
import { forecast, fxPending, reviewQueue, weekly } from './forecast';
import { seasonOn, SEASONS } from '../season/season';
import { ils } from './logic';
import { useMoney } from './store';
import { categories, incomeCategories, wallets, type Tx, type Wallet } from './types';
import { Bar, Card, Field, GRN, M, RED, st, YEL } from './ui';

/** "What was this?" — charges that came in from the card SMS with a guessed category. One tap confirms. */
export function ReviewCards() {
  const { m, md } = useMoney();
  const [more, setMore] = useState<Tx>();
  const q = reviewQueue(m);
  // categories this person uses most, for the quick chips
  const top = useMemo(() => {
    const n: Record<string, number> = {};
    for (const t of m.txs) if (t.kind === 'expense' && !t.review) n[t.category] = (n[t.category] ?? 0) + 1;
    const used = Object.keys(n).sort((a, b) => n[b] - n[a]);
    return [...used, 'אוכל בחוץ', 'סופר', 'משלוחים', 'תחבורה', 'בילויים'].filter((c, i, a) => a.indexOf(c) === i).slice(0, 5);
  }, [m.txs]);
  if (!q.length) return null;
  return (
    <View style={{ gap: 8 }}>
      <T style={st.h2}>מה זה היה?{q.length > 1 ? ` (${q.length})` : ''}</T>
      {q.slice(0, 3).map((t) => {
        const chips = [t.category, ...(t.kind === 'income' ? incomeCategories : top)].filter((c, i, a) => a.indexOf(c) === i).slice(0, 5);
        return (
          <Card key={t.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ fontWeight: '800' }} numberOfLines={1}>{t.merchant ?? 'בית עסק לא ידוע'}</T>
              <T style={st.muted}>{formatDM(t.date)}{t.card ? ` · ${t.card}` : ''}</T>
            </Row>
            <T style={[st.big, { fontSize: 22, color: t.kind === 'income' ? GRN : colors.ink }]}>{t.kind === 'income' ? '+' : ''}{fxPending(t) ? t.note!.split(',')[0] : ils(t.amount)}</T>
            {fxPending(t) ? <T style={st.muted}>מטבע חוץ. ב"עוד" אפשר לכתוב כמה זה יצא בשקלים.</T> : t.note ? <T style={st.muted}>{t.note}</T> : null}
            <Row style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
              {chips.map((c, i) => <Chip key={c} label={c} active={i === 0} color={M} onPress={() => md({ type: 'categorize', id: t.id, category: c })} />)}
              <Chip label="עוד" onPress={() => setMore(t)} />
            </Row>
          </Card>
        );
      })}
      <MoreCats tx={more} onClose={() => setMore(undefined)} />
    </View>
  );
}

function MoreCats({ tx, onClose }: { tx?: Tx; onClose: () => void }) {
  const { md } = useMoney();
  const [wallet, setWallet] = useState<Wallet>('personal');
  const [amount, setAmount] = useState('');
  useEffect(() => { if (tx) { setWallet(tx.wallet); setAmount(String(tx.amount)); } }, [tx?.id]);
  if (!tx) return null;
  const list = tx.kind === 'income' ? incomeCategories : categories;
  const pick = (c: string) => {
    const a = Number(amount);
    if (a > 0 && a !== tx.amount) md({ type: 'fixTx', id: tx.id, patch: { amount: a, note: undefined } });
    md({ type: 'categorize', id: tx.id, category: c, wallet });
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={tx.merchant ?? 'עסקה'}>
      {fxPending(tx) && (
        <>
          <T style={st.label}>כמה זה יצא בשקלים?</T>
          <Field value={amount} onChangeText={setAmount} keyboardType="numeric" />
        </>
      )}
      <T style={st.label}>של מי</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {(Object.keys(wallets) as Wallet[]).map((w) => <Chip key={w} label={wallets[w].label} active={wallet === w} color={wallets[w].color} onPress={() => setWallet(w)} />)}
      </Row>
      <T style={st.label}>קטגוריה</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {list.map((c) => <Chip key={c} label={c} onPress={() => pick(c)} />)}
      </Row>
      <T style={st.muted}>מעכשיו כל חיוב מ{tx.merchant ?? 'המקום הזה'} ייכנס לבד לקטגוריה שתבחר.</T>
      <Btn dark={false} label="למחוק, זה לא שלי" onPress={() => { md({ type: 'delTx', id: tx.id }); onClose(); }} />
    </Sheet>
  );
}

/** How much is left for this week, RiseUp-style, updated with every charge. */
export function WeekCard({ onSetup }: { onSetup: () => void }) {
  const { m } = useMoney();
  const { today, state } = useStore();
  const w = weekly(m, today, seasonOn(state.settings, today));
  if (!w.ready)
    return (
      <Pressable onPress={onSetup}>
        <Card>
          <T style={st.h2}>תקרה לשבוע</T>
          <T style={st.muted}>כדי לדעת כמה מותר להוציא השבוע, צריך משכורת או יתרה בחשבון. לחיצה כאן להגדרה.</T>
        </Card>
      </Pressable>
    );
  const p = w.cap ? (w.spent / w.cap) * 100 : 0;
  const over = w.left < 0;
  return (
    <Pressable onPress={onSetup}>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={st.muted}>{over ? 'עברת את התקרה של השבוע' : 'נשאר לשבוע הזה'}</T>
          <T style={st.muted}>{w.daysLeft === 1 ? 'עד הערב' : `עוד ${w.daysLeft} ימים`}</T>
        </Row>
        <T style={[st.big, { color: over ? RED : M }]}>{ils(Math.abs(w.left))}</T>
        <Bar p={p} color={over ? RED : p > 80 ? YEL : M} h={8} />
        <T style={st.muted}>
          {ils(w.spent)} מתוך {ils(w.cap)}
          {!over && w.daysLeft > 1 ? ` · בערך ${ils(w.perDay)} ליום` : ''}
          {w.season ? ` · תקרת ${SEASONS[seasonOn(state.settings, today)!.kind].name}` : w.basis === 'income' ? ' · לפי המשכורת פחות הקבועות' : w.basis === 'balance' ? ' · לפי מה שפנוי עד החיוב' : ''}
        </T>
      </Card>
    </Pressable>
  );
}

/** Bank balance for the next 30 days, with the low point and the first day under zero. */
export function ForecastCard({ onSetup }: { onSetup: () => void }) {
  const { m } = useMoney();
  const { today } = useStore();
  const [w, setW] = useState(0);
  const f = forecast(m, today, 30);
  if (!m.balance) return null;
  const h = 96;
  const vals = f.pts.map((p) => p.bal);
  const hi = Math.max(...vals, 0), lo = Math.min(...vals, 0);
  const y = (v: number) => 6 + ((hi - v) / (hi - lo || 1)) * (h - 12);
  // RTL: today on the right, the month ahead runs left
  const x = (i: number) => w - (i / (f.pts.length - 1)) * w;
  const d = f.pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.bal).toFixed(1)}`).join(' ');
  const lowI = f.pts.indexOf(f.low);
  return (
    <Pressable onPress={onSetup}>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={st.h2}>החשבון בחודש הקרוב</T>
          <T style={st.muted}>ב-{formatDM(f.end.date)}: {ils(f.end.bal)}</T>
        </Row>
        <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: h }}>
          {w > 0 && (
            <Svg width={w} height={h}>
              <SvgLine x1={0} x2={w} y1={y(0)} y2={y(0)} stroke={RED} strokeWidth={1} strokeDasharray="4 4" opacity={0.6} />
              <Path d={d} stroke={f.below ? RED : '#4FD18B'} strokeWidth={3} fill="none" strokeLinejoin="round" />
              <Circle cx={x(lowI)} cy={y(f.low.bal)} r={4.5} fill={f.low.bal < 0 ? RED : M} />
            </Svg>
          )}
        </View>
        {f.below ? (
          <T style={{ fontSize: 13, color: RED, fontWeight: '700' }}>ב-{formatDM(f.below.date)} החשבון יורד מתחת ל-0. הכי נמוך: {ils(f.low.bal)} ב-{formatDM(f.low.date)}.</T>
        ) : (
          <T style={{ fontSize: 13 }}>הכי נמוך: {ils(f.low.bal)} ב-{formatDM(f.low.date)}</T>
        )}
        <T style={st.muted}>
          חיוב אשראי ב-{m.billingDay} לחודש{f.inc ? ` · משכורת ${ils(f.inc.amount)} ב-${f.inc.day}` : ' · בלי משכורת'}{f.pace ? ` · הוצאות שוטפות כ-${ils(f.pace)} ליום` : ''}
        </T>
      </Card>
    </Pressable>
  );
}

/** Steps to send every card SMS to the app through an iPhone automation. */
export function SmsSetup({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [token, setToken] = useState<string>();
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (visible) ensureCaptureToken().then(setToken); }, [visible]);
  const copy = async () => { try { await navigator.clipboard.writeText(captureUrl(token!)); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} };
  const step = (n: number, t: string) => <T key={n} style={{ fontSize: 13, lineHeight: 20 }}>{n}. {t}</T>;
  return (
    <Sheet visible={visible} onClose={onClose} title="עסקאות שנכנסות לבד">
      <T style={{ fontSize: 12, color: colors.muted }}>
        חברת האשראי שולחת SMS על כל עסקה. אוטומציה באייפון מעבירה אותו לכאן, והעסקה מופיעה בכסף תוך דקה. בלי סיסמת בנק ובלי גישה לחשבון. בונים פעם אחת, בערך 3 דקות.
      </T>
      {token && <Btn label={copied ? 'הועתק' : 'העתק את הקישור האישי'} onPress={copy} />}
      {step(1, 'קודם כל, באפליקציה או באתר של חברת האשראי: להפעיל הודעות SMS על כל עסקה.')}
      {step(2, 'קיצורים ← אוטומציה ← + ← "הודעה".')}
      {step(3, '"השולח": לבחור את חברת האשראי (מקס, כאל, ישראכרט). "ההודעה מכילה": ש"ח. לסמן "הפעל מיד".')}
      {step(4, 'פעולה "טקסט": לכתוב #כסף, רווח, ולהוסיף את המשתנה "תוכן ההודעה" (Shortcut Input ← Content).')}
      {step(5, 'פעולה "קבלת תוכן של URL": להדביק את הקישור. "הצג עוד": שיטה POST, גוף "טופס", שדה text = הטקסט מהשלב הקודם.')}
      {step(6, 'אם יש כמה כרטיסים מכמה חברות, לחזור על שלב 2 עם השולח השני.')}
      <T style={{ fontSize: 12, color: colors.muted }}>
        כל עסקה נכנסת עם קטגוריה משוערת ומחכה לנגיעה אחת ב"מה זה היה?". אחרי פעם אחת האפליקציה זוכרת את בית העסק, ומשם זה נכנס לבד.
      </T>
      <T style={{ fontSize: 11, color: colors.muted }}>הקישור אישי, אל תשתף אותו. ההודעה נשמרת בשרת רק עד שהאפליקציה אוספת אותה, ואז נמחקת.</T>
    </Sheet>
  );
}

/** Settings for the weekly cap and the forecast: salary, saving, a fixed cap. */
export function PlanSettings({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { m, md } = useMoney();
  const { today } = useStore();
  const [sal, setSal] = useState('');
  const [day, setDay] = useState('');
  const [save, setSave] = useState('');
  const [cap, setCap] = useState('');
  const [bal, setBal] = useState('');
  useEffect(() => {
    if (!visible) return;
    setSal(m.salary?.amount ? String(m.salary.amount) : '');
    setDay(m.salary?.day ? String(m.salary.day) : '');
    setSave(m.saveMonthly ? String(m.saveMonthly) : '');
    setCap(m.weekCap ? String(m.weekCap) : '');
    setBal(m.balance ? String(m.balance) : '');
  }, [visible]);
  const auto = forecast(m, today).inc;
  const done = () => {
    const a = Number(sal), d = Math.min(31, Math.max(1, Number(day) || 1));
    md({ type: 'set', patch: { salary: a > 0 ? { amount: a, day: d } : undefined, saveMonthly: Number(save) || undefined, weekCap: Number(cap) || undefined, balance: Number(bal) || 0 } });
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="תקרה ותחזית">
      <T style={st.label}>כמה יש עכשיו בחשבון</T>
      <Field value={bal} onChangeText={setBal} keyboardType="numeric" placeholder="למשל 8900" />
      <T style={st.label}>משכורת חודשית ובאיזה יום היא נכנסת</T>
      <Row style={{ gap: 8 }}>
        <Field value={sal} onChangeText={setSal} keyboardType="numeric" placeholder={auto?.guessed ? `כרגע לפי ההיסטוריה: ${auto.amount}` : 'סכום'} style={{ flex: 2 }} />
        <Field value={day} onChangeText={setDay} keyboardType="numeric" placeholder={auto?.guessed ? String(auto.day) : 'יום'} style={{ flex: 1 }} />
      </Row>
      <T style={st.label}>לשים בצד כל חודש</T>
      <Field value={save} onChangeText={setSave} keyboardType="numeric" placeholder="0" />
      <T style={st.label}>תקרה שבועית קבועה (לא חובה)</T>
      <Field value={cap} onChangeText={setCap} keyboardType="numeric" placeholder="ריק = לחשב לבד" />
      <T style={st.muted}>התקרה מחושבת כך: משכורת, פחות קבועות, פחות מה ששמים בצד, מחולק לשבועות של החודש. שכירות והעברות לחיסכון לא נספרות בה.</T>
      <Btn label="שמור" onPress={done} />
    </Sheet>
  );
}
