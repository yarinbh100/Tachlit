import { AppleHealthCard } from './AppleHealth';
import { WakeSec } from './WakeSec';
import React, { useState } from 'react';
import { useQuick } from '../components/quick';
import { Pressable, ScrollView, View } from 'react-native';
import { Btn, Chip, Row, T } from '../components/ui';
import { Bar, Card, Field, Gauge, st } from '../money/ui';
import { addDays, formatDM, fromKey, hebrewDayLetters, weekOf } from '../store/dates';
import { useStore } from '../store/store';
import { colors, shadow } from '../theme';
import { checkupDue, daysLeft, sleepHours, useHealth, weekStreak, weekWorkouts } from './store';

const C = { meds: '#1E9C7A', work: '#E07A2E', sleep: '#4A5BC4', appt: '#D9485F', treat: '#7A55C8', check: '#E0A82E' };
type Sec = 'meds' | 'work' | 'sleep' | 'appt' | 'treat' | 'check';
const TITLES: Record<Sec, string> = { meds: 'תרופות', work: 'אימונים', sleep: 'שינה', appt: 'תורים', treat: 'טיפולים', check: 'בדיקות תקופתיות' };
const pad = (n: number) => String(n).padStart(2, '0');
const nowHM = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

function parseDate(v: string, today: string) {
  const m = v.trim().match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?$/);
  if (!m) return undefined;
  let y = m[3] ? +m[3] : +today.slice(0, 4);
  if (y < 100) y += 2000;
  return `${y}-${pad(+m[2])}-${pad(+m[1])}`;
}

