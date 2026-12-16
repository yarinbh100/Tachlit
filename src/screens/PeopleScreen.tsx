import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { NameWithMic } from '../habits/HabitBits';
import { parsePerson } from '../store/parsePerson';
import { TaskEditor } from '../components/TaskSheets';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, formatDM, fromKey } from '../store/dates';
import { useStore } from '../store/store';
import type { Person, PersonKind } from '../store/types';
import { colors, shadow, worlds } from '../theme';

const KINDS: Record<PersonKind, { label: string; fields: string[] }> = {
  employee: { label: 'עובד', fields: ['תפקיד בחנות', 'ימי משמרת', 'תאריך תחילת עבודה', 'יום הולדת'] },
  supplier: { label: 'ספק', fields: ['חברה', 'מה מספק', 'תנאי תשלום'] },
  client: { label: 'לקוח Juice Lab', fields: ['חברה / משרד', 'מספר עובדים', 'מכונה', 'איש קשר לחיוב'] },
  family: { label: 'משפחה', fields: ['קרבה', 'יום הולדת'] },
  friend: { label: 'חבר', fields: ['איך הכרנו', 'יום הולדת'] },
  other: { label: 'אחר', fields: [] },
};

const KIND_COLOR: Record<PersonKind, string> = { employee: '#2F6FDB', supplier: '#E8743B', client: '#1E9C7A', family: '#D9485F', friend: '#7A55C8', other: '#86838C' };

/** Contact strip: 12 weeks, a cell per week, darker = more contact that week. */
export function ContactStrip({ p, today, h = 8 }: { p: Person; today: string; h?: number }) {
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const end = addDays(today, -7 * (11 - i));
    const startK = addDays(end, -6);
    return (p.contacts ?? []).filter((d) => d >= startK && d <= end).length + ((p.contacts ?? []).length === 0 && p.lastContact && p.lastContact >= startK && p.lastContact <= end ? 1 : 0);
  });
  return (
    <View style={{ flexDirection: 'row-reverse', gap: 2 }} accessibilityLabel="פס קשר ב-12 השבועות האחרונים">
      {weeks.reverse().map((n, i) => <View key={i} style={{ flex: 1, height: h, borderRadius: 2, backgroundColor: '#E8743B', opacity: n ? Math.min(1, 0.35 + n * 0.3) : 0.1 }} />)}
    </View>
  );
}

/** Days until the next birthday from a DD/MM field. */
export function birthdayIn(p: Person, today: string): number | undefined {
  const b = p.fields?.['יום הולדת'];
  const m = b?.match(/(\d{1,2})[/.](\d{1,2})/);
  if (!m) return undefined;
  const t = fromKey(today);
  let next = new Date(t.getFullYear(), Number(m[2]) - 1, Number(m[1]));
  if (next < t) next = new Date(t.getFullYear() + 1, Number(m[2]) - 1, Number(m[1]));
  return Math.round((next.getTime() - t.getTime()) / 864e5);
}

const daysSince = (from: string | undefined, today: string) => (from ? Math.round((fromKey(today).getTime() - fromKey(from).getTime()) / 864e5) : undefined);

