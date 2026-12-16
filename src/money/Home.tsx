import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { formatDM } from '../store/dates';
import { useStore } from '../store/store';
import { colors } from '../theme';
import { parseQuick, addMonths, cycle, freeForReal, ils, insights, monthKey, monthTotals, safetyMonths } from './logic';
import { useMoney } from './store';
import { categories, incomeCategories } from './types';
import { AiInsights, MoneyImport } from '../cloud/AiSheets';
import { StatementImport } from './Import';
import { ForecastCard, PlanSettings, ReviewCards, SmsSetup, WeekCard } from './Auto';
import { Bar, Card, Field, Gauge, GRN, Line, M, RED, st, YEL } from './ui';

export function MoneyHome({ go }: { go: (tab: string) => void }) {
  const { m, md } = useMoney();
  const { today, dispatch, state } = useStore();
  const [quick, setQuick] = useState(false);
  const [balEdit, setBalEdit] = useState(false);
  const [imp, setImp] = useState<'receipt' | 'statement'>();
  const [aiIns, setAiIns] = useState(false);
  const [plan, setPlan] = useState(false);
  const [sms, setSms] = useState(false);
  const [file, setFile] = useState(false);
  const hasSms = m.txs.some((t) => t.source === 'sms');
  const [bal, setBal] = useState('');
  const c = cycle(today, m.billingDay);
  const f = freeForReal(m, today);
  const month = monthKey(today);
  const cur = monthTotals(m.txs, month, 'personal');
  const prev = monthTotals(m.txs, addMonths(month, -1), 'personal');
  // compare like-for-like: this month so far vs the same days of last month
  const day = Number(today.slice(8));
  const prevSameDays = m.txs.filter((t) => t.kind === 'expense' && t.wallet === 'personal' && monthKey(t.date) === addMonths(month, -1) && Number(t.date.slice(8)) <= day).reduce((s, t) => s + t.amount, 0);
  const diff = prevSameDays ? Math.round(((cur.expense - prevSameDays) / prevSameDays) * 100) : 0;
  const sm = safetyMonths(m, today);
  const ins = insights(m, today);
  const color = { red: RED, yellow: YEL, green: GRN };

  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={st.h1}>כסף</T>
        <T style={st.muted}>מחזור מ-{formatDM(c.start)} עד {formatDM(c.end)}</T>
      </Row>
      <Pressable onPress={() => { setBal(String(m.balance || '')); setBalEdit(true); }}>
        <Card>
          <T style={st.muted}>פנוי באמת עד החיוב הבא ({formatDM(c.nextCharge)})</T>
          <T style={[st.big, { color: f.free < 0 ? RED : M }]}>{ils(f.free)}</T>
          <T style={st.muted}>יתרה {ils(m.balance)} · פחות אשראי שיירד {ils(f.pending)} · פחות קבועות {ils(f.fixedLeft)}</T>
          {m.balance === 0 && <T style={{ fontSize: 12, color: M, fontWeight: '700' }}>כמה יש בחשבון? לחיצה כאן</T>}
        </Card>
      </Pressable>
      <ReviewCards />
      <WeekCard onSetup={() => setPlan(true)} />
      <ForecastCard onSetup={() => setPlan(true)} />
      {!hasSms && (
        <Pressable onPress={() => setSms(true)}>
          <Card accent={M}>
            <T style={st.h2}>שהעסקאות ייכנסו לבד</T>
            <T style={st.muted}>כל SMS מחברת האשראי הופך לעסקה כאן, בלי להקליד. בלי סיסמת בנק.</T>
            <T style={{ fontSize: 12, color: M, fontWeight: '700' }}>לחבר עכשיו</T>
          </Card>
        </Pressable>
      )}
      <Row style={{ gap: 10 }}>
        <Pressable style={{ flex: 1 }} onPress={() => go('invest')}>
          <Card style={{ flex: 1, alignItems: 'center' }}>
            <T style={st.h2}>מד שקט</T>
            <Gauge p={sm / m.cushionMonths} color={sm >= m.cushionMonths ? GRN : YEL} size={70}>
              <T style={{ fontWeight: '800', textAlign: 'center' }}>{sm.toFixed(1)}</T>
            </Gauge>
            <T style={[st.muted, { textAlign: 'center' }]}>חודשים מתוך {m.cushionMonths}</T>
          </Card>
        </Pressable>
        <Pressable style={{ flex: 1 }} onPress={() => go('analysis')}>
          <Card style={{ flex: 1 }}>
            <T style={st.h2}>מול החודש שעבר</T>
            <T style={[st.big, { fontSize: 24, color: diff > 0 ? RED : GRN }]}>{prevSameDays ? `${diff > 0 ? '+' : ''}${diff}%` : '—'}</T>
            <T style={st.muted}>{prevSameDays ? `באותם ימים: ${ils(cur.expense)} מול ${ils(prevSameDays)}` : 'עוד אין חודש קודם להשוואה'}</T>
            <T style={st.muted}>הכנסות החודש {ils(cur.income)}</T>
          </Card>
        </Pressable>
      </Row>

      <Row style={{ gap: 8 }}>
        <Btn label="+ רישום מהיר" style={{ flex: 1 }} onPress={() => setQuick(true)} />
        <Btn dark={false} label="ייבוא מהבנק" style={{ flex: 1 }} onPress={() => setFile(true)} />
      </Row>
      {state.settings.features.ai && <Row style={{ gap: 8 }}>
        <Btn dark={false} label="צילום קבלה" style={{ flex: 1 }} onPress={() => setImp('receipt')} />
        <Btn dark={false} label="קובץ חודשי" style={{ flex: 1 }} onPress={() => setImp('statement')} />
        <Btn dark={false} label="מבט על החודש" style={{ flex: 1 }} onPress={() => setAiIns(true)} />
      </Row>}

      <T style={st.h2}>תובנות</T>
      {ins.length === 0 && <T style={st.muted}>עוד אין מה להגיד. אחרי כמה שבועות של רישום יהיה פה יותר.</T>}
      {ins.map((i) => (
        <Card key={i.id} accent={color[i.level]}>
          <T style={{ fontSize: 13 }}>{i.text}</T>
          <Row style={{ gap: 6, marginTop: 4 }}>
            {i.task && (
              <Chip label="להוסיף למשימות" active onPress={() => { dispatch({ type: 'addTask', task: { title: i.task!.title, world: i.task!.world, priority: 1, date: today } }); md({ type: 'dismiss', id: i.id }); }} />
            )}
            <Chip label="לא עכשיו" onPress={() => md({ type: 'dismiss', id: i.id })} />
          </Row>
        </Card>
      ))}

      <QuickEntry visible={quick} onClose={() => setQuick(false)} />
      <StatementImport visible={file} onClose={() => setFile(false)} />
      <MoneyImport mode={imp} onClose={() => setImp(undefined)} />
      <AiInsights visible={aiIns} onClose={() => setAiIns(false)} />
      <PlanSettings visible={plan} onClose={() => setPlan(false)} />
      <SmsSetup visible={sms} onClose={() => setSms(false)} />
      <Sheet visible={balEdit} onClose={() => setBalEdit(false)} title="יתרת חשבון עכשיו">
        <Field value={bal} onChangeText={setBal} keyboardType="numeric" placeholder="למשל 8900" autoFocus />
        <Btn label="שמור" onPress={() => { md({ type: 'set', patch: { balance: Number(bal) || 0 } }); setBalEdit(false); }} />
      </Sheet>
    </View>
  );
}

