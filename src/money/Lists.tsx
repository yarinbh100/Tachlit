import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { SwipeNav } from '../components/SwipeNav';
import { Btn, Chip, Row, T } from '../components/ui';
import { formatDM } from '../store/dates';
import { colors } from '../theme';
import { addMonths, fixedMonthly, ils, monthKey, monthLabel } from './logic';
import { useMoney } from './store';
import { categories, Fixed, wallets, Wallet } from './types';
import { Card, Field, Line, M, RED, st } from './ui';
import { useStore } from '../store/store';
import { QuickEntry } from './Home';
import { StatementImport } from './Import';

export function TxList() {
  const { m, md } = useMoney();
  const [month, setMonth] = useState(monthKey(new Date().toISOString().slice(0, 10)));
  const [add, setAdd] = useState(false);
  const [file, setFile] = useState(false);
  const [w, setW] = useState<Wallet | 'all'>('all');
  const list = m.txs.filter((t) => monthKey(t.date) === month && (w === 'all' || t.wallet === w)).sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={st.h1}>תנועות</T>
        <Row style={{ gap: 6 }}>
          <Chip label="›" onPress={() => setMonth(addMonths(month, -1))} />
          <T style={st.h2}>{monthLabel(month)} {month.slice(0, 4)}</T>
          <Chip label="‹" onPress={() => setMonth(addMonths(month, 1))} />
        </Row>
      </Row>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        <Chip label="הכול" active={w === 'all'} onPress={() => setW('all')} />
        {(Object.keys(wallets) as Wallet[]).map((k) => <Chip key={k} label={wallets[k].label} active={w === k} color={wallets[k].color} onPress={() => setW(k)} />)}
      </Row>
      <Row style={{ gap: 8 }}>
        <Btn label="+ רישום" style={{ flex: 1 }} onPress={() => setAdd(true)} />
        <Btn dark={false} label="ייבוא מקובץ" style={{ flex: 1 }} onPress={() => setFile(true)} />
      </Row>
      <SwipeNav style={{ gap: 10, minHeight: 160 }} onNext={() => setMonth(addMonths(month, 1))} onPrev={() => setMonth(addMonths(month, -1))}>
      {list.length === 0 && <T style={st.muted}>אין תנועות בחודש הזה.</T>}
      {list.map((t) => (
        <Card key={t.id} accent={wallets[t.wallet].color}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={{ fontWeight: '700' }}>{t.merchant || t.category}</T>
            <T style={{ fontWeight: '700', color: t.kind === 'income' ? M : colors.ink }}>{t.kind === 'income' ? '+' : '-'}{ils(t.amount)}</T>
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={st.muted}>{formatDM(t.date)} · {t.category}{t.installments ? ` · ${t.installments} תשלומים` : ''}</T>
            <Pressable onPress={() => md({ type: 'delTx', id: t.id })}><T style={[st.muted, { color: RED }]}>מחק</T></Pressable>
          </Row>
        </Card>
      ))}
      </SwipeNav>
      <QuickEntry visible={add} onClose={() => setAdd(false)} />
      <StatementImport visible={file} onClose={() => setFile(false)} />
    </View>
  );
}

