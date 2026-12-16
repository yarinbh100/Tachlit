import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { addDays, formatDM, fromKey } from '../store/dates';
import { useStore } from '../store/store';
import type { Renewal } from '../store/types';
import { colors, shadow, worlds } from '../theme';

/* ---------------- Tips by role (idea 10) ---------------- */

const TIPS: Record<string, string[]> = {
  manager: [
    'תתחיל את המשמרת ב-3 דקות עם הצוות: יעד אחד, מוצר אחד לדחוף, ומי אחראי על מה.',
    'משוב טוב הוא ספציפי ומיידי: "הדרך שבה סגרת את הלקוח עכשיו הייתה מצוינת כי..."',
    'אל תפתור לעובד בעיה שהוא יכול לפתור. תשאל: "מה היית מציע?"',
    'בדוק את המדד אחד שהכי משפיע היום (המרה, ממוצע עסקה) ולא עשרה מדדים.',
    'שיחת 1:1 של 10 דקות בשבוע עם כל עובד חוסכת שעות של כיבוי שריפות.',
    'האצלה בלי דדליין היא בקשה. תמיד: מה, עד מתי, ואיך אדע שזה נגמר.',
    'אם אותה תקלה חוזרת פעמיים, היא צריכה נוהל, לא עוד תזכורת.',
  ],
  founder: [
    'לפני שאתה מוסיף פיצ׳ר, תשאל 3 לקוחות אם הם היו משלמים עליו.',
    'כל שבוע: מספר אחד שמראה אם העסק מתקדם. ל-Juice Lab זה אולי ליטרים למכונה.',
    'הלקוח הכי טוב לשיווק הוא לקוח קיים מרוצה. תבקש ממנו המלצה השבוע.',
    'תזמן שעה בשבוע ל"עבודה על העסק", לא "בעסק".',
    'מחיר זה לא רק מספר. תבדוק מה הלקוח מקבל שהמתחרה לא נותן.',
    'תשמור כל "לא" של לקוח עם הסיבה. אחרי עשרה, יש לך תוכנית מוצר.',
    'כסף נגמר מהר ממה שחושבים. תסתכל על תזרים של 3 חודשים קדימה.',
  ],
  student: [
    'שליפה מנצחת קריאה חוזרת: תסגור את המחברת ותנסה להסביר בקול.',
    'מבחנים קודמים הם הסילבוס האמיתי. תתחיל מהם, לא מהסוף.',
    'בלוק של 45 דקות ואז 10 הפסקה. הטיימר בלימודים לומד מה עובד לך.',
    'נושא עם משקל גבוה ושליטה נמוכה: שם כל שעה שווה הכי הרבה נקודות.',
    'יומיים לפני מבחן: רק חזרה ותרגול, בלי חומר חדש.',
    'ללמוד עם חבר אחד שמסביר לך ושאתה מסביר לו, שווה שלוש שעות לבד.',
    'שינה של 7 שעות לפני מבחן שווה יותר משעתיים נוספות של חזרה.',
  ],
};
const ROLE_LABEL: Record<string, string> = { manager: 'מנהל', founder: 'יזם', student: 'סטודנט' };

export function TipCard() {
  const { state, today } = useStore();
  const roles = state.settings.roles?.length ? state.settings.roles : ['manager', 'founder', 'student'];
  const n = Math.floor(fromKey(today).getTime() / 864e5);
  const role = roles[n % roles.length];
  const list = TIPS[role] ?? TIPS.manager;
  const [i, setI] = useState(0);
  const tip = list[(n + i) % list.length];
  return (
    <Pressable onPress={() => setI(i + 1)} style={s.tip} accessibilityHint="הקש לטיפ הבא">
      <T style={{ fontSize: 11, fontWeight: '800', color: '#8A5A00' }}>טיפ ל{ROLE_LABEL[role]}</T>
      <T style={{ fontSize: 13, lineHeight: 19, marginTop: 2 }}>{tip}</T>
    </Pressable>
  );
}

/* ---------------- Renewals center ---------------- */

const KINDS = ['רישיון נהיגה', 'טסט לרכב', 'ביטוח רכב', 'ביטוח דירה', 'ביטוח בריאות', 'דרכון', 'תעודת זהות', 'מנוי', 'רישיון עסק', 'אחר'];