export function HealthScreen() {
  const [sec, setSec] = useState<Sec>();
  useQuick('health:meds', () => setSec('meds'));
  useQuick('health:work', () => setSec('work'));
  useQuick('health:appt', () => setSec('appt'));
  useQuick('health:sleep', () => setSec('sleep'));
  return (
    <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
      {!sec ? <Dashboard open={setSec} /> : (
        <>
          <Pressable onPress={() => setSec(undefined)}><T style={{ color: C[sec], fontWeight: '800' }}>› בריאות</T></Pressable>
          {sec !== 'sleep' && <T style={st.h1}>{TITLES[sec]}</T>}
          {sec === 'meds' && <Meds />}
          {sec === 'work' && <Workouts />}
          {sec === 'sleep' && <SleepSec />}
          {sec === 'appt' && <Appts />}
          {sec === 'treat' && <Treatments />}
          {sec === 'check' && <Checkups />}
        </>
      )}
      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

function Tile({ title, color, onPress, children }: { title: string; color: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} style={{ flex: 1, backgroundColor: '#fff', borderRadius: 18, padding: 12, gap: 6, minHeight: 112 , ...shadow }}>
      <Row style={{ justifyContent: 'space-between' }}><T style={{ fontWeight: '800', color }}>{title}</T><T style={{ color: '#bbb', fontSize: 16 }}>‹</T></Row>
      {children}
    </Pressable>
  );
}

function Dashboard({ open }: { open: (s: Sec) => void }) {
  const { h } = useHealth();
  const { today } = useStore();
  const doses = h.meds.flatMap((m) => m.times.map((t) => ({ m, t, taken: (m.log[today] ?? []).includes(t) })));
  const taken = doses.filter((d) => d.taken).length;
  const nextDose = doses.filter((d) => !d.taken).sort((a, b) => a.t.localeCompare(b.t))[0];
  const week = weekOf(today);
  const lastSleep = h.sleep[h.sleep.length - 1];
  const ww = weekWorkouts(h, today).length;
  const plan = h.plan.find((p) => p.weekday === fromKey(today).getDay());
  const nextAppt = h.appts.filter((a) => a.date >= today).sort((a, b) => (a.date + pad(a.hour)).localeCompare(b.date + pad(b.hour)))[0];
  const tr = h.treatments.find((t) => t.done.length < t.total);
  const overdue = h.checkups.filter((c) => checkupDue(c, today).overdue);
  const low = h.meds.filter((m) => (daysLeft(m) ?? 99) <= 7);
  return (
    <>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={st.h1}>בריאות</T>
        <View style={{ backgroundColor: '#e6f6ec', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}><T style={{ fontSize: 12, color: C.meds, fontWeight: '700' }}>נשמר רק אצלך</T></View>
      </Row>
      <Row style={{ gap: 10, alignItems: 'stretch' }}>
        <Tile title="תרופות" color={C.meds} onPress={() => open('meds')}>
          {doses.length ? (
            <Row style={{ gap: 8 }}>
              <Gauge p={taken / doses.length} color={C.meds} size={46}><T style={{ fontWeight: '800', fontSize: 12, textAlign: 'center' }}>{taken}/{doses.length}</T></Gauge>
              <T style={{ fontSize: 12, flex: 1 }}>{nextDose ? `הבאה ${nextDose.t}\n${nextDose.m.name}` : 'הכול נלקח היום'}</T>
            </Row>
          ) : <T style={st.muted}>+ תרופה קבועה</T>}
          {low.length > 0 && <T style={{ fontSize: 11, color: C.appt }}>{low[0].name} נגמרת בקרוב</T>}
        </Tile>
        <Tile title="שינה" color={C.sleep} onPress={() => open('sleep')}>
          <T style={{ fontSize: 22, fontWeight: '800', color: C.sleep }}>{lastSleep ? `${Math.floor(lastSleep.hours)}:${pad(Math.round((lastSleep.hours % 1) * 60))}` : '—'}</T>
          <Row style={{ gap: 2, alignItems: 'flex-end', height: 22 }}>
            {week.map((k) => { const x = h.sleep.find((s) => s.date === k); return <View key={k} style={{ flex: 1, height: x ? `${Math.min(100, (x.hours / 9) * 100)}%` : 3, backgroundColor: x && x.hours >= h.sleepGoal ? C.sleep : C.sleep + '66', borderRadius: 2 }} />; })}
          </Row>
        </Tile>
      </Row>
      <Row style={{ gap: 10, alignItems: 'stretch' }}>
        <Tile title="אימונים" color={C.work} onPress={() => open('work')}>
          <Row style={{ gap: 8 }}>
            <Gauge p={ww / h.weeklyGoal} color={C.work} size={46}><T style={{ fontWeight: '800', fontSize: 12, textAlign: 'center' }}>{ww}/{h.weeklyGoal}</T></Gauge>
            <T style={{ fontSize: 12, flex: 1 }}>{plan ? `היום${plan.hour != null ? ` ${pad(plan.hour)}:00` : ''}\n${plan.title}` : 'אין אימון היום'}</T>
          </Row>
        </Tile>
        <Tile title="תורים" color={C.appt} onPress={() => open('appt')}>
          {nextAppt ? (<><T style={{ fontSize: 12 }}>{hebrewDayLetters[fromKey(nextAppt.date).getDay()]}׳ {formatDM(nextAppt.date)} {pad(nextAppt.hour)}:{pad(nextAppt.minute)}</T><T style={{ fontWeight: '800' }}>{nextAppt.title}</T></>) : <T style={st.muted}>אין תורים קרובים</T>}
        </Tile>
      </Row>
      <Row style={{ gap: 10, alignItems: 'stretch' }}>
        <Tile title="טיפולים" color={C.treat} onPress={() => open('treat')}>
          {tr ? (<><T style={{ fontSize: 12 }}>{tr.name}</T><Bar p={(tr.done.length / tr.total) * 100} color={C.treat} /><T style={st.muted}>{tr.done.length} מתוך {tr.total}</T></>) : <T style={st.muted}>אין טיפול פעיל</T>}
        </Tile>
        <Tile title="בדיקות" color={C.check} onPress={() => open('check')}>
          {h.checkups.length ? (<><T style={{ fontSize: 12, color: overdue.length ? C.appt : C.meds }}>{overdue.length ? `${overdue.length} עברו זמנן` : 'הכול בזמן'}</T><T style={st.muted} numberOfLines={2}>{overdue.map((c) => c.name).join(', ')}</T></>) : <T style={st.muted}>+ בדיקה תקופתית</T>}
        </Tile>
      </Row>
      <AppleHealthCard />
    </>
  );
}

function Meds() {
  const { h, hd } = useHealth();
  const { today, dispatch } = useStore();
  const [f, setF] = useState({ name: '', dose: '', times: '08:00', stock: '' });
  const [made, setMade] = useState<string[]>([]);
  const days = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  return (
    <>
      {h.meds.length > 0 && <Card><T style={st.h2}>היום</T><Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {h.meds.flatMap((m) => m.times.map((t) => { const on = (m.log[today] ?? []).includes(t); return <Chip key={m.id + t} label={`${on ? '✓ ' : ''}${t} ${m.name}`} active={on} color={C.meds} onPress={() => hd({ type: 'takeMed', id: m.id, day: today, time: t })} />; }))}
      </Row></Card>}
      {h.meds.length > 0 && <Card>
        <T style={st.h2}>30 יום אחרונים</T>
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 3 }}>
          {days.map((d) => { const need = h.meds.reduce((a, m) => a + m.times.length, 0); const got = h.meds.reduce((a, m) => a + (m.log[d]?.length ?? 0), 0); return <View key={d} style={{ width: '8.9%', height: 10, borderRadius: 2, backgroundColor: got >= need ? C.meds : got ? '#f3d9a0' : '#eee' }} />; })}
        </View>
      </Card>}
      {h.meds.map((m) => {
        const dl = daysLeft(m);
        return (
          <Card key={m.id}>
            <Row style={{ justifyContent: 'space-between' }}><T style={st.h2}>{m.name}</T><T style={st.muted}>{m.stock != null ? `${m.stock} נשארו` : ''}</T></Row>
            <T style={st.muted}>{[m.dose, m.times.join(' · ')].filter(Boolean).join(' · ')}</T>
            {m.stock != null && <Bar p={Math.min(100, ((dl ?? 0) / 30) * 100)} color={(dl ?? 99) <= 7 ? C.appt : C.meds} />}
            {(dl ?? 99) <= 7 && (
              made.includes(m.id) ? <T style={{ color: C.meds, fontSize: 12 }}>נוצרה משימה ✓</T> :
              <Row style={{ gap: 6 }}><T style={{ fontSize: 12, flex: 1 }}>נגמרת בעוד {dl} ימים</T><Chip label="תזכורת לקנות" active color={colors.ink} onPress={() => { dispatch({ type: 'addTask', task: { title: `לקנות / לחדש מרשם: ${m.name}`, world: 'personal', priority: 1, date: today, minutes: 20 } }); setMade([...made, m.id]); }} /></Row>
            )}
            <Row style={{ gap: 8 }}>
              <Pressable onPress={() => hd({ type: 'restock', id: m.id, stock: (m.stock ?? 0) + 30 })}><T style={{ fontSize: 12, color: C.meds }}>+30 למלאי</T></Pressable>
              <Pressable onPress={() => hd({ type: 'delMed', id: m.id })}><T style={{ fontSize: 12, color: C.appt }}>מחק</T></Pressable>
            </Row>
          </Card>
        );
      })}
      <Card>
        <T style={st.h2}>+ תרופה קבועה</T>
        <Field placeholder="שם" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />
        <Row style={{ gap: 6 }}>
          <View style={{ flex: 1 }}><Field placeholder="מינון" value={f.dose} onChangeText={(v) => setF({ ...f, dose: v })} /></View>
          <View style={{ flex: 1 }}><Field placeholder="מלאי (יח׳)" keyboardType="numeric" value={f.stock} onChangeText={(v) => setF({ ...f, stock: v })} /></View>
        </Row>
        <Field placeholder="שעות, למשל 08:00, 21:00" value={f.times} onChangeText={(v) => setF({ ...f, times: v })} />
        <Btn label="הוסף" onPress={() => {
          const times = f.times.split(/[,\s]+/).filter((t) => /^\d{1,2}:\d{2}$/.test(t)).map((t) => t.padStart(5, '0'));
          if (!f.name.trim() || !times.length) return;
          hd({ type: 'addMed', m: { name: f.name.trim(), dose: f.dose || undefined, times, stock: f.stock ? +f.stock : undefined } });
          setF({ name: '', dose: '', times: '08:00', stock: '' });
        }} />
      </Card>
    </>
  );
}

