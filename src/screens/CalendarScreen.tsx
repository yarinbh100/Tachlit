import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { HeatStrip } from '../components/HeatStrip';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, formatDM, fromKey, hebrewDayLetters, weekOf } from '../store/dates';
import { holidaysOn } from '../store/holidays';
import { heatByHour, loadByDay } from '../store/logic';
import { useStore } from '../store/store';
import type { CalEvent } from '../store/types';
import { colors, shadow, World, worlds } from '../theme';

const EV = '#41315c';
const hm = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

export function CalendarScreen() {
  const { state, today, dispatch } = useStore();
  const [edit, setEdit] = useState<Partial<CalEvent> | null>(null);
  const [dayView, setDayView] = useState<string>();
  const [shifts, setShifts] = useState(false);
  const [routines, setRoutines] = useState(false);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const week = loadByDay(state, weekOf(today));
  const open = week.filter((d) => d.key >= today);
  const light = open.length ? open.reduce((a, b) => (b.min < a.min ? b : a)) : undefined;
  const heavy = open.length ? open.reduce((a, b) => (b.min > a.min ? b : a)) : undefined;
  const rel = state.settings.holidays ?? ['jewish'];
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={s.h1}>יומן</T>
          <Row style={{ gap: 6 }}>
            <Pressable onPress={() => setRoutines(true)} style={s.pill}><T style={s.pillT}>שגרות</T></Pressable>
            <Pressable onPress={() => setShifts(true)} style={s.pill}><T style={s.pillT}>משמרות</T></Pressable>
            <Pressable onPress={() => setEdit({ date: today, hour: 9, minute: 0, minutes: 60 })} style={[s.pill, { backgroundColor: colors.ink, borderColor: colors.ink }]}><T style={[s.pillT, { color: '#fff' }]}>+ אירוע</T></Pressable>
          </Row>
        </Row>

        {/* Weekly load map */}
        <View style={s.card}>
          <T style={{ fontWeight: '800', marginBottom: 10 }}>מפת עומס שבועית</T>
          <Row style={{ alignItems: 'flex-end', gap: 6, height: 86 }}>
            {week.map((d) => {
              const past = d.key < today;
              const c = d.pct > 70 ? '#E5484D' : d.pct > 40 ? '#E8A33B' : '#34C77B';
              return (
                <Pressable key={d.key} onPress={() => setDayView(d.key)} style={{ flex: 1, alignItems: 'center', gap: 4 }} accessibilityLabel={`יום ${hebrewDayLetters[fromKey(d.key).getDay()]}, עומס ${d.pct} אחוז`}>
                  <T style={{ fontSize: 10, color: colors.muted }}>{d.count || ''}</T>
                  <View style={{ width: '100%', height: Math.max(6, d.pct * 0.6), borderRadius: 6, backgroundColor: c, opacity: past ? 0.3 : 1 }} />
                  <T style={[{ fontSize: 11, fontWeight: '700' }, d.key === today && { color: colors.heat }]}>{hebrewDayLetters[fromKey(d.key).getDay()]}</T>
                </Pressable>
              );
            })}
          </Row>
          {light && heavy && light.key !== heavy.key && (
            <T style={{ fontSize: 12, color: '#55525a', marginTop: 8 }}>
              הכי פנוי: יום {hebrewDayLetters[fromKey(light.key).getDay()]}׳ · הכי עמוס: יום {hebrewDayLetters[fromKey(heavy.key).getDay()]}׳ ({Math.round(heavy.min / 60)} ש׳)
            </T>
          )}
        </View>

        {days.map((k) => {
          const evs = state.events.filter((e) => e.date === k).sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
          const tasks = state.tasks.filter((t) => t.date === k && !t.done);
          const d = fromKey(k);
          const hol = holidaysOn(k, rel);
          return (
            <View key={k} style={s.day}>
              <Pressable onPress={() => setDayView(k)} accessibilityRole="button" accessibilityLabel={`פתח את יום ${formatDM(k)}`}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Row style={{ gap: 6 }}>
                    <T style={{ fontWeight: '800' }}>{k === today ? 'היום' : `${hebrewDayLetters[d.getDay()]}׳`} · {formatDM(k)}</T>
                    {hol.map((h) => <View key={h.name} style={s.hol}><T style={{ fontSize: 11, fontWeight: '700', color: '#8A5A00' }}>{h.name}</T></View>)}
                  </Row>
                  <T style={{ fontSize: 12, color: colors.muted }}>תצוגת יום ›</T>
                </Row>
              </Pressable>
              {(evs.length > 0 || tasks.some((t) => t.hour !== undefined)) && <HeatStrip slots={heatByHour(tasks, evs)} color={EV} height={8} labels={false} />}
              {evs.map((e) => (
                <Pressable key={e.id} onPress={() => setEdit(e)} style={[s.ev, e.kind === 'shift' && { backgroundColor: '#2F6FDB' }]}>
                  <Row style={{ gap: 8 }}>
                    <T style={{ fontWeight: '700', fontSize: 13, color: '#fff' }}>{hm(e.hour, e.minute)}</T>
                    <T style={{ color: '#fff', flex: 1 }} numberOfLines={1}>{e.title}{e.place ? ` · ${e.place}` : ''}</T>
                    <T style={{ fontSize: 11, color: '#e3e0f0' }}>{e.minutes < 60 ? `${e.minutes} דק׳` : `${e.minutes / 60} ש׳`}</T>
                  </Row>
                </Pressable>
              ))}
              {tasks.length > 0 && (
                <Row style={{ gap: 4, flexWrap: 'wrap' }}>
                  {tasks.slice(0, 6).map((t) => (
                    <View key={t.id} style={[s.task, { borderColor: worlds[t.world].color }]}><T style={{ fontSize: 11 }} numberOfLines={1}>{t.title}</T></View>
                  ))}
                  {tasks.length > 6 && <T style={{ fontSize: 11, color: colors.muted }}>+{tasks.length - 6}</T>}
                </Row>
              )}
            </View>
          );
        })}
        <T style={{ fontSize: 11, color: colors.muted, textAlign: 'center' }}>סנכרון עם Google ו-Apple: בהמשך, אחרי חיבור חשבון.</T>
      </ScrollView>
      <EventEditor e={edit} onClose={() => setEdit(null)} onSave={(e) => dispatch({ type: 'upsertEvent', e })} onDelete={(id) => dispatch({ type: 'deleteEvent', id })} />
      <DayView k={dayView} onClose={() => setDayView(undefined)} onAddEvent={(k, h) => { setDayView(undefined); setEdit({ date: k, hour: h, minute: 0, minutes: 60 }); }} onEdit={(e) => { setDayView(undefined); setEdit(e); }} />
      <ShiftsSheet visible={shifts} onClose={() => setShifts(false)} />
      <RoutinesSheet visible={routines} onClose={() => setRoutines(false)} />
    </View>
  );
}