export function RenewalsScreen() {
  const { state, today, dispatch } = useStore();
  const [edit, setEdit] = useState<Partial<Renewal> | null>(null);
  const list = [...(state.renewals ?? [])].sort((a, b) => a.due.localeCompare(b.due));
  const days = (k: string) => Math.round((fromKey(k).getTime() - fromKey(today).getTime()) / 864e5);
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={s.page}>
        <T style={s.h1}>מרכז תוקף</T>
        <T style={{ color: colors.muted, fontSize: 12 }}>כל מה שפג: רישיונות, ביטוחים, טסט ודרכון. מופיע במסך היום לפני שפג.</T>
        {list.length === 0 && <T style={{ marginTop: 10 }}>עוד אין כאן כלום. מתחילים ברישיון או בטסט.</T>}
        {list.map((r) => {
          const d = days(r.due);
          const c = d < 0 ? '#E5484D' : d <= r.remindDays ? '#E8A33B' : '#34C77B';
          return (
            <Pressable key={r.id} onPress={() => setEdit(r)} style={s.card}>
              <Row style={{ gap: 10 }}>
                <View style={[s.badge, { backgroundColor: c }]}>
                  <T style={{ color: '#fff', fontWeight: '800', fontSize: 16, textAlign: 'center' }}>{d < 0 ? '!' : d > 99 ? '99+' : d}</T>
                  <T style={{ color: '#fff', fontSize: 9, textAlign: 'center' }}>{d < 0 ? 'פג' : 'ימים'}</T>
                </View>
                <View style={{ flex: 1 }}>
                  <T style={{ fontWeight: '800' }}>{r.name}</T>
                  <T style={{ fontSize: 12, color: colors.muted }}>{r.kind} · עד {formatDM(r.due)}/{r.due.slice(2, 4)}</T>
                </View>
              </Row>
            </Pressable>
          );
        })}
        <Btn label="+ להוסיף" onPress={() => setEdit({ kind: KINDS[0], due: addDays(today, 90), remindDays: 30 })} />
      </ScrollView>
      <RenewalEditor r={edit} onClose={() => setEdit(null)} />
    </View>
  );
}

function RenewalEditor({ r, onClose }: { r: Partial<Renewal> | null; onClose: () => void }) {
  const { today, dispatch } = useStore();
  const [v, setV] = useState<Partial<Renewal>>({});
  const [dateText, setDateText] = useState('');
  React.useEffect(() => {
    if (r) {
      setV(r);
      setDateText(r.due ? `${formatDM(r.due)}/${r.due.slice(0, 4)}` : '');
    }
  }, [r]);
  if (!r) return null;
  const parse = (t: string) => {
    const m = t.match(/(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})/);
    if (!m) return undefined;
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  };
  const save = () => {
    const due = parse(dateText) ?? v.due;
    if (!due) return;
    dispatch({ type: 'upsertRenewal', r: { id: v.id, name: (v.name?.trim() || v.kind) ?? 'חידוש', kind: v.kind ?? 'אחר', due, remindDays: v.remindDays ?? 30, note: v.note } });
    // a task to renew, on the reminder day
    if (!v.id) {
      const remindOn = addDays(due, -(v.remindDays ?? 30));
      dispatch({ type: 'addTask', task: { title: `לחדש: ${(v.name?.trim() || v.kind) ?? ''}`, world: 'personal', priority: 1, date: remindOn > today ? remindOn : today, hard: true } });
    }
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={r.id ? 'עריכה' : 'תוקף חדש'} mark={!r.id}>
      <Row style={{ gap: 6, flexWrap: 'wrap' }}>
        {KINDS.map((k) => <Chip key={k} label={k} active={v.kind === k} onPress={() => setV({ ...v, kind: k })} />)}
      </Row>
      <TextInput value={v.name ?? ''} onChangeText={(name: string) => setV({ ...v, name })} placeholder="שם (למשל: ביטוח רכב, הראל)" placeholderTextColor={colors.muted} style={s.input} />
      <TextInput value={dateText} onChangeText={setDateText} placeholder="תאריך תפוגה: 31/03/2027" placeholderTextColor={colors.muted} style={s.input} keyboardType="numbers-and-punctuation" />
      <T style={s.label}>להזכיר לפני</T>
      <Row style={{ gap: 6 }}>
        {[7, 14, 30, 60].map((n) => <Chip key={n} label={`${n} ימים`} active={(v.remindDays ?? 30) === n} onPress={() => setV({ ...v, remindDays: n })} />)}
      </Row>
      <Btn label="שמור" onPress={save} />
      {r.id && <Btn dark={false} label="מחק" onPress={() => { dispatch({ type: 'deleteRenewal', id: r.id! }); onClose(); }} />}
    </Sheet>
  );
}