export function FixedList() {
  const { m, md } = useMoney();
  const { today } = useStore();
  const [edit, setEdit] = useState<Partial<Fixed> | null>(null);
  const total = fixedMonthly(m.fixed, monthKey(today));
  const personal = fixedMonthly(m.fixed.filter((f) => f.wallet === 'personal'), monthKey(today));
  const days = new Set(m.fixed.map((f) => f.day));
  const sorted = [...m.fixed].sort((a, b) => a.day - b.day);
  return (
    <View style={{ gap: 10 }}>
      <T style={st.h1}>הוצאות קבועות</T>
      <Card>
        <Line a="קבוע בחודש (הכול)" b={ils(total)} bold />
        <Line a="מתוכן פרטי" b={ils(personal)} />
        <Line a="עסקים" b={ils(total - personal)} />
      </Card>
      <Card>
        <T style={st.muted}>ציר החודש: באיזה ימים יורדים חיובים</T>
        <View style={{ flexDirection: 'row-reverse', gap: 1, height: 16 }}>
          {Array.from({ length: 31 }, (_, i) => (
            <View key={i} style={{ flex: 1, borderRadius: 2, backgroundColor: days.has(i + 1) ? M : i + 1 === m.billingDay ? '#E07A2E' : '#eee' }} />
          ))}
        </View>
        <Row style={{ justifyContent: 'space-between' }}><T style={st.muted}>1</T><T style={[st.muted, { color: '#E07A2E' }]}>כתום = חיוב אשראי ({m.billingDay})</T><T style={st.muted}>31</T></Row>
      </Card>
      {sorted.map((f) => (
        <Pressable key={f.id} onPress={() => setEdit(f)}>
          <Card accent={wallets[f.wallet].color}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={{ fontWeight: '700' }}>{f.name}</T>
              <T style={{ fontWeight: '700' }}>{ils(f.amount)}</T>
            </Row>
            <T style={st.muted}>ב-{f.day} לחודש · {wallets[f.wallet].label} · {f.category}{f.until ? ` · עד ${f.until}` : ''}</T>
            {f.prevAmount && f.prevAmount < f.amount ? <T style={[st.muted, { color: RED }]}>עלה מ-{ils(f.prevAmount)}</T> : null}
          </Card>
        </Pressable>
      ))}
      <Btn label="+ הוצאה קבועה" onPress={() => setEdit({ wallet: 'personal', category: 'חשבונות', day: 1 })} />
      <FixedEditor f={edit} onClose={() => setEdit(null)} onSave={(f) => md({ type: 'upsertFixed', f })} onDelete={(id) => md({ type: 'delFixed', id })} />
    </View>
  );
}

function FixedEditor({ f, onClose, onSave, onDelete }: { f: Partial<Fixed> | null; onClose: () => void; onSave: (f: any) => void; onDelete: (id: string) => void }) {
  const [v, setV] = useState<Partial<Fixed>>({});
  const [amount, setAmount] = useState('');
  React.useEffect(() => { if (f) { setV(f); setAmount(f.amount ? String(f.amount) : ''); } }, [f]);
  if (!f) return null;
  const set = (p: Partial<Fixed>) => setV({ ...v, ...p });
  return (
    <Sheet visible onClose={onClose} title={f.id ? 'עריכת קבועה' : 'הוצאה קבועה חדשה'} mark={!f.id}>
      <Field value={v.name ?? ''} onChangeText={(name) => set({ name })} placeholder="שם (שכירות, ביטוח רכב, ספוטיפיי...)" />
      <Field value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="סכום חודשי" />
      <T style={st.label}>יום חיוב בחודש</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>{[1, 2, 5, 8, 10, 12, 15, 20, 25, 28].map((d) => <Chip key={d} label={String(d)} active={v.day === d} onPress={() => set({ day: d })} />)}</Row>
      <T style={st.label}>שייך ל</T>
      <Row style={{ gap: 6 }}>{(Object.keys(wallets) as Wallet[]).map((k) => <Chip key={k} label={wallets[k].label} active={v.wallet === k} onPress={() => set({ wallet: k })} />)}</Row>
      <T style={st.label}>קטגוריה</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>{['דיור', 'חשבונות', 'סלולר ואינטרנט', 'מנויים', 'ביטוח', 'רכב', 'חיסכון והשקעה', 'לימודים', 'עסק: חומרי גלם', 'עסק: שירות ותחזוקה', 'אחר'].map((c) => <Chip key={c} label={c} active={v.category === c} onPress={() => set({ category: c })} />)}</Row>
      <Field value={v.until ?? ''} onChangeText={(until) => set({ until: until || undefined })} placeholder="התחייבות עד (YYYY-MM, לא חובה)" />
      <Btn label="שמור" onPress={() => { if (!v.name || !Number(amount)) return; onSave({ ...v, amount: Number(amount) }); onClose(); }} />
      {f.id && <Btn dark={false} label="מחק" onPress={() => { onDelete(f.id!); onClose(); }} />}
    </Sheet>
  );
}