/** People list with a contact strip: who is due for a call, open loops per person. */
export function PeopleScreen() {
  const { state, today } = useStore();
  const [open, setOpen] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const due = state.people.filter((p) => p.contactEvery && (daysSince(p.lastContact, today) ?? 999) >= p.contactEvery);
  const list = state.people.filter((p) => !q || p.name.includes(q)).sort((a, b) => openCount(b.id) - openCount(a.id) || a.name.localeCompare(b.name, 'he'));
  function openCount(id: string) { return state.tasks.filter((t) => t.personId === id && !t.done).length; }
  return (
    <ScrollView contentContainerStyle={s.page}>
      <T style={s.h1}>אנשים</T>
      {due.length > 0 && (
        <View style={s.due}>
          <T style={{ fontWeight: '700', color: '#fff' }}>הגיע הזמן לדבר עם</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>
            {due.map((p) => <Pressable key={p.id} onPress={() => setOpen(p.id)} style={s.dueChip}><T style={{ fontSize: 13 }}>{p.name}</T></Pressable>)}
          </Row>
        </View>
      )}
      <TextInput value={q} onChangeText={setQ} placeholder="חיפוש" placeholderTextColor={colors.muted} style={s.input} />
      {list.length === 0 && <T style={{ color: colors.muted }}>אנשים נוצרים מתוך משימות ("להתקשר לרונית"), או כאן.</T>}
      {list.map((p) => {
        const tasks = state.tasks.filter((t) => t.personId === p.id && !t.done);
        const waiting = tasks.filter((t) => t.loop === 'waiting').length;
        const owe = tasks.filter((t) => t.loop === 'owe').length;
        return (
          <Pressable key={p.id} onPress={() => setOpen(p.id)} style={s.card}>
            <Row style={{ gap: 10 }}>
              <View style={[s.avatar, { backgroundColor: KIND_COLOR[p.kind ?? 'other'] }]}><T style={{ fontWeight: '800', textAlign: 'center', color: '#fff' }}>{p.name.slice(0, 1)}</T></View>
              <View style={{ flex: 1, gap: 4 }}>
                <T style={{ fontWeight: '700', fontSize: 15 }}>{p.name}{(birthdayIn(p, today) ?? 99) <= 7 ? '  🎂' : ''}</T>
                <T style={{ fontSize: 12, color: colors.muted }}>{[p.kind ? KINDS[p.kind].label : '', p.role ?? '', p.lastContact ? `קשר אחרון ${formatDM(p.lastContact)}` : ''].filter(Boolean).join(' · ')}</T>
                <ContactStrip p={p} today={today} h={5} />
              </View>
              <View style={{ alignItems: 'flex-start' }}>
                {tasks.length > 0 && <T style={{ fontSize: 12 }}>{tasks.length} פתוחות</T>}
                {(waiting > 0 || owe > 0) && <T style={{ fontSize: 11, color: '#c0392b' }}>{[waiting ? `ממתין ${waiting}` : '', owe ? `חייב ${owe}` : ''].filter(Boolean).join(' · ')}</T>}
              </View>
            </Row>
          </Pressable>
        );
      })}
      <Btn label="+ אדם" onPress={() => setAdding(true)} />
      {open && <Profile id={open} onClose={() => setOpen(undefined)} />}
      <PersonEditor visible={adding} onClose={() => setAdding(false)} />
    </ScrollView>
  );
}