function Workouts() {
  const { h, hd } = useHealth();
  const { today, dispatch } = useStore();
  const [w, setW] = useState({ title: '', minutes: '45' });
  const [ex, setEx] = useState<{ name: string; sets: string; reps: string; weight: string }[]>([]);
  const [planF, setPlanF] = useState<{ wd: number; title: string; hour: string }>({ wd: fromKey(today).getDay(), title: '', hour: '19' });
  const [added, setAdded] = useState(false);
  const week = weekOf(today);
  const done = (k: string) => h.workouts.some((x) => x.date === k);
  const month = h.workouts.filter((x) => x.date.slice(0, 7) === today.slice(0, 7)).length;
  const lastOf = (name: string) => [...h.workouts].reverse().flatMap((x) => x.exercises).find((e) => e.name === name);
  const names = [...new Set(h.workouts.flatMap((x) => x.exercises.map((e) => e.name)))];
  return (
    <>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          {week.map((k, i) => { const p = h.plan.find((x) => x.weekday === i); return (
            <View key={k} style={{ alignItems: 'center', gap: 3, flex: 1 }}>
              <T style={st.muted}>{hebrewDayLetters[i]}</T>
              <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: done(k) ? C.work : p ? '#999' : '#ddd', backgroundColor: done(k) ? C.work : 'transparent', borderStyle: p || done(k) ? 'solid' : 'dashed' }} />
            </View>
          ); })}
        </Row>
      </Card>
      <Row style={{ gap: 10 }}>
        <Card style={{ flex: 1 }}><T style={st.muted}>רצף שבועות</T><T style={[st.big, { color: C.work }]}>{weekStreak(h, today)}</T></Card>
        <Card style={{ flex: 1 }}><T style={st.muted}>החודש</T><T style={[st.big, { color: C.work }]}>{month}</T></Card>
      </Row>
      {names.slice(0, 4).map((n) => { const l = lastOf(n)!; return <Card key={n}><Row style={{ justifyContent: 'space-between' }}><T style={{ fontWeight: '700' }}>{n}</T><T style={st.muted}>{l.sets}×{l.reps} · {l.weight} ק״ג</T></Row><T style={{ fontSize: 12, color: C.meds }}>הפעם: נסה {l.weight + 2.5} ק״ג</T></Card>; })}
      <Card>
        <T style={st.h2}>רישום אימון</T>
        <Row style={{ gap: 6 }}>
          <View style={{ flex: 2 }}><Field placeholder="מה, למשל רגליים" value={w.title} onChangeText={(v) => setW({ ...w, title: v })} /></View>
          <View style={{ flex: 1 }}><Field placeholder="דקות" keyboardType="numeric" value={w.minutes} onChangeText={(v) => setW({ ...w, minutes: v })} /></View>
        </Row>
        {ex.map((e, i) => (
          <Row key={i} style={{ gap: 4 }}>
            <View style={{ flex: 2 }}><Field placeholder="תרגיל" value={e.name} onChangeText={(v) => setEx(ex.map((x, j) => (j === i ? { ...x, name: v } : x)))} /></View>
            <View style={{ flex: 1 }}><Field placeholder="סטים" keyboardType="numeric" value={e.sets} onChangeText={(v) => setEx(ex.map((x, j) => (j === i ? { ...x, sets: v } : x)))} /></View>
            <View style={{ flex: 1 }}><Field placeholder="חזרות" keyboardType="numeric" value={e.reps} onChangeText={(v) => setEx(ex.map((x, j) => (j === i ? { ...x, reps: v } : x)))} /></View>
            <View style={{ flex: 1 }}><Field placeholder="ק״ג" keyboardType="numeric" value={e.weight} onChangeText={(v) => setEx(ex.map((x, j) => (j === i ? { ...x, weight: v } : x)))} /></View>
          </Row>
        ))}
        <Pressable onPress={() => setEx([...ex, { name: '', sets: '3', reps: '10', weight: '' }])}><T style={{ color: C.work }}>+ תרגיל</T></Pressable>
        <Btn label="שמור אימון" onPress={() => {
          if (!w.title.trim()) return;
          hd({ type: 'addWorkout', w: { date: today, title: w.title.trim(), minutes: +w.minutes || 45, exercises: ex.filter((e) => e.name.trim()).map((e) => ({ name: e.name.trim(), sets: +e.sets || 0, reps: +e.reps || 0, weight: +e.weight || 0 })) } });
          setW({ title: '', minutes: '45' }); setEx([]);
        }} />
      </Card>
      <Card>
        <T style={st.h2}>תוכנית שבועית</T>
        {h.plan.sort((a, b) => a.weekday - b.weekday).map((p) => (
          <Row key={p.weekday} style={{ justifyContent: 'space-between' }}>
            <T>{hebrewDayLetters[p.weekday]}׳ · {p.title}{p.hour != null ? ` · ${pad(p.hour)}:00` : ''}</T>
            <Pressable onPress={() => hd({ type: 'setPlan', weekday: p.weekday })}><T style={{ color: C.appt, fontSize: 12 }}>הסר</T></Pressable>
          </Row>
        ))}
        <Row style={{ gap: 4, flexWrap: 'wrap' }}>{hebrewDayLetters.map((l, i) => <Chip key={i} label={l} active={planF.wd === i} color={C.work} onPress={() => setPlanF({ ...planF, wd: i })} />)}</Row>
        <Row style={{ gap: 6 }}>
          <View style={{ flex: 2 }}><Field placeholder="אימון" value={planF.title} onChangeText={(v) => setPlanF({ ...planF, title: v })} /></View>
          <View style={{ flex: 1 }}><Field placeholder="שעה" keyboardType="numeric" value={planF.hour} onChangeText={(v) => setPlanF({ ...planF, hour: v })} /></View>
        </Row>
        <Btn dark={false} label="+ לתוכנית" onPress={() => { if (planF.title.trim()) { hd({ type: 'setPlan', weekday: planF.wd, title: planF.title.trim(), hour: planF.hour ? +planF.hour : undefined }); setPlanF({ ...planF, title: '' }); } }} />
        {h.plan.length > 0 && (added ? <T style={{ color: C.meds }}>נכנס ליומן</T> :
          <Btn label="לשים את האימונים של השבוע ביומן" onPress={() => {
            week.forEach((k, i) => { const p = h.plan.find((x) => x.weekday === i); if (p && k >= today) dispatch({ type: 'upsertEvent', e: { title: `אימון: ${p.title}`, date: k, hour: p.hour ?? 19, minute: 0, minutes: 60 } }); });
            setAdded(true);
          }} />)}
      </Card>
      <Card>
        <T style={st.muted}>יעד אימונים בשבוע</T>
        <Row style={{ gap: 6 }}>{[2, 3, 4, 5, 6].map((n) => <Chip key={n} label={String(n)} active={h.weeklyGoal === n} color={C.work} onPress={() => hd({ type: 'set', patch: { weeklyGoal: n } })} />)}</Row>
      </Card>
    </>
  );
}