/* ---------------- Search history by asking ---------------- */

const STOP = ['מתי', 'לאחרונה', 'בפעם', 'האחרונה', 'עשיתי', 'היה', 'הייתה', 'את', 'של', 'עם', 'כמה', 'זמן', 'עבר', 'מאז', 'ה', 'אני', 'לי', '?'];

export function SearchScreen() {
  const { state, today } = useStore();
  const [q, setQ] = useState('');
  const words = q.replace(/[?!.,]/g, ' ').split(/\s+/).filter((w) => w && !STOP.includes(w)).map((w) => w.replace(/^(ה|ו|ל|ב|מ|ש)(?=\S{3,})/, ''));
  const match = (text: string) => words.length > 0 && words.every((w) => text.includes(w));
  const tasks = q ? state.tasks.filter((t) => match(t.title)) : [];
  const events = q ? state.events.filter((e) => match(e.title)) : [];
  const notes = q ? state.summaries.filter((x) => x.note && match(x.note)) : [];
  const lastDone = tasks.filter((t) => t.done && t.doneAt).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0))[0];
  const asksWhen = /מתי|כמה זמן|מאז/.test(q);
  const ago = lastDone ? Math.round((Date.now() - (lastDone.doneAt ?? 0)) / 864e5) : undefined;
  return (
    <ScrollView contentContainerStyle={s.page}>
      <T style={s.h1}>חיפוש בהיסטוריה</T>
      <TextInput value={q} onChangeText={setQ} placeholder="מתי עשיתי ספירת מלאי לאחרונה?" placeholderTextColor={colors.muted} style={s.input} autoFocus />
      {!q && (
        <Row style={{ gap: 6, flexWrap: 'wrap' }}>
          {['מתי עשיתי ספירת מלאי לאחרונה?', 'מתי דיברתי עם הספק?', 'ריצה'].map((x) => <Chip key={x} label={x} onPress={() => setQ(x)} />)}
        </Row>
      )}
      {q.length > 1 && asksWhen && (
        <View style={[s.card, { backgroundColor: colors.ink }]}>
          <T style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>
            {lastDone ? (ago === 0 ? 'היום' : ago === 1 ? 'אתמול' : `לפני ${ago} ימים`) : 'לא מצאתי שזה בוצע'}
          </T>
          {lastDone && <T style={{ color: '#cfcbd6', fontSize: 12 }}>"{lastDone.title}" · {new Date(lastDone.doneAt!).toLocaleDateString('he-IL')}</T>}
        </View>
      )}
      {tasks.map((t) => (
        <View key={t.id} style={s.card}>
          <Row style={{ gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: worlds[t.world].color }} />
            <T style={{ flex: 1 }}>{t.done ? '✓ ' : ''}{t.title}</T>
            <T style={{ fontSize: 12, color: colors.muted }}>{t.done && t.doneAt ? new Date(t.doneAt).toLocaleDateString('he-IL') : formatDM(t.date)}</T>
          </Row>
        </View>
      ))}
      {events.map((e) => <View key={e.id} style={s.card}><T>{e.title} · {formatDM(e.date)}</T></View>)}
      {notes.map((n) => <View key={n.date} style={s.card}><T>{n.note} · {formatDM(n.date)}</T></View>)}
      {q.length > 1 && !tasks.length && !events.length && !notes.length && <T style={{ color: colors.muted }}>לא מצאתי. אולי במילה אחרת?</T>}
      {today && null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 26, fontWeight: '800' },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 12, ...shadow },
  tip: { backgroundColor: '#FFF7E3', borderRadius: 16, padding: 12 },
  badge: { width: 48, height: 48, borderRadius: 14, justifyContent: 'center' },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a' },
});