/** Day view: an hour grid 07-23 with events and timed tasks; a free hour is a tap to add. */
function DayView({ k, onClose, onAddEvent, onEdit }: { k?: string; onClose: () => void; onAddEvent: (k: string, h: number) => void; onEdit: (e: CalEvent) => void }) {
  const { state, dispatch } = useStore();
  if (!k) return null;
  const evs = state.events.filter((e) => e.date === k);
  const tasks = state.tasks.filter((t) => t.date === k);
  const untimed = tasks.filter((t) => t.hour === undefined && !t.done);
  const H = 44;
  return (
    <Sheet visible onClose={onClose} title={`${hebrewDayLetters[fromKey(k).getDay()]}׳ · ${formatDM(k)}`}>
      {untimed.length > 0 && (
        <View style={{ gap: 4 }}>
          <T style={s.label}>בלי שעה · לחץ כדי לשבץ ב-09:00</T>
          <Row style={{ gap: 4, flexWrap: 'wrap' }}>
            {untimed.map((t) => (
              <Pressable key={t.id} onPress={() => dispatch({ type: 'updateTask', id: t.id, patch: { hour: firstFree(evs, tasks) } })} style={[s.task, { borderColor: worlds[t.world].color }]}>
                <T style={{ fontSize: 12 }}>{t.title}</T>
              </Pressable>
            ))}
          </Row>
        </View>
      )}
      <View style={{ height: H * 16, position: 'relative' }}>
        {Array.from({ length: 16 }, (_, i) => i + 7).map((h) => (
          <Pressable key={h} onPress={() => onAddEvent(k, h)} style={{ position: 'absolute', top: (h - 7) * H, right: 0, left: 0, height: H, borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row-reverse' }}>
            <T style={{ width: 44, fontSize: 11, color: colors.muted, paddingTop: 2 }}>{hm(h, 0)}</T>
          </Pressable>
        ))}
        {evs.map((e) => (
          <Pressable key={e.id} onPress={() => onEdit(e)} style={[s.block, { top: (e.hour - 7 + e.minute / 60) * H, height: Math.max(22, (e.minutes / 60) * H - 2), backgroundColor: e.kind === 'shift' ? '#2F6FDB' : EV }]}>
            <T style={{ color: '#fff', fontSize: 12, fontWeight: '700' }} numberOfLines={1}>{hm(e.hour, e.minute)} {e.title}</T>
          </Pressable>
        ))}
        {tasks.filter((t) => t.hour !== undefined).map((t, i) => (
          <View key={t.id} style={[s.block, { top: ((t.hour ?? 7) - 7) * H + 2, height: Math.max(22, (t.minutes / 60) * H - 4), backgroundColor: worlds[t.world].color, opacity: t.done ? 0.4 : 0.9, right: 130 + (i % 2) * 6, left: 6 }]}>
            <T style={{ color: '#fff', fontSize: 12, fontWeight: '700' }} numberOfLines={1}>{t.done ? '✓ ' : ''}{t.title}</T>
          </View>
        ))}
      </View>
    </Sheet>
  );
}

function firstFree(evs: CalEvent[], tasks: { hour?: number }[]) {
  for (let h = 9; h < 22; h++) {
    const busy = evs.some((e) => h >= e.hour && h < e.hour + Math.ceil(e.minutes / 60)) || tasks.some((t) => t.hour === h);
    if (!busy) return h;
  }
  return 9;
}

const DEFAULT_SHIFTS = [{ name: 'בוקר', start: 8, end: 16 }, { name: 'ערב', start: 14, end: 22 }, { name: 'כפולה', start: 9, end: 21 }];

/** Shift mode: pick days, pick a shift; shifts become events that load the heat strip. */
function ShiftsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, today, dispatch } = useStore();
  const [sel, setSel] = useState<string[]>([]);
  const presets = state.settings.shiftPresets ?? DEFAULT_SHIFTS;
  const days = Array.from({ length: 21 }, (_, i) => addDays(today, i));
  const apply = (sh?: { name: string; start: number; end: number }) => {
    if (!sel.length) return;
    dispatch({ type: 'setShifts', dates: sel, shift: sh });
    setSel([]);
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="משמרות">
      <T style={{ fontSize: 12, color: colors.muted }}>בחר ימים, ואז את המשמרת. המשמרות נכנסות ליומן ולפס העומס.</T>
      <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>
        {days.map((k) => {
          const sh = state.events.find((e) => e.date === k && e.kind === 'shift');
          const on = sel.includes(k);
          return (
            <Pressable key={k} onPress={() => setSel(on ? sel.filter((x) => x !== k) : [...sel, k])} style={[s.shDay, on && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
              <T style={[{ fontSize: 11, textAlign: 'center' }, on && { color: '#fff' }]}>{hebrewDayLetters[fromKey(k).getDay()]}׳ {formatDM(k)}</T>
              <T style={[{ fontSize: 10, textAlign: 'center', color: sh ? '#2F6FDB' : colors.muted, fontWeight: '700' }, on && { color: '#cfe0ff' }]}>{sh ? sh.title.replace('משמרת ', '') : '—'}</T>
            </Pressable>
          );
        })}
      </View>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {presets.map((p) => <Btn key={p.name} label={`${p.name} \u2066${hm(p.start, 0)}–${hm(p.end, 0)}\u2069`} onPress={() => apply(p)} style={{ paddingHorizontal: 12 }} />)}
        <Btn dark={false} label="חופש" onPress={() => apply()} style={{ paddingHorizontal: 12 }} />
      </Row>
    </Sheet>
  );
}

/** Routines and templates: checklists that repeat weekly or every other week. */
function RoutinesSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { state, today, dispatch } = useStore();
  const [form, setForm] = useState<{ id?: string; name: string; steps: string; days: number[]; every: 1 | 2; monthDay?: number; world: World; hour?: number; minutes: number } | null>(null);
  const list = state.routines ?? [];
  const TEMPLATES = [
    { name: 'פתיחת סניף', steps: 'לבדוק קופה\nלעבור על משלוחים\nלעדכן את הצוות ביעד היומי', world: 'work' as World, days: [0, 1, 2, 3, 4] },
    { name: 'ספירת מלאי', steps: 'קומה ראשית\nמחסן\nלעדכן במערכת', world: 'work' as World, days: [4], every: 2 as const },
    { name: 'ניקוי מכונות Juice Lab', steps: 'לפרק ולשטוף\nלבדוק מלאי תפוזים\nלרשום תקלות', world: 'work' as World, days: [0, 3] },
    { name: 'סגירת חודש Juice Lab', steps: 'לעבור על הכנסות מכל מכונה\nלשלם לספקים\nלהוציא חשבוניות', world: 'work' as World, days: [], monthDay: 1 },
    { name: 'תשלומים חודשיים', steps: 'שכירות\nכרטיס אשראי\nלבדוק חיובים לא מוכרים', world: 'personal' as World, days: [], monthDay: 10 },
    { name: 'סקירה שבועית', steps: 'לעבור על מה שנדחה\nלבחור 3 דברים לשבוע הבא\nלסגור פתוחים מול אנשים', world: 'dev' as World, days: [5] },
  ];
  const save = () => {
    if (!form || !form.name.trim() || (!form.days.length && !form.monthDay)) return;
    const existing = list.find((r) => r.id === form.id);
    dispatch({ type: 'upsertRoutine', today, r: { id: form.id, name: form.name.trim(), steps: form.steps.split('\n').map((x) => x.trim()).filter(Boolean), days: form.days, every: form.every, monthDay: form.monthDay, anchor: existing?.anchor ?? today, world: form.world, hour: form.hour, minutes: form.minutes } });
    setForm(null);
  };
  return (
    <Sheet visible={visible} onClose={() => { setForm(null); onClose(); }} title={form ? (form.id ? 'עריכת שגרה' : 'שגרה חדשה') : 'שגרות ותבניות'}>
      {!form && (
        <>
          {list.map((r) => (
            <Pressable key={r.id} onPress={() => setForm({ id: r.id, name: r.name, steps: r.steps.join('\n'), days: r.days, every: r.every, monthDay: r.monthDay, world: r.world, hour: r.hour, minutes: r.minutes })} style={s.day}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ fontWeight: '800' }}>{r.name}</T>
                <T style={{ fontSize: 12, color: colors.muted }}>{r.monthDay ? `כל חודש ב-${r.monthDay}` : `${r.every === 2 ? 'כל שבועיים · ' : ''}${r.days.map((d) => hebrewDayLetters[d]).join(' ')}`}</T>
              </Row>
              <T style={{ fontSize: 12, color: colors.muted }}>{r.steps.length} שלבים · {worlds[r.world].label}</T>
            </Pressable>
          ))}
          {list.length === 0 && <T style={{ color: colors.muted }}>עוד אין שגרות. אפשר להתחיל מתבנית:</T>}
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {TEMPLATES.map((t) => <Chip key={t.name} label={`+ ${t.name}`} onPress={() => setForm({ name: t.name, steps: t.steps, days: t.days, every: t.every ?? 1, monthDay: t.monthDay, world: t.world, minutes: 30 })} />)}
          </Row>
          <Btn label="+ שגרה חדשה" onPress={() => setForm({ name: '', steps: '', days: [fromKey(today).getDay()], every: 1, world: 'personal', minutes: 30 })} />
        </>
      )}
      {form && (
        <>
          <TextInput value={form.name} onChangeText={(name: string) => setForm({ ...form, name })} placeholder="שם השגרה" placeholderTextColor={colors.muted} style={s.input} />
          <T style={s.label}>שלבים (שורה לכל שלב)</T>
          <TextInput value={form.steps} onChangeText={(steps: string) => setForm({ ...form, steps })} multiline placeholder={'שלב ראשון\nשלב שני'} placeholderTextColor={colors.muted} style={[s.input, { minHeight: 90 }]} />
          <T style={s.label}>תדירות</T>
          <Row style={{ gap: 6 }}>
            <Chip label="כל שבוע" active={!form.monthDay && form.every === 1} onPress={() => setForm({ ...form, every: 1, monthDay: undefined })} />
            <Chip label="כל שבועיים" active={!form.monthDay && form.every === 2} onPress={() => setForm({ ...form, every: 2, monthDay: undefined })} />
            <Chip label="כל חודש" active={!!form.monthDay} onPress={() => setForm({ ...form, monthDay: form.monthDay ?? fromKey(today).getDate() })} />
          </Row>
          {form.monthDay ? (
            <>
              <T style={s.label}>באיזה יום בחודש</T>
              <Row style={{ gap: 4, flexWrap: 'wrap' }}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <Chip key={d} label={String(d)} active={form.monthDay === d} onPress={() => setForm({ ...form, monthDay: d })} />)}
              </Row>
              <T style={{ fontSize: 11, color: colors.muted }}>בחודש קצר יותר, נופל ביום האחרון. אם לא ביצעת, נשאר פתוח עד שתסיים.</T>
            </>
          ) : (
            <>
              <T style={s.label}>ימים</T>
              <Row style={{ gap: 6 }}>
                {hebrewDayLetters.map((l, i) => <Chip key={l} label={l} active={form.days.includes(i)} onPress={() => setForm({ ...form, days: form.days.includes(i) ? form.days.filter((x) => x !== i) : [...form.days, i] })} />)}
              </Row>
            </>
          )}
          <T style={s.label}>סקשן</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {(Object.keys(worlds) as World[]).map((w) => <Chip key={w} label={worlds[w].label} color={worlds[w].color} active={form.world === w} onPress={() => setForm({ ...form, world: w })} />)}
          </Row>
          <T style={s.label}>שעה (לא חובה)</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            <Chip label="בלי" active={form.hour === undefined} onPress={() => setForm({ ...form, hour: undefined })} />
            {[7, 8, 9, 12, 17, 20, 21].map((h) => <Chip key={h} label={hm(h, 0)} active={form.hour === h} onPress={() => setForm({ ...form, hour: h })} />)}
          </Row>
          <Btn label="שמור" onPress={save} />
          {form.id && <Btn dark={false} label="מחק שגרה" onPress={() => { dispatch({ type: 'deleteRoutine', id: form.id! }); setForm(null); }} />}
        </>
      )}
    </Sheet>
  );
}