function SleepSec() {
  const { h, hd } = useHealth();
  const { today } = useStore();
  const [f, setF] = useState({ bed: '23:30', wake: '07:00' });
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const rec = h.sleep.filter((s) => s.date >= last7[0]);
  const avg = rec.length ? rec.reduce((a, s) => a + s.hours, 0) / rec.length : 0;
  const mins = (t: string) => { const [a, b] = t.split(':').map(Number); return (a < 12 ? a + 24 : a) * 60 + b; };
  const bedAvg = rec.length ? rec.reduce((a, s) => a + mins(s.bed), 0) / rec.length : 0;
  const spread = rec.length ? Math.round(Math.max(...rec.map((s) => Math.abs(mins(s.bed) - bedAvg)))) : 0;
  const hm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(Math.round(m % 60))}`;
  return (
    <>
      <WakeSec />
      <Card>
        <Row style={{ justifyContent: 'space-between' }}><T style={st.h2}>7 לילות</T><T style={st.muted}>ממוצע {avg ? `${Math.floor(avg)}:${pad(Math.round((avg % 1) * 60))}` : '—'} · יעד {h.sleepGoal}</T></Row>
        <Row style={{ gap: 4, alignItems: 'flex-end', height: 80 }}>
          {last7.map((k) => { const x = h.sleep.find((s) => s.date === k); return <View key={k} style={{ flex: 1, height: x ? `${Math.min(100, (x.hours / 9) * 100)}%` : 3, backgroundColor: x && x.hours >= h.sleepGoal ? C.sleep : C.sleep + '66', borderRadius: 3 }} />; })}
        </Row>
        <Row style={{ gap: 4 }}>{last7.map((k) => <T key={k} style={[st.muted, { flex: 1, textAlign: 'center' }]}>{hebrewDayLetters[fromKey(k).getDay()]}</T>)}</Row>
      </Card>
      {rec.length >= 3 && <Card accent={C.sleep}>
        <T>הולך לישון בממוצע ב-{hm(bedAvg)}, בפיזור של עד {spread} דקות.</T>
        {avg < h.sleepGoal && <T style={st.muted}>חסרות לך {Math.round((h.sleepGoal - avg) * 60)} דקות בלילה. שווה להקדים את סגירת היום בהגדרות.</T>}
      </Card>}
      <Card>
        <T style={st.h2}>הלילה שעבר</T>
        <Row style={{ gap: 6 }}>
          <View style={{ flex: 1 }}><T style={st.label}>נרדמתי</T><Field value={f.bed} onChangeText={(v) => setF({ ...f, bed: v })} /></View>
          <View style={{ flex: 1 }}><T style={st.label}>קמתי</T><Field value={f.wake} onChangeText={(v) => setF({ ...f, wake: v })} /></View>
        </Row>
        <Btn label="שמור" onPress={() => { if (/^\d{1,2}:\d{2}$/.test(f.bed) && /^\d{1,2}:\d{2}$/.test(f.wake)) hd({ type: 'logSleep', s: { date: today, bed: f.bed.padStart(5, '0'), wake: f.wake.padStart(5, '0'), hours: sleepHours(f.bed, f.wake) } }); }} />
        <T style={st.muted}>מחוברים לאפל בריאות? אז זה נכנס לבד.</T>
      </Card>
      <Card>
        <T style={st.muted}>יעד שינה</T>
        <Row style={{ gap: 6 }}>{[6.5, 7, 7.5, 8].map((n) => <Chip key={n} label={String(n)} active={h.sleepGoal === n} color={C.sleep} onPress={() => hd({ type: 'set', patch: { sleepGoal: n } })} />)}</Row>
      </Card>
    </>
  );
}

function Appts() {
  const { h, hd } = useHealth();
  const { today, dispatch } = useStore();
  const [f, setF] = useState({ title: '', date: '', time: '09:00', place: '', prep: '' });
  const next = h.appts.filter((a) => a.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = h.appts.filter((a) => a.date < today).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <>
      {next.length === 0 && <T style={st.muted}>אין תורים קרובים.</T>}
      {next.map((a) => (
        <Card key={a.id} accent={C.appt}>
          <Row style={{ justifyContent: 'space-between' }}><T style={st.h2}>{a.title}</T><Pressable onPress={() => hd({ type: 'delAppt', id: a.id })}><T style={{ color: C.appt, fontSize: 12 }}>מחק</T></Pressable></Row>
          <T style={st.muted}>{hebrewDayLetters[fromKey(a.date).getDay()]}׳ {formatDM(a.date)} · {pad(a.hour)}:{pad(a.minute)}{a.place ? ` · ${a.place}` : ''}</T>
          {a.prep ? <T style={{ fontSize: 13 }}>הכנה: {a.prep}</T> : null}
        </Card>
      ))}
      {past.length > 0 && <T style={st.h2}>היסטוריה</T>}
      {past.slice(0, 6).map((a) => (
        <Card key={a.id}>
          <T style={{ fontWeight: '700' }}>{formatDM(a.date)} · {a.title}</T>
          <Field placeholder="מה הרופא אמר?" value={a.notes ?? ''} onChangeText={(v) => hd({ type: 'updAppt', id: a.id, patch: { notes: v } })} />
        </Card>
      ))}
      <Card>
        <T style={st.h2}>+ תור</T>
        <Field placeholder="למי, למשל רופא עור" value={f.title} onChangeText={(v) => setF({ ...f, title: v })} />
        <Row style={{ gap: 6 }}>
          <View style={{ flex: 1 }}><Field placeholder="תאריך 19/12" value={f.date} onChangeText={(v) => setF({ ...f, date: v })} /></View>
          <View style={{ flex: 1 }}><Field placeholder="שעה" value={f.time} onChangeText={(v) => setF({ ...f, time: v })} /></View>
        </Row>
        <Field placeholder="מקום (לא חובה)" value={f.place} onChangeText={(v) => setF({ ...f, place: v })} />
        <Field placeholder="הכנה, למשל צום / להביא הפניה (לא חובה)" value={f.prep} onChangeText={(v) => setF({ ...f, prep: v })} />
        <T style={st.muted}>נכנס ליומן, וההכנה הופכת למשימה ביום שלפני.</T>
        <Btn label="הוסף" onPress={() => {
          const d = parseDate(f.date, today); const tm = f.time.match(/^(\d{1,2}):(\d{2})$/);
          if (!f.title.trim() || !d || !tm) return;
          hd({ type: 'addAppt', a: { title: f.title.trim(), date: d, hour: +tm[1], minute: +tm[2], place: f.place || undefined, prep: f.prep || undefined } });
          dispatch({ type: 'upsertEvent', e: { title: `🩺 ${f.title.trim()}`, date: d, hour: +tm[1], minute: +tm[2], minutes: 45, place: f.place || undefined } });
          if (f.prep.trim()) dispatch({ type: 'addTask', task: { title: `הכנה ל${f.title.trim()}: ${f.prep.trim()}`, world: 'personal', priority: 1, date: addDays(d, -1) < today ? today : addDays(d, -1), minutes: 15 } });
          setF({ title: '', date: '', time: '09:00', place: '', prep: '' });
        }} />
      </Card>
    </>
  );
}

function Treatments() {
  const { h, hd } = useHealth();
  const { today, dispatch } = useStore();
  const [f, setF] = useState({ name: '', total: '6' });
  const [made, setMade] = useState<string[]>([]);
  return (
    <>
      {h.treatments.map((t) => (
        <Card key={t.id} accent={C.treat}>
          <Row style={{ gap: 12 }}>
            <Gauge p={t.done.length / t.total} color={C.treat} size={52}><T style={{ fontWeight: '800', fontSize: 12, textAlign: 'center' }}>{t.done.length}/{t.total}</T></Gauge>
            <View style={{ flex: 1 }}>
              <T style={st.h2}>{t.name}</T>
              <T style={st.muted}>{t.done.length ? `אחרון: ${formatDM(t.done[t.done.length - 1])}` : 'עוד לא התחיל'}</T>
            </View>
          </Row>
          {t.done.length < t.total && (
            <Row style={{ gap: 6 }}>
              <Chip label="✓ מפגש בוצע היום" active color={C.treat} onPress={() => hd({ type: 'treatDone', id: t.id, day: today })} />
              {made.includes(t.id) ? <T style={{ color: C.meds, fontSize: 12 }}>נוצרה משימה ✓</T> : <Chip label="תזכורת לקבוע" onPress={() => { dispatch({ type: 'addTask', task: { title: `לקבוע מפגש ${t.done.length + 1}: ${t.name}`, world: 'personal', priority: 1, date: today, minutes: 10 } }); setMade([...made, t.id]); }} />}
            </Row>
          )}
          <Pressable onPress={() => hd({ type: 'delTreatment', id: t.id })}><T style={{ color: C.appt, fontSize: 12 }}>מחק</T></Pressable>
        </Card>
      ))}
      <Card>
        <T style={st.h2}>+ טיפול בסדרה</T>
        <Row style={{ gap: 6 }}>
          <View style={{ flex: 2 }}><Field placeholder="שם, למשל פיזיותרפיה" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} /></View>
          <View style={{ flex: 1 }}><Field placeholder="מפגשים" keyboardType="numeric" value={f.total} onChangeText={(v) => setF({ ...f, total: v })} /></View>
        </Row>
        <Btn label="הוסף" onPress={() => { if (f.name.trim()) { hd({ type: 'addTreatment', t: { name: f.name.trim(), total: +f.total || 6 } }); setF({ name: '', total: '6' }); } }} />
      </Card>
    </>
  );
}

function Checkups() {
  const { h, hd } = useHealth();
  const { today, dispatch } = useStore();
  const [f, setF] = useState({ name: '', every: '12', last: '' });
  const [made, setMade] = useState<string[]>([]);
  const list = [...h.checkups].sort((a, b) => checkupDue(a, today).due.localeCompare(checkupDue(b, today).due));
  return (
    <>
      {list.map((c) => {
        const d = checkupDue(c, today);
        const soon = !d.overdue && d.due <= addDays(today, 30);
        const color = d.overdue ? C.appt : soon ? C.check : C.meds;
        return (
          <Card key={c.id}>
            <Row style={{ gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
              <View style={{ flex: 1 }}>
                <T style={{ fontWeight: '700' }}>{c.name}</T>
                <T style={st.muted}>{c.last ? `אחרון ${formatDM(c.last)} · ` : ''}כל {c.everyMonths} חודשים{d.overdue ? ' · עבר הזמן' : ` · עד ${formatDM(d.due)}`}</T>
              </View>
            </Row>
            <Row style={{ gap: 6 }}>
              {(d.overdue || soon) && (made.includes(c.id) ? <T style={{ color: C.meds, fontSize: 12 }}>נוצרה משימה ✓</T> : <Chip label="תזכורת לקבוע תור" active color={colors.ink} onPress={() => { dispatch({ type: 'addTask', task: { title: `לקבוע תור: ${c.name}`, world: 'personal', priority: d.overdue ? 1 : 0, date: today, minutes: 10 } }); setMade([...made, c.id]); }} />)}
              <Chip label="בוצע היום" onPress={() => hd({ type: 'checkDone', id: c.id, day: today })} />
              <Pressable onPress={() => hd({ type: 'delCheckup', id: c.id })}><T style={{ color: C.appt, fontSize: 12 }}>מחק</T></Pressable>
            </Row>
          </Card>
        );
      })}
      <Card>
        <T style={st.h2}>+ בדיקה תקופתית</T>
        <Field placeholder="שם, למשל בדיקות דם" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />
        <Row style={{ gap: 6 }}>
          <View style={{ flex: 1 }}><Field placeholder="כל כמה חודשים" keyboardType="numeric" value={f.every} onChangeText={(v) => setF({ ...f, every: v })} /></View>
          <View style={{ flex: 1 }}><Field placeholder="פעם אחרונה 03/2025" value={f.last} onChangeText={(v) => setF({ ...f, last: v })} /></View>
        </Row>
        <Btn label="הוסף" onPress={() => {
          if (!f.name.trim()) return;
          const m = f.last.match(/^(\d{1,2})[./](\d{2,4})$/);
          const last = m ? `${+m[2] < 100 ? 2000 + +m[2] : m[2]}-${pad(+m[1])}-01` : parseDate(f.last, today);
          hd({ type: 'addCheckup', c: { name: f.name.trim(), everyMonths: +f.every || 12, last } });
          setF({ name: '', every: '12', last: '' });
        }} />
      </Card>
    </>
  );
}
