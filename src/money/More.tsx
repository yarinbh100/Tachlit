import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, formatDM } from '../store/dates';
import { useStore } from '../store/store';
import { addMonths, avgMonthlySpend, byCategory, freeForReal, ils, inMonth, investSuggestion, monthKey, safetyMonths } from './logic';
import { useMoney } from './store';
import type { GiftEvent, Machine } from './types';
import { PlanSettings, SmsSetup } from './Auto';
import { Bar, Card, Field, GRN, Line, M, RED, st, YEL } from './ui';

export function Gifts() {
  const { m, md } = useMoney();
  const { today, dispatch } = useStore();
  const [edit, setEdit] = useState<Partial<GiftEvent> | null>(null);
  const month = monthKey(today);
  const thisMonth = m.gifts.filter((g) => monthKey(g.date) === month);
  const spent = thisMonth.reduce((s, g) => s + (g.given ?? g.budget), 0);
  const upcoming = [...m.gifts].filter((g) => g.date >= today).sort((a, b) => (a.date < b.date ? -1 : 1));
  const past = [...m.gifts].filter((g) => g.date < today).sort((a, b) => (a.date < b.date ? 1 : -1));
  const history = (person?: string) => (person ? m.gifts.filter((g) => g.person === person) : []);
  return (
    <View style={{ gap: 10 }}>
      <T style={st.h1}>אירועים ומתנות</T>
      <Card><Line a="החודש" b={`${thisMonth.length} אירועים · ${ils(spent)}`} bold /></Card>
      {upcoming.map((g) => (
        <Pressable key={g.id} onPress={() => setEdit(g)}>
          <Card accent="#41315c">
            <Row style={{ justifyContent: 'space-between' }}><T style={{ fontWeight: '700' }}>{g.title}</T><T style={st.muted}>{formatDM(g.date)}</T></Row>
            <Line a="תקציב" b={ils(g.budget)} />
            {g.person && history(g.person).filter((x) => x.id !== g.id).map((x) => (
              <T key={x.id} style={st.muted}>{formatDM(x.date)} {x.title}: נתת {ils(x.given ?? x.budget)}{x.received ? ` · קיבלת ${ils(x.received)}` : ''}</T>
            ))}
            <Row style={{ gap: 6, marginTop: 4 }}>
              <Chip label="תזכורת לקנות מתנה" active onPress={() => dispatch({ type: 'addTask', task: { title: `מתנה: ${g.title}`, world: 'personal', priority: 1, date: addDays(g.date, -2) < today ? today : addDays(g.date, -2), personName: g.person } })} />
            </Row>
          </Card>
        </Pressable>
      ))}
      {past.length > 0 && <T style={st.h2}>היסטוריה</T>}
      {past.map((g) => (
        <Pressable key={g.id} onPress={() => setEdit(g)}>
          <Card><Line a={`${formatDM(g.date)} ${g.title}`} b={`נתת ${ils(g.given ?? g.budget)}${g.received ? ` · קיבלת ${ils(g.received)}` : ''}`} /></Card>
        </Pressable>
      ))}
      <Btn label="+ אירוע" onPress={() => setEdit({ date: today, budget: 400 })} />
      <GiftEditor g={edit} onClose={() => setEdit(null)} />
    </View>
  );
}

