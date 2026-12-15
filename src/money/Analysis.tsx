import React from 'react';
import { View } from 'react-native';
import { Row, T } from '../components/ui';
import { hebrewDayLetters } from '../store/dates';
import { useStore } from '../store/store';
import { colors } from '../theme';
import { addMonths, byCategory, heatGrid, ils, inMonth, monthKey, monthLabel, monthTotals } from './logic';
import { useMoney } from './store';
import { Bar, Card, GRN, Line, M, RED, st } from './ui';

export function Analysis() {
  const { m } = useMoney();
  const { today } = useStore();
  const month = monthKey(today);
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5));
  const totals = months.map((mo) => ({ mo, ...monthTotals(m.txs, mo, 'personal') }));
  const max = Math.max(1, ...totals.flatMap((t) => [t.income, t.expense]));
  const net6 = totals.reduce((s, t) => s + t.income - t.expense, 0);

  // monthly review: last full month vs the one before
  const rev = addMonths(month, -1), base = addMonths(month, -2);
  const a = byCategory(inMonth(m.txs, base).filter((t) => t.wallet === 'personal'));
  const b = byCategory(inMonth(m.txs, rev).filter((t) => t.wallet === 'personal'));
  const cats = [...new Set([...Object.keys(a), ...Object.keys(b)])].map((c) => ({ c, a: a[c] ?? 0, b: b[c] ?? 0 })).sort((x, y) => Math.abs(y.b - y.a) - Math.abs(x.b - x.a)).slice(0, 6);
  const tr = monthTotals(m.txs, rev, 'personal'), tb = monthTotals(m.txs, base, 'personal');
  const catMax = Math.max(1, ...cats.flatMap((x) => [x.a, x.b]));

  const heatTxs = m.txs.filter((t) => t.wallet === 'personal' && t.date >= addMonths(month, -2) + '-01');
  const g = heatGrid(heatTxs);
  const gMax = Math.max(1, ...g.flat());
  let peak = { d: 0, b: 0, v: 0 };
  g.forEach((row, d) => row.forEach((v, b2) => { if (v > peak.v) peak = { d, b: b2, v }; }));

  return (
    <View style={{ gap: 10 }}>
      <T style={st.h1}>ניתוח</T>
      <Card>
        <T style={st.h2}>הכנסה מול הוצאה · 6 חודשים</T>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'flex-end', height: 120, gap: 6, marginTop: 6 }}>
          {totals.map((t) => (
            <View key={t.mo} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
              <View style={{ flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 2, height: 90 }}>
                <View style={{ width: 9, height: (t.income / max) * 90, backgroundColor: M, borderRadius: 3 }} />
                <View style={{ width: 9, height: (t.expense / max) * 90, backgroundColor: '#E07A2E', borderRadius: 3 }} />
              </View>
              <T style={{ fontSize: 10, textAlign: 'center' }}>{monthLabel(t.mo)}</T>
              <T style={{ fontSize: 9, textAlign: 'center', color: t.income >= t.expense ? GRN : RED }}>{t.income || t.expense ? Math.round((t.income - t.expense) / 100) / 10 + 'K' : ''}</T>
            </View>
          ))}
        </View>
        <Line a="מאזן 6 חודשים" b={ils(net6)} bold color={net6 >= 0 ? GRN : RED} />
      </Card>

      <Card>
        <T style={st.h2}>סקירת {monthLabel(rev)} מול {monthLabel(base)}</T>
        <Line a="סה״כ הוצאה" b={`${ils(tr.expense)} (${tb.expense ? (tr.expense >= tb.expense ? '+' : '') + Math.round(((tr.expense - tb.expense) / tb.expense) * 100) + '%' : '—'})`} bold />
        <Line a="סה״כ הכנסה" b={ils(tr.income)} />
        {cats.map((x) => (
          <View key={x.c} style={{ gap: 2, marginTop: 4 }}>
            <Line a={x.c} b={`${x.b - x.a >= 0 ? '+' : ''}${ils(x.b - x.a)}`} color={x.b > x.a ? RED : GRN} />
            <Bar p={(x.a / catMax) * 100} color="#ccc" h={4} />
            <Bar p={(x.b / catMax) * 100} color={M} h={4} />
          </View>
        ))}
        {cats.length === 0 && <T style={st.muted}>הסקירה תתמלא אחרי חודש מלא של רישום.</T>}
      </Card>

      <Card>
        <T style={st.h2}>מתי אתה מוציא</T>
        <T style={st.muted}>3 חודשים אחרונים, לפי יום ושעה</T>
        {g.map((row, d) => (
          <Row key={d} style={{ gap: 2 }}>
            <T style={{ width: 14, fontSize: 10 }}>{hebrewDayLetters[d]}</T>
            {row.map((v, i) => <View key={i} style={{ flex: 1, height: 16, borderRadius: 3, backgroundColor: M, opacity: 0.08 + 0.92 * (v / gMax) }} />)}
          </Row>
        ))}
        <Row style={{ gap: 2, paddingRight: 16 }}>{['08', '11', '14', '17', '20', '23'].map((h) => <T key={h} style={{ flex: 1, fontSize: 9, textAlign: 'center', color: colors.muted }}>{h}</T>)}</Row>
        {peak.v > 0 && <T style={{ fontSize: 13, marginTop: 4 }}>השיא: יום {hebrewDayLetters[peak.d]}׳ בין {8 + peak.b * 3}:00 ל-{11 + peak.b * 3}:00.</T>}
      </Card>
    </View>
  );
}