/** Profile in tiles (Profile12 #3), in the Today screen's language. */
function Profile({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, today, dispatch } = useStore();
  const [edit, setEdit] = useState(false);
  const [newTask, setNewTask] = useState(false);
  const p = state.people.find((x) => x.id === id);
  if (!p) return null;
  const tasks = state.tasks.filter((t) => t.personId === id);
  const openT = tasks.filter((t) => !t.done);
  const waiting = openT.filter((t) => t.loop === 'waiting');
  const owe = openT.filter((t) => t.loop === 'owe');
  const regular = openT.filter((t) => !t.loop);
  const done = tasks.filter((t) => t.done).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)).slice(0, 3);
  const since = daysSince(p.lastContact, today);
  const dueIn = p.contactEvery && since !== undefined ? p.contactEvery - since : undefined;
  const phone = p.phone?.replace(/[^\d+]/g, '');
  const wa = phone ? `https://wa.me/${phone.startsWith('0') ? '972' + phone.slice(1) : phone.replace('+', '')}` : undefined;
  // "one conversation, all open items": a ready message listing everything open with this person
  const agenda = openT.map((t) => `• ${t.title}`).join('\n');

  return (
    <>
      <Sheet visible={!edit && !newTask} onClose={onClose} title={p.name}>
        <T style={{ color: colors.muted, marginTop: -6 }}>{[p.kind ? KINDS[p.kind].label : '', p.role].filter(Boolean).join(' · ')}</T>
        <View style={[s.tile, { borderTopColor: '#E8743B' }]}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T style={s.tileH}>פס קשר · 12 שבועות</T>
            <T style={s.small}>{since === undefined ? 'עוד לא תועד קשר' : since === 0 ? 'דיברתם היום' : `לפני ${since} ימים`}</T>
          </Row>
          <ContactStrip p={p} today={today} />
          {birthdayIn(p, today) !== undefined && <T style={[s.small, { marginTop: 4 }]}>🎂 {birthdayIn(p, today) === 0 ? 'יום הולדת היום!' : `יום הולדת בעוד ${birthdayIn(p, today)} ימים`}</T>}
        </View>
        <View style={s.grid}>
          <View style={[s.tile, { flex: 1.3, borderTopColor: '#15151a' }]}>
            <T style={s.tileH}>שיחה אחת, כל הפתוחים</T>
            {openT.length === 0 ? <T style={s.small}>אין פתוחים</T> : openT.slice(0, 4).map((t) => <T key={t.id} style={s.small} numberOfLines={1}>• {t.title}</T>)}
            <Row style={{ gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
              {wa && <Chip label="וואטסאפ" active color="#25a35a" onPress={() => { Linking.openURL(`${wa}?text=${encodeURIComponent(openT.length ? `היי ${p.name}, כמה דברים פתוחים:\n${agenda}` : `היי ${p.name}`)}`); dispatch({ type: 'touchPerson', id, date: today }); }} />}
              {phone && <Chip label="חייג" onPress={() => { Linking.openURL(`tel:${phone}`); dispatch({ type: 'touchPerson', id, date: today }); }} />}
              <Chip label="דיברנו היום" onPress={() => dispatch({ type: 'touchPerson', id, date: today })} />
            </Row>
          </View>
          <View style={{ flex: 1, gap: 8 }}>
            <View style={[s.tile, { borderTopColor: '#c0392b' }]}>
              <T style={s.tileH}>סגירת לולאה</T>
              <T style={s.small}>ממתין לו: {waiting.length}</T>
              <T style={s.small}>אני חייב לו: {owe.length}</T>
            </View>
            <View style={[s.tile, { borderTopColor: '#27ae60' }]}>
              <T style={s.tileH}>קשר כהרגל</T>
              <T style={s.small}>{p.contactEvery ? (dueIn !== undefined ? (dueIn <= 0 ? 'הגיע הזמן' : `בעוד ${dueIn} ימים`) : 'עוד לא דיברתם') : 'לא הוגדר'}</T>
              <Row style={{ gap: 4, flexWrap: 'wrap' }}>
                {[7, 14, 30].map((n) => <Chip key={n} label={`${n}`} active={p.contactEvery === n} onPress={() => dispatch({ type: 'upsertPerson', p: { ...p, contactEvery: p.contactEvery === n ? undefined : n } })} />)}
              </Row>
            </View>
          </View>
        </View>
        {regular.length > 0 && (
          <View style={[s.tile, { borderTopColor: worlds.work.color }]}>
            <T style={s.tileH}>משימות קשורות</T>
            {regular.map((t) => <T key={t.id} style={s.small}>• {t.title} · {formatDM(t.date)}</T>)}
          </View>
        )}
        {p.fields && Object.keys(p.fields).length > 0 && (
          <View style={[s.tile, { borderTopColor: '#5b6b7a' }]}>
            <T style={s.tileH}>פרטים</T>
            {Object.entries(p.fields).filter(([, v]) => v).map(([k, v]) => <T key={k} style={s.small}>{k}: {v}</T>)}
          </View>
        )}
        {p.notes ? (
          <View style={[s.tile, { borderTopColor: '#7A55C8' }]}>
            <T style={s.tileH}>הערות אישיות · רק במכשיר הזה</T>
            <T style={s.small}>{p.notes}</T>
          </View>
        ) : null}
        {done.length > 0 && <T style={{ fontSize: 12, color: colors.muted }}>בוצע לאחרונה: {done.map((t) => t.title).join(', ')}</T>}
        <Row style={{ gap: 8 }}>
          <Btn label="+ משימה איתו" onPress={() => setNewTask(true)} style={{ flex: 1 }} />
          <Btn dark={false} label="עריכה" onPress={() => setEdit(true)} style={{ flex: 1 }} />
        </Row>
      </Sheet>
      <PersonEditor visible={edit} person={p} onClose={() => setEdit(false)} />
      <TaskEditor visible={newTask} defaultPerson={p.name} defaultWorld={p.kind === 'employee' || p.kind === 'supplier' || p.kind === 'client' ? 'work' : 'personal'} onClose={() => setNewTask(false)} />
    </>
  );
}

function PersonEditor({ visible, person, onClose }: { visible: boolean; person?: Person; onClose: () => void }) {
  const { dispatch } = useStore();
  const [v, setV] = useState<Partial<Person>>({});
  // fields filled from speech, green until touched
  const [filled, setFilled] = useState<string[]>([]);
  React.useEffect(() => { if (visible) { setV(person ?? { kind: 'other' }); setFilled([]); } }, [visible]);
  const kind = (v.kind ?? 'other') as PersonKind;
  const unfill = (k: string) => setFilled((f) => f.filter((x) => x !== k));
  const setField = (k: string, val: string) => { setV({ ...v, fields: { ...(v.fields ?? {}), [k]: val } }); unfill(k); };
  const heard = (text: string) => {
    const p = parsePerson(text);
    const f: string[] = [];
    const next: Partial<Person> = { ...v, fields: { ...(v.fields ?? {}) } };
    if (p.name) { next.name = p.name; f.push('name'); }
    if (p.kind) { next.kind = p.kind; f.push('kind'); }
    if (p.role) { next.role = p.role; f.push('role'); }
    if (p.phone) { next.phone = p.phone; f.push('phone'); }
    if (p.contactEvery) { next.contactEvery = p.contactEvery; f.push('every'); }
    if (p.birthday && KINDS[next.kind ?? 'other'].fields.includes('יום הולדת')) { next.fields!['יום הולדת'] = p.birthday; f.push('יום הולדת'); }
    if (p.relation && next.kind === 'family') { next.fields!['קרבה'] = p.relation; f.push('קרבה'); }
    setV(next);
    setFilled(f);
  };
  const green = (k: string) => filled.includes(k) && s.filledInput;
  const lbl = (k: string, text: string) => <T style={[s.label, filled.includes(k) && { color: '#16794A' }]}>{text}</T>;
  return (
    <Sheet visible={visible} onClose={onClose} title={person ? 'עריכה' : 'אדם חדש'} mark={!person}>
      <NameWithMic value={v.name ?? ''} onChangeText={(name) => { setV({ ...v, name }); unfill('name'); }} onHeard={heard} filled={filled.includes('name')}
        placeholder="שם" label="שם" autoFocus={!person} hint="אפשר להגיד שם, מי זה, טלפון וכל כמה זמן לדבר" example="דנה, ספקית תפוזים, לדבר איתה פעם בשבועיים" />
      {lbl('kind', 'תבנית')}
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {(Object.keys(KINDS) as PersonKind[]).map((k) => <Chip key={k} label={KINDS[k].label} active={kind === k} onPress={() => { setV({ ...v, kind: k }); unfill('kind'); }} />)}
      </Row>
      <TextInput value={v.role ?? ''} onChangeText={(role) => { setV({ ...v, role }); unfill('role'); }} placeholder="תפקיד / הקשר" placeholderTextColor={colors.muted} style={[s.input, green('role')]} />
      <TextInput value={v.phone ?? ''} onChangeText={(phone) => { setV({ ...v, phone }); unfill('phone'); }} placeholder="טלפון" keyboardType="phone-pad" placeholderTextColor={colors.muted} style={[s.input, green('phone')]} />
      {KINDS[kind].fields.map((f) => (
        <TextInput key={f} value={v.fields?.[f] ?? ''} onChangeText={(val) => setField(f, val)} placeholder={f} placeholderTextColor={colors.muted} style={[s.input, green(f)]} />
      ))}
      {lbl('every', 'כל כמה זמן לדבר')}
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        <Chip label="בלי" active={!v.contactEvery} onPress={() => { setV({ ...v, contactEvery: undefined }); unfill('every'); }} />
        {[7, 14, 30, 60].map((n) => <Chip key={n} label={EVERY[n]} active={v.contactEvery === n} onPress={() => { setV({ ...v, contactEvery: n }); unfill('every'); }} />)}
        {v.contactEvery && !EVERY[v.contactEvery] ? <Chip label={`כל ${v.contactEvery} ימים`} active /> : null}
      </Row>
      <TextInput value={v.notes ?? ''} onChangeText={(notes) => setV({ ...v, notes })} placeholder="הערות אישיות (נשמרות רק במכשיר)" placeholderTextColor={colors.muted} style={[s.input, { minHeight: 70 }]} multiline />
      {filled.length > 0 && <T style={{ fontSize: 12, color: colors.muted }}>מה שירוק מילאתי לפי מה שאמרת. נגיעה משנה.</T>}
      <Btn label="שמור" onPress={() => { if (!v.name?.trim()) return; dispatch({ type: 'upsertPerson', p: { ...v, name: v.name.trim() } as any }); onClose(); }} />
      {person && <Btn dark={false} label="מחק" onPress={() => { dispatch({ type: 'deletePerson', id: person.id }); onClose(); }} />}
    </Sheet>
  );
}

const EVERY: Record<number, string> = { 7: 'כל שבוע', 14: 'כל שבועיים', 30: 'כל חודש', 60: 'כל חודשיים' };

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 12, ...shadow },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#efeae0', alignItems: 'center', justifyContent: 'center' },
  due: { backgroundColor: '#15151a', borderRadius: 16, padding: 12, gap: 8 },
  dueChip: { backgroundColor: '#fff', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  grid: { flexDirection: 'row-reverse', gap: 8, alignItems: 'stretch' },
  tile: { backgroundColor: '#fff', borderRadius: 16, padding: 12, borderTopWidth: 4, gap: 4, ...shadow },
  tileH: { fontWeight: '800', fontSize: 13 },
  small: { fontSize: 12, color: '#3a3a40' },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a', marginTop: 4 },
  filledInput: { borderColor: '#1E8A4C', backgroundColor: '#F2FAF5' },
});