function GiftEditor({ g, onClose }: { g: Partial<GiftEvent> | null; onClose: () => void }) {
  const { md } = useMoney();
  const [v, setV] = useState<Partial<GiftEvent>>({});
  const [budget, setBudget] = useState(''); const [given, setGiven] = useState(''); const [rec, setRec] = useState(''); const [date, setDate] = useState('');
  React.useEffect(() => { if (g) { setV(g); setBudget(g.budget ? String(g.budget) : ''); setGiven(g.given ? String(g.given) : ''); setRec(g.received ? String(g.received) : ''); setDate(g.date ?? ''); } }, [g]);
  if (!g) return null;
  return (
    <Sheet visible onClose={onClose} title={g.id ? 'אירוע' : 'אירוע חדש'} mark={!g.id}>
      <Field value={v.title ?? ''} onChangeText={(title) => setV({ ...v, title })} placeholder="חתונה של עומר ומאיה" />
      <Field value={v.person ?? ''} onChangeText={(person) => setV({ ...v, person })} placeholder="אדם (לא חובה)" />
      <Field value={date} onChangeText={setDate} placeholder="תאריך YYYY-MM-DD" />
      <Field value={budget} onChangeText={setBudget} keyboardType="numeric" placeholder="תקציב מתנה" />
      <Field value={given} onChangeText={setGiven} keyboardType="numeric" placeholder="כמה נתתי בפועל (אחרי)" />
      <Field value={rec} onChangeText={setRec} keyboardType="numeric" placeholder="כמה הוא נתן לי בעבר (לא חובה)" />
      <Btn label="שמור" onPress={() => {
        if (!v.title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
        md({ type: 'upsertGift', g: { ...v, date, budget: Number(budget) || 0, given: Number(given) || undefined, received: Number(rec) || undefined } as any });
        onClose();
      }} />
      {g.id && <Btn dark={false} label="מחק" onPress={() => { md({ type: 'delGift', id: g.id! }); onClose(); }} />}
    </Sheet>
  );
}

export function WhatIf() {
  const { m } = useMoney();
  const { today } = useStore();
  const [price, setPrice] = useState('');
  const [n, setN] = useState(36);
  const [monthly, setMonthly] = useState('');
  const p = Number(price) || 0;
  const perMonth = (n > 1 ? p / n : 0) + (Number(monthly) || 0);
  const upfront = n > 1 ? 0 : p;
  const f = freeForReal(m, today);
  const avg = avgMonthlySpend(m, today);
  const sm = safetyMonths(m, today);
  const smAfter = Math.max(0, m.cushion - Math.max(0, upfront - Math.max(0, f.free))) / (avg + perMonth);
  const inv = investSuggestion(m, today).invest;
  return (
    <View style={{ gap: 10 }}>
      <T style={st.h1}>מה אם</T>
      <Field value={price} onChangeText={setPrice} keyboardType="numeric" placeholder="מחיר (למשל 60000)" />
      <T style={st.label}>תשלומים</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>{[1, 12, 24, 36, 60].map((x) => <Chip key={x} label={x === 1 ? 'מזומן' : String(x)} active={n === x} onPress={() => setN(x)} />)}</Row>
      <Field value={monthly} onChangeText={setMonthly} keyboardType="numeric" placeholder="עלות חודשית נוספת (ביטוח, דלק...)" />
      {p > 0 && (
        <Card accent={perMonth > Math.max(0, f.free) * 0.5 ? RED : YEL}>
          <Line a="תוספת חודשית" b={ils(perMonth)} bold />
          <Line a="פנוי עד החיוב הבא" b={`${ils(f.free)} → ${ils(f.free - perMonth - upfront)}`} />
          <Line a="מד שקט" b={`${sm.toFixed(1)} → ${smAfter.toFixed(1)} חודשים`} />
          <Line a="הפרשה להשקעה" b={`${ils(inv)} → ${ils(Math.max(0, inv - perMonth))}`} />
          <T style={st.muted}>זה חישוב לפי מה שהזנת, לא יותר.</T>
        </Card>
      )}
    </View>
  );
}

export function Challenge() {
  const { m, md } = useMoney();
  const { today } = useStore();
  const month = monthKey(today);
  const prevCats = byCategory(inMonth(m.txs, addMonths(month, -1)).filter((t) => t.wallet === 'personal'));
  const top = Object.entries(prevCats).filter(([c]) => !['דיור', 'חשבונות', 'ביטוח', 'חיסכון והשקעה'].includes(c)).sort((a, b) => b[1] - a[1])[0];
  const ch = m.challenge?.month === month ? m.challenge : undefined;
  const spent = ch ? inMonth(m.txs, month).filter((t) => t.kind === 'expense' && t.category === ch.category).reduce((s, t) => s + t.amount, 0) : 0;
  const base = ch ? prevCats[ch.category] ?? 0 : 0;
  const day = Number(today.slice(8));
  const daysIn = new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate();
  const proj = (spent / Math.max(1, day)) * daysIn;
  const saved = Math.max(0, base - proj);
  return (
    <View style={{ gap: 10 }}>
      <T style={st.h1}>אתגר החודש</T>
      {ch ? (
        <Card accent="#E07A2E">
          <T style={st.h2}>{ch.title}</T>
          <Line a="בקצב הנוכחי תחסוך" b={ils(saved)} bold color={saved >= ch.target ? GRN : YEL} />
          <Bar p={(saved / ch.target) * 100} color="#E07A2E" />
          <T style={st.muted}>הוצאת {ils(spent)} על {ch.category} עד היום. בחודש שעבר: {ils(base)}.</T>
          <Btn dark={false} label="סיים אתגר" onPress={() => md({ type: 'setChallenge', c: undefined })} />
        </Card>
      ) : top ? (
        <Card>
          <T>ההצעה לפי החודש שעבר: הכי הרבה הלך על <T style={{ fontWeight: '800' }}>{top[0]}</T> ({ils(top[1])}).</T>
          <Btn label={`יאללה, לקצץ ${ils(Math.round(top[1] * 0.2 / 50) * 50)} ב${top[0]}`} onPress={() => md({ type: 'setChallenge', c: { month, title: `לקצץ ${ils(Math.round(top[1] * 0.2 / 50) * 50)} ב${top[0]}`, category: top[0], target: Math.round(top[1] * 0.2 / 50) * 50 } })} />
        </Card>
      ) : (
        <T style={st.muted}>האתגר נבחר לפי החודש הקודם. אחרי חודש של רישום תקבל הצעה.</T>
      )}
    </View>
  );
}

export function JuiceLab() {
  const { m, md } = useMoney();
  const { today } = useStore();
  const [edit, setEdit] = useState<Partial<Machine> | null>(null);
  const month = monthKey(today);
  const [mo, setMo] = useState(addMonths(month, -1));
  const jl = inMonth(m.txs, mo).filter((t) => t.wallet === 'juicelab');
  const inc = jl.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0);
  const exp = jl.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0);
  const shared = jl.filter((t) => t.kind === 'expense' && !t.machineId).reduce((s, t) => s + t.amount, 0);
  const n = Math.max(1, m.machines.length);
  return (
    <View style={{ gap: 10 }}>
      <T style={st.h1}>Juice Lab</T>
      <Row style={{ gap: 6 }}>
        <Chip label="החודש" active={mo === month} onPress={() => setMo(month)} />
        <Chip label="חודש שעבר" active={mo === addMonths(month, -1)} onPress={() => setMo(addMonths(month, -1))} />
      </Row>
      <Card><Line a="הכנסות" b={ils(inc)} /><Line a="הוצאות" b={ils(exp)} /><Line a="רווח" b={ils(inc - exp)} bold color={inc - exp >= 0 ? GRN : RED} /></Card>
      {m.machines.map((mc) => {
        const mine = jl.filter((t) => t.machineId === mc.id);
        const i = mine.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0);
        const e = mine.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0) + shared / n;
        const allInc = m.txs.filter((t) => t.machineId === mc.id && t.kind === 'income').reduce((s, t) => s + t.amount, 0);
        const allExp = m.txs.filter((t) => t.machineId === mc.id && t.kind === 'expense').reduce((s, t) => s + t.amount, 0);
        const roi = mc.cost ? Math.min(100, ((allInc - allExp) / mc.cost) * 100) : 0;
        return (
          <Pressable key={mc.id} onPress={() => setEdit(mc)}>
            <Card accent={i - e >= 0 ? GRN : RED}>
              <Row style={{ justifyContent: 'space-between' }}><T style={{ fontWeight: '700' }}>{mc.name}</T><T style={{ fontWeight: '700', color: i - e >= 0 ? GRN : RED }}>{ils(i - e)}</T></Row>
              <T style={st.muted}>הכנסה {ils(i)} · הוצאות {ils(e)} (כולל חלק יחסי משותף)</T>
              {mc.cost ? <><T style={st.muted}>החזר השקעה: {Math.max(0, Math.round(roi))}% מתוך {ils(mc.cost)}</T><Bar p={roi} color="#d4a017" h={4} /></> : null}
            </Card>
          </Pressable>
        );
      })}
      <T style={st.muted}>רושמים הכנסה או הוצאה ברישום המהיר ומשייכים למכונה.</T>
      <Btn label="+ מכונה / לקוח" onPress={() => setEdit({})} />
      <MachineEditor mc={edit} onClose={() => setEdit(null)} />
    </View>
  );
}