function EventEditor({ e, onClose, onSave, onDelete }: { e: Partial<CalEvent> | null; onClose: () => void; onSave: (e: any) => void; onDelete: (id: string) => void }) {
  const { today } = useStore();
  const [v, setV] = useState<Partial<CalEvent>>({});
  React.useEffect(() => { if (e) setV(e); }, [e]);
  if (!e) return null;
  const set = (p: Partial<CalEvent>) => setV({ ...v, ...p });
  return (
    <Sheet visible onClose={onClose} title={e.id ? 'אירוע' : 'אירוע חדש'}>
      <TextInput value={v.title ?? ''} onChangeText={(title: string) => set({ title })} placeholder="מה?" placeholderTextColor={colors.muted} style={s.input} autoFocus={!e.id} />
      <TextInput value={v.place ?? ''} onChangeText={(place: string) => set({ place })} placeholder="איפה (לא חובה)" placeholderTextColor={colors.muted} style={s.input} />
      <T style={s.label}>יום</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {Array.from({ length: 14 }, (_, i) => addDays(today, i)).map((k) => (
          <Chip key={k} label={`${hebrewDayLetters[fromKey(k).getDay()]}׳ ${formatDM(k)}`} active={v.date === k} onPress={() => set({ date: k })} />
        ))}
      </Row>
      <T style={s.label}>שעה</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {Array.from({ length: 16 }, (_, i) => i + 7).map((h) => <Chip key={h} label={hm(h, 0)} active={v.hour === h} onPress={() => set({ hour: h })} />)}
      </Row>
      <Row style={{ gap: 6 }}>{[0, 15, 30, 45].map((m) => <Chip key={m} label={`:${String(m).padStart(2, '0')}`} active={v.minute === m} onPress={() => set({ minute: m })} />)}</Row>
      <T style={s.label}>משך</T>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>{[15, 30, 60, 90, 120, 180, 240, 480].map((m) => <Chip key={m} label={m < 60 ? `${m} דק׳` : `${m / 60} ש׳`} active={v.minutes === m} onPress={() => set({ minutes: m })} />)}</Row>
      <Btn label="שמור" onPress={() => { if (!v.title?.trim()) return; onSave({ ...v, title: v.title.trim() }); onClose(); }} />
      {e.id && <Btn dark={false} label="מחק" onPress={() => { onDelete(e.id!); onClose(); }} />}
    </Sheet>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  day: { backgroundColor: '#fff', borderRadius: 16, padding: 12, gap: 6, ...shadow },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, ...shadow },
  pill: { borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 6 },
  pillT: { fontSize: 13, fontWeight: '700' },
  hol: { backgroundColor: '#FFF1D0', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  block: { position: 'absolute', right: 50, left: 6, borderRadius: 8, paddingHorizontal: 8, justifyContent: 'center' },
  shDay: { width: '13%', minWidth: 44, borderRadius: 10, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff', paddingVertical: 5 },
  ev: { backgroundColor: EV, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 10 },
  task: { borderRightWidth: 3, backgroundColor: '#f4f1ea', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, maxWidth: 160 },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a', marginTop: 4 },
});