export function QuickEntry({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { m, md } = useMoney();
  const { today } = useStore();
  const [text, setText] = useState('');
  const [machine, setMachine] = useState<string>();
  const [inst, setInst] = useState(1);
  const save = () => {
    const p = parseQuick(text, [...categories, ...incomeCategories]);
    if (!p) return;
    md({
      type: 'addTx',
      tx: {
        kind: p.kind, amount: p.amount, category: p.category, wallet: machine ? 'juicelab' : p.wallet, merchant: p.merchant,
        date: today, hour: new Date().getHours(), machineId: machine, installments: inst > 1 ? inst : undefined,
      },
    });
    setText(''); setMachine(undefined); setInst(1); onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="רישום מהיר" mark>
      <Field value={text} onChangeText={setText} placeholder='"45 דלק" או "קיבלתי 3000 משכורת"' autoFocus onSubmitEditing={save} />
      <T style={st.muted}>כותבים כמו בהודעה, והסכום והקטגוריה נקלטים לבד.</T>
      <T style={st.label}>תשלומים</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {[1, 3, 6, 12, 36].map((n) => <Chip key={n} label={n === 1 ? 'רגיל' : `${n}`} active={inst === n} onPress={() => setInst(n)} />)}
      </Row>
      {m.machines.length > 0 && (
        <>
          <T style={st.label}>שייך למכונה (Juice Lab)</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {m.machines.map((x) => <Chip key={x.id} label={x.name} active={machine === x.id} onPress={() => setMachine(machine === x.id ? undefined : x.id)} />)}
          </Row>
        </>
      )}
      <Btn label="שמור" onPress={save} />
    </Sheet>
  );
}
