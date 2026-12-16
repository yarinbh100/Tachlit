import * as DocumentPicker from 'expo-document-picker';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { formatDM } from '../store/dates';
import { colors } from '../theme';
import { ils } from './logic';
import { parseStatement, planImport, readBook, type Statement } from './statement';
import { useMoney } from './store';
import { wallets, type Wallet } from './types';
import { Card, GRN, Line, M, st } from './ui';

/** Excel / CSV from the bank or the card company → transactions. Read on the device, nothing leaves it. */
export function StatementImport({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { m, md } = useMoney();
  const [st0, setSt] = useState<Statement>();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const [wallet, setWallet] = useState<Wallet | 'auto'>('auto');
  const [bal, setBal] = useState(true);
  const [done, setDone] = useState<string>();

  const close = () => { setSt(undefined); setErr(undefined); setDone(undefined); setWallet('auto'); onClose(); };
  const plan = useMemo(() => (st0 ? planImport(m, st0.rows, wallet === 'auto' ? undefined : wallet) : undefined), [st0, m, wallet]);

  const pick = async () => {
    setErr(undefined); setDone(undefined);
    const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/html', '*/*'], copyToCacheDirectory: true });
    if (res.canceled) return;
    setBusy(true);
    try {
      const buf = await (await fetch(res.assets[0].uri)).arrayBuffer();
      const s = parseStatement(readBook(buf));
      if (!s || !(s.rows.length + s.cardBills.length)) setErr('לא מצאתי בקובץ טבלת תנועות. כדאי לוודא שזה פירוט התנועות עצמו, בייצוא לאקסל.');
      else { setSt(s); setName(res.assets[0].name); setBal(!!s.balance); }
    } catch {
      setErr('הקובץ לא נפתח. אפשר לנסות לייצא שוב, באקסל או ב-CSV.');
    }
    setBusy(false);
  };

  const add = () => {
    if (!st0 || !plan) return;
    md({ type: 'importTxs', add: plan.add, fix: plan.fix, balance: bal && st0.balance ? st0.balance.amount : undefined });
    const ask = plan.add.filter((t) => t.review).length;
    setDone(`נוספו ${plan.add.length} תנועות.${ask ? ` ${ask} מהן מחכות לסיווג בכרטיס "מה זה היה?" בבית.` : ''}`);
    setSt(undefined);
  };

  const exp = plan?.add.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0) ?? 0;
  const inc = plan?.add.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0) ?? 0;
  const shown = plan?.add.slice().sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8) ?? [];

  return (
    <Sheet visible={visible} onClose={close} title="ייבוא מהבנק או מהאשראי">
      {!st0 && !busy && (
        <>
          {done ? (
            <Card accent={GRN}><T style={{ fontSize: 13 }}>{done}</T></Card>
          ) : (
            <T style={{ fontSize: 13, color: colors.muted }}>
              באתר של הבנק או של חברת האשראי, בפירוט התנועות, יש כפתור ייצוא לאקסל. בוחרים כאן את הקובץ שירד. הקובץ נקרא בטלפון בלבד, ומה שכבר רשום לא ייכנס פעמיים.
            </T>
          )}
          <Btn label={done ? 'קובץ נוסף' : 'בחירת קובץ'} onPress={pick} />
        </>
      )}
      {busy && <ActivityIndicator color={M} />}
      {err && <T style={{ color: '#c0392b', fontSize: 12 }}>{err}</T>}
      {st0 && plan && (
        <>
          <Card>
            <T style={st.h2}>{st0.issuer ?? (st0.kind === 'bank' ? 'חשבון בנק' : 'כרטיס אשראי')}{st0.from ? ` · ${formatDM(st0.from)} עד ${formatDM(st0.until!)}` : ''}</T>
            <T style={st.muted} numberOfLines={1}>{name}</T>
            <Line a="חדשות" b={String(plan.add.length)} bold />
            {plan.dup > 0 && <Line a="כבר רשומות, ידלגו עליהן" b={String(plan.dup)} />}
            {plan.fix.length > 0 && <Line a="חיובים במטבע חוץ שיקבלו סכום בשקלים" b={String(plan.fix.length)} />}
            {st0.cardBills.length > 0 && <Line a="חיובי אשראי חודשיים, לא נספרים פעמיים" b={String(st0.cardBills.length)} />}
            {exp > 0 && <Line a="הוצאות" b={ils(exp)} />}
            {inc > 0 && <Line a="הכנסות" b={ils(inc)} color={GRN} />}
          </Card>
          {st0.cardBills.length > 0 && (
            <T style={st.muted}>החיוב החודשי של האשראי בבנק הוא סכום של קניות שכבר נרשמות מהכרטיס עצמו, ולכן הוא לא נכנס.</T>
          )}
          <T style={st.label}>של מי התנועות</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            <Chip label="לפי בית העסק" active={wallet === 'auto'} onPress={() => setWallet('auto')} />
            {(Object.keys(wallets) as Wallet[]).map((k) => <Chip key={k} label={wallets[k].label} color={wallets[k].color} active={wallet === k} onPress={() => setWallet(k)} />)}
          </Row>
          {st0.balance && (
            <Row style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <Chip label={`לעדכן יתרה ל-${ils(st0.balance.amount)}`} active={bal} color={M} onPress={() => setBal(!bal)} />
              <T style={st.muted}>נכון ל-{formatDM(st0.balance.date)}</T>
            </Row>
          )}
          {shown.map((t, i) => (
            <View key={i} style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', paddingVertical: 3, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 13, fontWeight: '600' }} numberOfLines={1}>{t.merchant ?? t.category}</T>
                <T style={st.muted}>{formatDM(t.date)} · {t.review ? 'יחכה לסיווג' : t.category}{t.note ? ` · ${t.note}` : ''}</T>
              </View>
              <T style={{ fontSize: 13, fontWeight: '700', color: t.kind === 'income' ? GRN : colors.ink }}>{t.kind === 'income' ? '+' : ''}{ils(t.amount)}</T>
            </View>
          ))}
          {plan.add.length > shown.length && <T style={st.muted}>ועוד {plan.add.length - shown.length}</T>}
          {plan.add.length + plan.fix.length > 0 ? (
            <Btn label={plan.add.length ? `להוסיף ${plan.add.length} תנועות` : 'לעדכן'} onPress={add} />
          ) : (
            <T style={{ fontSize: 13 }}>הכול כבר רשום. אין מה להוסיף.</T>
          )}
          <Btn dark={false} label="קובץ אחר" onPress={pick} />
        </>
      )}
    </Sheet>
  );
}