function MachineEditor({ mc, onClose }: { mc: Partial<Machine> | null; onClose: () => void }) {
  const { md } = useMoney();
  const [name, setName] = useState(''); const [cost, setCost] = useState('');
  React.useEffect(() => { if (mc) { setName(mc.name ?? ''); setCost(mc.cost ? String(mc.cost) : ''); } }, [mc]);
  if (!mc) return null;
  return (
    <Sheet visible onClose={onClose} title={mc.id ? 'מכונה' : 'מכונה חדשה'} mark={!mc.id}>
      <Field value={name} onChangeText={setName} placeholder="מיקום / לקוח" />
      <Field value={cost} onChangeText={setCost} keyboardType="numeric" placeholder="עלות המכונה (להחזר השקעה)" />
      <Btn label="שמור" onPress={() => { if (!name) return; md({ type: 'upsertMachine', m: { ...mc, name, cost: Number(cost) || undefined } as any }); onClose(); }} />
      {mc.id && <Btn dark={false} label="מחק" onPress={() => { md({ type: 'delMachine', id: mc.id! }); onClose(); }} />}
    </Sheet>
  );
}

export function MoneySettings() {
  const { m, md } = useMoney();
  const [sms, setSms] = useState(false);
  const [plan, setPlan] = useState(false);
  const n = m.txs.filter((t) => t.source === 'sms').length;
  const learned = Object.keys(m.learned ?? {}).length;
  return (
    <View style={{ gap: 10 }}>
      <T style={st.h1}>הגדרות כסף</T>
      <Card>
        <T style={st.h2}>יום חיוב כרטיס האשראי</T>
        <Row style={{ gap: 6, flexWrap: 'wrap' }}>{[2, 10, 15, 20].map((d) => <Chip key={d} label={String(d)} active={m.billingDay === d} onPress={() => md({ type: 'set', patch: { billingDay: d } })} />)}</Row>
        <T style={st.muted}>"פנוי באמת" מחושב לפי מחזור החיוב, לא לפי החודש הקלנדרי.</T>
      </Card>
      <Card>
        <T style={st.h2}>עסקאות מה-SMS של האשראי</T>
        <T style={st.muted}>{n ? `${n} עסקאות נכנסו לבד. ${learned} בתי עסק כבר מזוהים.` : 'כל הודעה מחברת האשראי הופכת לעסקה, בלי להקליד.'}</T>
        <Btn dark={!n} label={n ? 'איך זה מחובר' : 'לחבר'} onPress={() => setSms(true)} />
      </Card>
      <Card>
        <T style={st.h2}>תקרה שבועית ותחזית</T>
        <T style={st.muted}>משכורת, יום המשכורת, כמה לשים בצד, ותקרה קבועה אם רוצים.</T>
        <Btn dark={false} label="לעדכן" onPress={() => setPlan(true)} />
      </Card>
      <SmsSetup visible={sms} onClose={() => setSms(false)} />
      <PlanSettings visible={plan} onClose={() => setPlan(false)} />
    </View>
  );
}
