import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { useStore } from '../store/store';
import { avgMonthlySpend, ils, investSuggestion, safetyMonths } from './logic';
import { useMoney } from './store';
import type { Holding } from './types';
import { Bar, Card, Field, Gauge, GRN, Line, M, RED, st, YEL } from './ui';

export function Invest() {
  const { m, md } = useMoney();
  const { today, dispatch } = useStore();
  const [edit, setEdit] = useState<Partial<Holding> | null>(null);
  const [cush, setCush] = useState(false);
  const [cv, setCv] = useState('');
  const total = m.holdings.reduce((s, h) => s + h.value, 0);
  const prev = m.holdings.reduce((s, h) => s + (h.prevValue ?? h.value), 0);
  const soy = m.holdings.reduce((s, h) => s + (h.startOfYear ?? h.value), 0);
  const inv = investSuggestion(m, today);
  const sm = safetyMonths(m, today);
  const avg = avgMonthlySpend(m, today);
  const target = m.cushionMonths * avg;
  const pct = (a: number, b: number) => (b ? `${a >= b ? '+' : ''}${(((a - b) / b) * 100).toFixed(1)}%` : '—');
  const colorsList = ['#2F6FDB', M, '#d4a017', '#7A55C8', '#E07A2E'];

  // months to reach target at 600/1000 per month
  const eta = (per: number) => {
    const gap = Math.max(0, target - m.cushion);
    if (!gap) return 'כבר ביעד';
    const n = Math.ceil(gap / per);
    const d = new Date(); d.setMonth(d.getMonth() + n);
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  };

  return (
    <View style={{ gap: 10 }}>
      <T style={st.h1}>השקעות וכרית</T>
      <Pressable onPress={() => { setCv(String(m.cushion || '')); setCush(true); }}>
        <Card style={{ alignItems: 'center' }}>
          <T style={st.h2}>מד שקט כלכלי</T>
          <Gauge p={sm / m.cushionMonths} color={sm >= m.cushionMonths ? GRN : YEL} size={120}>
            <T style={{ fontSize: 26, fontWeight: '800', textAlign: 'center' }}>{sm.toFixed(1)}</T>
            <T style={[st.muted, { textAlign: 'center' }]}>חודשי מחיה</T>
          </Gauge>
          <View style={{ alignSelf: 'stretch' }}>
            <Line a="בכרית היום" b={ils(m.cushion)} bold />
            <Line a="הוצאה חודשית ממוצעת" b={ils(avg)} />
            <Line a="יעד" b={`${m.cushionMonths} חודשים · ${ils(target)}`} />
            <T style={st.muted}>בקצב 600 ₪ לחודש: {eta(600)}. בקצב 1,000 ₪: {eta(1000)}.</T>
          </View>
        </Card>
      </Pressable>

      <Card accent={M}>
        <T style={st.h2}>כמה אפשר להפריש החודש</T>
        <Line a="הכנסות החודש" b={ils(inv.income)} />
        <Line a="הוצאות עד עכשיו" b={`-${ils(inv.expense)}`} />
        <Line a="קבועות שעוד ירדו" b={`-${ils(inv.fixedLeft)}`} />
        <Line a="השלמה לכרית" b={`-${ils(inv.toCushion)}`} />
        <Line a="עודף להשקעה" b={ils(inv.invest)} bold color={M} />
        {inv.invest > 0 && (
          <Btn label={`תזכורת להעביר ${ils(inv.invest)}`} onPress={() => dispatch({ type: 'addTask', task: { title: `להעביר ${ils(inv.invest)} להשקעה`, world: 'personal', priority: 1, date: today } })} />
        )}
        <T style={[st.muted, { fontSize: 11 }]}>מציע כמה, לא במה. זה לא ייעוץ השקעות.</T>
      </Card>

      <Card>
        <T style={st.h2}>תיק השקעות</T>
        <T style={st.big}>{ils(total)}</T>
        <Line a="מהעדכון הקודם" b={pct(total, prev)} color={total >= prev ? GRN : RED} />
        <Line a="מתחילת השנה" b={pct(total, soy)} color={total >= soy ? GRN : RED} />
        {total > 0 && (
          <View style={{ flexDirection: 'row-reverse', height: 12, borderRadius: 4, overflow: 'hidden', marginTop: 4 }}>
            {m.holdings.map((h, i) => <View key={h.id} style={{ flex: h.value, backgroundColor: colorsList[i % 5] }} />)}
          </View>
        )}
        {m.holdings.map((h, i) => (
          <Pressable key={h.id} onPress={() => setEdit(h)}>
            <Line a={`● ${h.name}`} b={`${ils(h.value)} · ${total ? Math.round((h.value / total) * 100) : 0}%`} color={colorsList[i % 5]} />
          </Pressable>
        ))}
        <T style={st.muted}>מעדכנים ערכים פעם בחודש מבית ההשקעות. לחיצה על שורה לעדכון.</T>
        <Btn dark={false} label="+ אפיק השקעה" onPress={() => setEdit({})} />
      </Card>

      <HoldingEditor h={edit} onClose={() => setEdit(null)} />
      <Sheet visible={cush} onClose={() => setCush(false)} title="כרית ביטחון">
        <Field value={cv} onChangeText={setCv} keyboardType="numeric" placeholder="כמה יש בכרית היום" autoFocus />
        <T style={st.label}>יעד בחודשים</T>
        <Row style={{ gap: 6 }}>{[3, 4, 6, 9, 12].map((n) => <Chip key={n} label={String(n)} active={m.cushionMonths === n} onPress={() => md({ type: 'set', patch: { cushionMonths: n } })} />)}</Row>
        <Btn label="שמור" onPress={() => { md({ type: 'set', patch: { cushion: Number(cv) || 0 } }); setCush(false); }} />
      </Sheet>
    </View>
  );
}

function HoldingEditor({ h, onClose }: { h: Partial<Holding> | null; onClose: () => void }) {
  const { md } = useMoney();
  const [name, setName] = useState('');
  const [val, setVal] = useState('');
  React.useEffect(() => { if (h) { setName(h.name ?? ''); setVal(h.value ? String(h.value) : ''); } }, [h]);
  if (!h) return null;
  return (
    <Sheet visible onClose={onClose} title={h.id ? 'עדכון שווי' : 'אפיק חדש'} mark={!h.id}>
      <Field value={name} onChangeText={setName} placeholder="שם (מדד עולמי, קרן השתלמות...)" />
      <Field value={val} onChangeText={setVal} keyboardType="numeric" placeholder="שווי נוכחי" />
      <Btn label="שמור" onPress={() => {
        if (!name || !Number(val)) return;
        md({ type: 'upsertHolding', h: { ...h, name, value: Number(val), startOfYear: h.startOfYear ?? Number(val) } as any });
        onClose();
      }} />
      {h.id && <Btn dark={false} label="מחק" onPress={() => { md({ type: 'delHolding', id: h.id! }); onClose(); }} />}
    </Sheet>
  );
}
