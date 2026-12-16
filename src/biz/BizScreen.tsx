import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { CheckCircle } from '../components/CheckCircle';
import { Row, T } from '../components/ui';
import { useStore } from '../store/store';
import { addDays, formatDM } from '../store/dates';
import type { BizId } from '../store/types';
import { useMoney } from '../money/store';
import { colors, shadow } from '../theme';
import { BIZ, BIZ_IDS, bizClients, bizHidden, bizHours, bizOf, bizQuietNow, machineLeft, silentDays } from './biz';

const ils = (n: number) => `${Math.round(n).toLocaleString('he-IL')} ₪`;
type Hat = 'me' | BizId;

/** Private | Juice Lab | Tomer Landau: one switch, each world on its own page. */
export function BizScreen() {
  const [hat, setHat] = useState<Hat>('jl');
  const page = hat === 'me' ? colors.bg : BIZ[hat].page;
  return (
    <ScrollView style={{ backgroundColor: page }} contentContainerStyle={{ padding: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center', paddingBottom: 96 }}>
      <View style={s.hats}>
        {(['me', ...BIZ_IDS] as Hat[]).map((h) => {
          const on = h === hat;
          return (
            <Pressable key={h} onPress={() => setHat(h)} style={[s.hat, on && { backgroundColor: colors.ink }]} accessibilityRole="tab" accessibilityState={{ selected: on }}>
              <T style={{ fontWeight: '800', fontSize: 14, textAlign: 'center', color: on ? '#fff' : '#4a4752' }}>{h === 'me' ? 'פרטי' : BIZ[h].name}</T>
            </Pressable>
          );
        })}
      </View>
      {hat === 'me' ? <Private onOpen={setHat} /> : <Business id={hat} />}
    </ScrollView>
  );
}

function Private({ onOpen }: { onOpen: (h: Hat) => void }) {
  const { state, today, tomorrow, dispatch } = useStore();
  const now = new Date();
  const q = state.settings.biz?.quietFrom;
  const from = q === undefined ? 20 : q;
  const hiddenNow = state.tasks.filter((t) => t.date <= today && bizHidden(t, state, now)).length;
  const setQuiet = (v: number | null) => dispatch({ type: 'patchSettings', patch: { biz: { ...state.settings.biz, quietFrom: v } } });
  return (
    <>
      <View>
        <T style={s.sub}>הכובע הפרטי</T>
        <T style={s.title}>רק אתה</T>
      </View>
      <View style={s.card}>
        <T style={s.h}>הגבול</T>
        <T style={s.body}>{from === null ? 'כבוי: משימות של העסקים מופיעות תמיד.' : `אחרי ${from}:00 ובשבת העסקים לא מופיעים במסך היום ולא שולחים התראות. דחוף וקשיח עוברים תמיד, וכל השאר מחכה לבוקר.`}</T>
        <Row style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
          {[19, 20, 21, 22].map((h) => <Pill key={h} label={`מ־${h}:00`} on={from === h} onPress={() => setQuiet(h)} />)}
          <Pill label="בלי גבול" on={from === null} onPress={() => setQuiet(null)} />
        </Row>
        {bizQuietNow(state, now) && hiddenNow > 0 && <T style={[s.body, { marginTop: 6, color: '#16794A' }]}>עכשיו מוסתרות {hiddenNow} משימות של העסקים.</T>}
      </View>
      {BIZ_IDS.map((id) => {
        const tm = state.tasks.filter((t) => !t.done && t.date === tomorrow && bizOf(t, state) === id);
        const td = state.tasks.filter((t) => !t.done && t.date <= today && bizOf(t, state) === id);
        return (
          <Pressable key={id} onPress={() => onOpen(id)} style={s.card} accessibilityRole="button">
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={[s.h, { color: BIZ[id].color }]}>{BIZ[id].name}</T>
              <T style={s.muted}>{td.length} פתוחות · {tm.length} למחר</T>
            </Row>
            {td[0] && <T style={s.body} numberOfLines={1}>הבא: {td[0].title}</T>}
          </Pressable>
        );
      })}
    </>
  );
}

function Business({ id }: { id: BizId }) {
  const { state, today, dispatch } = useStore();
  const { m, md } = useMoney();
  const b = BIZ[id];
  const set = state.settings.biz ?? {};
  const target = set.hours?.[id] ?? (id === 'jl' ? 8 : 4);
  const hours = bizHours(state, id, today);
  const month = today.slice(0, 7);
  const prev = addDays(`${month}-01`, -1).slice(0, 7);
  const txs = m.txs.filter((t) => t.wallet === b.wallet);
  const inc = (mo: string) => txs.filter((t) => t.kind === 'income' && t.date.startsWith(mo)).reduce((a, t) => a + t.amount, 0);
  const exp = (mo: string) => txs.filter((t) => t.kind === 'expense' && t.date.startsWith(mo)).reduce((a, t) => a + t.amount, 0);
  const vat = !!set.vat?.[id];
  const open = state.tasks.filter((t) => !t.done && !t.inbox && bizOf(t, state) === id).sort((a, c) => a.date.localeCompare(c.date) || c.priority - a.priority);
  const waiting = open.filter((t) => t.loop === 'waiting');
  const mine = open.filter((t) => t.loop !== 'waiting');
  const clients = bizClients(state, id).sort((a, c) => silentDays(c, today) - silentDays(a, today));
  const [newTask, setNewTask] = useState('');
  const [newClient, setNewClient] = useState('');
  const [mForm, setMForm] = useState<{ name: string; place: string; every: string } | undefined>();
  const patch = (p: Partial<typeof set>) => dispatch({ type: 'patchSettings', patch: { biz: { ...set, ...p } } });
  const addTask = () => { if (!newTask.trim()) return; dispatch({ type: 'addTask', task: { title: newTask.trim(), world: 'work', priority: 1, date: today, biz: id } }); setNewTask(''); };
  const addClient = () => { if (!newClient.trim()) return; dispatch({ type: 'upsertPerson', p: { name: newClient.trim(), kind: 'client', biz: id, lastContact: today, contacts: [today] } }); setNewClient(''); };
  const machines = id === 'jl' ? [...m.machines].sort((a, c) => (machineLeft(a.lastService, a.everyDays ?? 7, today) ?? -1) - (machineLeft(c.lastService, c.everyDays ?? 7, today) ?? -1)) : [];

  return (
    <>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <T style={s.sub}>{id === 'jl' ? 'מכונות מיץ למשרדים' : 'המותג'}</T>
          <T style={[s.title, { color: b.color }]}>{b.name}</T>
        </View>
        <Pressable onPress={() => patch({ hours: { ...set.hours, [id]: target >= 20 ? 2 : target + 2 } })} accessibilityRole="button" accessibilityLabel="יעד שעות לשבוע">
          <T style={s.muted}>השבוע נתת לזה</T>
          <T style={{ fontWeight: '800', fontSize: 16, color: b.color }}>{hours.toFixed(1)} מתוך {target} ש׳</T>
        </Pressable>
      </Row>

      <Row style={{ gap: 8 }}>
        <Kpi l="נכנס החודש" v={ils(inc(month))} n={inc(prev) ? `חודש שעבר ${ils(inc(prev))}` : 'עוד אין חודש קודם'} />
        <Kpi l="יצא החודש" v={ils(exp(month))} n={inc(month) ? `נשאר ${ils(inc(month) - exp(month) - (vat ? (inc(month) * 18) / 118 : 0))}` : ' '} />
        <Pressable style={{ flex: 1 }} onPress={() => patch({ vat: { ...set.vat, [id]: !vat } })} accessibilityRole="switch" accessibilityState={{ checked: vat }}>
          <Kpi l="קופת מע״מ" v={vat ? ils((inc(month) * 18) / 118) : 'כבוי'} n={vat ? '18% מכל תקבול, בצד' : 'עוסק מורשה? לגעת להפעלה'} />
        </Pressable>
      </Row>
      {!txs.length && <T style={s.muted}>הכנסות והוצאות נכנסות מהכסף: כל עסקה בארנק "{b.name}" נספרת כאן.</T>}

      {id === 'jl' && (
        <View style={s.card}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={s.h}>סיבוב שירות, לפי מה שנגמר</T>
            <Pressable onPress={() => setMForm({ name: '', place: '', every: '7' })} hitSlop={10}><T style={{ color: b.color, fontWeight: '700' }}>+ מכונה</T></Pressable>
          </Row>
          {!machines.length && !mForm && <T style={s.body}>עוד אין מכונות. מוסיפים כל מכונה עם המקום וכל כמה ימים מגיעים אליה, והסיבוב מסתדר לבד לפי מה שהכי ריק.</T>}
          {machines.map((x) => {
            const left = machineLeft(x.lastService, x.everyDays ?? 7, today);
            const c = left === undefined ? colors.muted : left < 0.25 ? '#B4501E' : left < 0.5 ? '#2F6FDB' : '#16794A';
            return (
              <View key={x.id} style={{ gap: 4, marginTop: 8 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T style={{ fontSize: 14 }}>{x.place || x.client ? `${x.place || x.client} · ` : ''}{x.name}</T>
                  <Row style={{ gap: 10 }}>
                    <T style={{ fontSize: 12, fontWeight: '800', color: c }}>{left === undefined ? 'עוד לא ביקרת' : left === 0 ? 'כנראה ריקה' : `נשאר ~${Math.round(left * 100)}%`}</T>
                    <Pressable onPress={() => md({ type: 'upsertMachine', m: { ...x, lastService: today } })} style={s.mini} accessibilityRole="button"><T style={{ fontSize: 12 }}>ביקרתי</T></Pressable>
                  </Row>
                </Row>
                <View style={s.bar}><View style={{ height: 6, width: `${Math.round((left ?? 0) * 100)}%`, backgroundColor: c }} /></View>
              </View>
            );
          })}
          {mForm && (
            <View style={{ gap: 8, marginTop: 8 }}>
              <TextInput value={mForm.name} onChangeText={(v) => setMForm({ ...mForm, name: v })} placeholder="שם המכונה" style={s.input} />
              <TextInput value={mForm.place} onChangeText={(v) => setMForm({ ...mForm, place: v })} placeholder="איפה היא (לקוח / משרד)" style={s.input} />
              <TextInput value={mForm.every} onChangeText={(v) => setMForm({ ...mForm, every: v.replace(/\D/g, '') })} placeholder="כל כמה ימים מגיעים" keyboardType="number-pad" style={s.input} />
              <Row style={{ gap: 8 }}>
                <Pressable onPress={() => { if (mForm.name.trim()) md({ type: 'upsertMachine', m: { name: mForm.name.trim(), place: mForm.place.trim() || undefined, everyDays: Number(mForm.every) || 7, installedAt: today } }); setMForm(undefined); }} style={[s.btn, { backgroundColor: b.color }]}><T style={{ color: '#fff', fontWeight: '800', textAlign: 'center' }}>להוסיף</T></Pressable>
                <Pressable onPress={() => setMForm(undefined)} style={[s.btn, { backgroundColor: colors.soft }]}><T style={{ textAlign: 'center' }}>ביטול</T></Pressable>
              </Row>
            </View>
          )}
        </View>
      )}

      <View style={s.card}>
        <T style={s.h}>מה פתוח</T>
        {!mine.length && <T style={s.body}>אין משימות פתוחות. משימה עם "{id === 'jl' ? 'מכונה' : 'לנדאו'}" בשם נכנסת לכאן לבד.</T>}
        {mine.slice(0, 8).map((t) => (
          <Row key={t.id} style={{ gap: 10, minHeight: 44 }}>
            <CheckCircle done={false} priority={t.priority} onPress={() => dispatch({ type: 'toggleTask', id: t.id })} />
            <T style={{ flex: 1, fontSize: 14 }}>{t.title}</T>
            <T style={s.muted}>{t.date < today ? 'מאתמול' : t.date === today ? 'היום' : formatDM(t.date)}</T>
          </Row>
        ))}
        <Row style={{ gap: 8, marginTop: 6 }}>
          <TextInput value={newTask} onChangeText={setNewTask} onSubmitEditing={addTask} placeholder="משימה חדשה" style={[s.input, { flex: 1 }]} returnKeyType="done" />
          <Pressable onPress={addTask} style={[s.mini, { backgroundColor: b.color, borderColor: b.color }]}><T style={{ color: '#fff', fontWeight: '800' }}>+</T></Pressable>
        </Row>
      </View>

      <View style={s.card}>
        <T style={s.h}>לקוחות</T>
        {!clients.length && <T style={s.body}>עוד אין לקוחות. לקוח שלא דיברת איתו 30 יום יעלה כאן כתזכורת.</T>}
        {clients.map((p) => {
          const d = silentDays(p, today);
          return (
            <Row key={p.id} style={{ justifyContent: 'space-between', minHeight: 44 }}>
              <View style={{ flex: 1 }}>
                <T style={{ fontSize: 14 }}>{p.name}</T>
                <T style={[s.muted, d >= 30 && { color: '#B4501E' }]}>{d === Infinity ? 'עוד לא נרשם קשר' : d === 0 ? 'דיברתם היום' : `בלי קשר ${d} ימים`}</T>
              </View>
              <Pressable onPress={() => dispatch({ type: 'touchPerson', id: p.id, date: today })} style={s.mini}><T style={{ fontSize: 12 }}>דיברנו</T></Pressable>
            </Row>
          );
        })}
        <Row style={{ gap: 8, marginTop: 6 }}>
          <TextInput value={newClient} onChangeText={setNewClient} onSubmitEditing={addClient} placeholder="לקוח חדש" style={[s.input, { flex: 1 }]} returnKeyType="done" />
          <Pressable onPress={addClient} style={[s.mini, { backgroundColor: b.color, borderColor: b.color }]}><T style={{ color: '#fff', fontWeight: '800' }}>+</T></Pressable>
        </Row>
      </View>

      <View style={[s.card, { backgroundColor: colors.ink }]}>
        <T style={{ color: '#9fe3bf', fontSize: 12 }}>מחכה לאחרים</T>
        {!waiting.length && <T style={{ color: '#fff', fontSize: 14 }}>אף אחד לא תקוע אצל מישהו אחר. משימה שמסמנים "מחכה ל..." מגיעה לכאן עם שם ותאריך.</T>}
        {waiting.map((t) => (
          <T key={t.id} style={{ color: '#fff', fontSize: 14 }}>{t.title} · {state.people.find((p) => p.id === t.personId)?.name ?? ''} · מ־{formatDM(t.date)}</T>
        ))}
      </View>
    </>
  );
}

function Kpi({ l, v, n }: { l: string; v: string; n: string }) {
  return (
    <View style={[s.card, { flex: 1, padding: 10, gap: 2 }]}>
      <T style={{ fontSize: 11, color: colors.muted }}>{l}</T>
      <T style={{ fontSize: 16, fontWeight: '800' }} numberOfLines={1}>{v}</T>
      <T style={{ fontSize: 11, color: colors.muted }} numberOfLines={2}>{n}</T>
    </View>
  );
}

function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.pill, on && { backgroundColor: colors.ink, borderColor: colors.ink }]} accessibilityState={{ selected: on }}>
      <T style={{ fontSize: 13, color: on ? '#fff' : colors.ink }}>{label}</T>
    </Pressable>
  );
}

const s = StyleSheet.create({
  hats: { flexDirection: 'row-reverse', backgroundColor: '#fff', borderRadius: 999, padding: 4, gap: 4, ...shadow },
  hat: { flex: 1, minHeight: 40, borderRadius: 999, justifyContent: 'center' },
  sub: { fontSize: 12, color: colors.muted },
  title: { fontSize: 28, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 4 },
  h: { fontWeight: '800', fontSize: 14 },
  body: { fontSize: 13, color: '#4a4752', lineHeight: 19 },
  muted: { fontSize: 12, color: colors.muted },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.soft, overflow: 'hidden' },
  mini: { borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 12, minHeight: 32, justifyContent: 'center' },
  input: { backgroundColor: colors.bg, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, textAlign: 'right', fontSize: 15 },
  btn: { flex: 1, borderRadius: 12, minHeight: 44, justifyContent: 'center' },
  pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff' },
});
