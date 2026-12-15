import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, View } from 'react-native';
import { CheckCircle } from '../components/CheckCircle';
import { Sheet } from '../components/Sheet';
import { Btn, Chip, Row, T } from '../components/ui';
import { Bar, Card, Field, Gauge, st } from '../money/ui';
import { dayKey, formatDM } from '../store/dates';
import { useStore } from '../store/store';
import { colors, shadow } from '../theme';
import {
  blockMinutes, briefing, CLAUDE_PROMPT, daysBetween, examModeOn, GRN, hoursNeeded, parseImport, peakHours, planWeek,
  readiness, readyColor, requiredExam, upcoming, weakTopics, weightedAverage,
} from './logic';
import { useStudy } from './store';
import { SyllabusImport } from './SyllabusImport';
import { AcademicStrip } from './AcademicStrip';
import { currentSemester } from './academic';
import type { Course } from './types';

const G = '#1E9C7A';
const TABS = [{ k: 'home', l: 'בית' }, { k: 'courses', l: 'קורסים' }, { k: 'exams', l: 'מבחנים' }, { k: 'grades', l: 'ציונים' }, { k: 'import', l: 'ייבוא סילבוס' }, { k: 'settings', l: 'הגדרות' }];

export function StudyScreen() {
  const [tab, setTab] = useState('home');
  return (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, transform: [{ scaleX: -1 }] }} contentContainerStyle={{ gap: 6, padding: 10, paddingBottom: 0 }}>
        {TABS.map((t) => <View key={t.k} style={{ transform: [{ scaleX: -1 }] }}><Chip label={t.l} active={tab === t.k} color={G} onPress={() => setTab(t.k)} /></View>)}
      </ScrollView>
      <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
        {tab === 'home' && <Home go={setTab} />}
        {tab === 'courses' && <Courses go={setTab} />}
        {tab === 'exams' && <Exams go={setTab} />}
        {tab === 'grades' && <Grades go={setTab} />}
        {tab === 'import' && <SyllabusImport done={() => setTab('home')} />}
        {tab === 'settings' && <StudySettings />}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

/** Horizontal list that scrolls right-to-left. */
function HScroll({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ transform: [{ scaleX: -1 }] }} contentContainerStyle={{ gap: 8 }}>
      {React.Children.map(children, (c) => <View style={{ transform: [{ scaleX: -1 }] }}>{c}</View>)}
    </ScrollView>
  );
}

function Home({ go }: { go: (t: string) => void }) {
  const { st: s } = useStudy();
  const { state, today, dispatch } = useStore();
  const [focus, setFocus] = useState(false);
  const exams = upcoming(s, today);
  const course = (id: string) => s.courses.find((c) => c.id === id);
  const first = exams[0];
  const fc = first && course(first.courseId);
  const brief = useMemo(() => briefing(s, state, today), [s, state, today]);
  const todays = state.tasks.filter((t) => t.date === today && t.world === 'study').sort((a, b) => (a.hour ?? 99) - (b.hour ?? 99));
  const peaks = peakHours(s.sessions);
  const mode = examModeOn(s, today);

  if (!s.courses.length) {
    return (
      <>
        <T style={st.h1}>לימודים</T>
        <AcademicStrip s={s} today={today} />
        <Card>
          <T style={st.h2}>בוא נבנה את הסמסטר</T>
          <T style={st.muted}>העלה סילבוס, לוח מבחנים או את לוח הזמנים האקדמי, והאפליקציה תסדר קורסים, מבחנים, נושאים וימים בלי לימודים.</T>
          <View style={{ height: 6 }} />
          <Btn label="ייבוא סילבוס מקובץ" onPress={() => go('import')} />
          <View style={{ height: 6 }} />
          <Btn dark={false} label="הוספת קורס ידנית" onPress={() => go('courses')} />
        </Card>
      </>
    );
  }

  const plan = () => dispatch({ type: 'replaceAutoStudy', from: today, tasks: planWeek(s, state, today, state.settings.rolloverHour) });
  const span = exams.length ? Math.max(14, daysBetween(today, exams[exams.length - 1].date) + 2) : 30;

  return (
    <>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={st.h1}>לימודים</T>
        {mode && <View style={{ backgroundColor: '#fdecea', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 }}><T style={{ fontSize: 12, fontWeight: '700', color: '#D9485F' }}>שבוע מבחנים</T></View>}
      </Row>

      <AcademicStrip s={s} today={today} />
      {/* Top: nearest exam with readiness + countdown strip of all exams */}
      <Card>
        {fc ? (
          <Row style={{ gap: 12 }}>
            <Gauge p={readiness(fc, s, state.tasks) / 100} color={readyColor(readiness(fc, s, state.tasks))} size={64}>
              <T style={{ fontWeight: '800', fontSize: 15, textAlign: 'center' }}>{readiness(fc, s, state.tasks)}%</T>
            </Gauge>
            <View style={{ flex: 1 }}>
              <T style={{ fontSize: 16, fontWeight: '800' }}>{fc.name} בעוד {daysBetween(today, first.date)} יום</T>
              <T style={st.muted}>{weakTopics(fc.id, s).slice(0, 2).map((t) => t.name).join(', ') ? `חלש: ${weakTopics(fc.id, s).slice(0, 2).map((t) => t.name).join(', ')}` : `מבחן ${formatDM(first.date)}`}</T>
            </View>
          </Row>
        ) : <T style={st.muted}>אין מבחנים קרובים. הוסף מבחן בלשונית קורסים.</T>}
        {exams.length > 0 && (
          <View style={{ marginTop: 10 }}>
            <View style={{ height: 26, justifyContent: 'center' }}>
              <View style={{ height: 4, backgroundColor: '#eee', borderRadius: 2 }} />
              <View style={{ position: 'absolute', right: 0, width: 3, height: 14, backgroundColor: G, borderRadius: 2 }} />
              {exams.map((e, i) => {
                const c = course(e.courseId);
                const p = (daysBetween(today, e.date) / span) * 100;
                const r = c ? readiness(c, s, state.tasks) : 0;
                const big = i === 0;
                return <View key={e.id} style={{ position: 'absolute', right: `${p}%`, width: big ? 22 : 16, height: big ? 22 : 16, marginRight: big ? -11 : -8, borderRadius: 11, backgroundColor: readyColor(r), borderWidth: 2, borderColor: '#fff' }} />;
              })}
            </View>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={st.muted}>היום</T>
              <T style={st.muted}>{formatDM(exams[exams.length - 1].date)}</T>
            </Row>
          </View>
        )}
      </Card>

      {/* Morning briefing, swipeable cards (sketch E) */}
      <Row style={{ gap: 6 }}><T style={{ color: G, fontWeight: '800' }}>✦</T><T style={st.h2}>תדריך מהסוכן</T></Row>
      <HScroll>
        {brief.map((b) => (
          <View key={b.title} style={{ width: 200, backgroundColor: '#fff', borderRadius: 16, padding: 12, borderTopWidth: 3, borderTopColor: b.color, gap: 4, minHeight: 96 , ...shadow }}>
            <T style={{ fontWeight: '800' }}>{b.title}</T>
            <T style={{ fontSize: 13, lineHeight: 19 }}>{b.text}</T>
          </View>
        ))}
      </HScroll>

      {exams.map((e) => {
        const c = course(e.courseId);
        if (!c) return null;
        const r = readiness(c, s, state.tasks);
        const w = weakTopics(c.id, s)[0];
        return (
          <Card key={e.id} style={{ paddingVertical: 9 }}>
            <Row style={{ gap: 8 }}>
              <T style={{ fontWeight: '800', width: 86, fontSize: 13 }} numberOfLines={1}>{c.name}</T>
              <T style={[st.muted, { width: 40 }]}>{daysBetween(today, e.date)} יום</T>
              <View style={{ flex: 1 }}><Bar p={r} color={readyColor(r)} /></View>
              {w && <View style={{ backgroundColor: readyColor(r) + '22', borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 }}><T style={{ fontSize: 11, color: readyColor(r) }} numberOfLines={1}>{w.name}</T></View>}
            </Row>
          </Card>
        );
      })}

      <T style={st.h2}>היום</T>
      {todays.length === 0 && <T style={st.muted}>אין בלוקי לימוד היום.</T>}
      {todays.map((t) => (
        <Card key={t.id} style={{ paddingVertical: 8 }}>
          <Row style={{ gap: 10 }}>
            <CheckCircle done={t.done} priority={t.priority} onPress={() => dispatch({ type: 'toggleTask', id: t.id })} />
            <T style={{ flex: 1, textDecorationLine: t.done ? 'line-through' : 'none', opacity: t.done ? 0.5 : 1 }}>{t.title}</T>
            <T style={st.muted}>{t.hour != null ? `${String(t.hour).padStart(2, '0')}:00 · ` : ''}{t.minutes} ד׳</T>
          </Row>
        </Card>
      ))}

      <Card accent={G}>
        <T style={{ fontWeight: '800' }}>שעות השיא שלך</T>
        <T style={st.muted}>{peaks.length ? `אתה הכי מרוכז ב-${peaks.map((h) => `${h}:00`).join(', ')}. בלוק מותאם: ${blockMinutes(s.sessions)} דקות. התוכנית משבצת שם קודם את הנושאים הקשים.` : `אחרי ${Math.max(0, 3 - s.sessions.length)} סשנים נוספים בטיימר אלמד מתי אתה הכי מרוכז, ואשבץ שם את הקשים.`}</T>
      </Card>

      <Btn label="בנה לי תוכנית לשבוע" onPress={plan} />
      <Btn dark={false} label="התחל סשן לימוד" onPress={() => setFocus(true)} />
      <Focus visible={focus} onClose={() => setFocus(false)} />
    </>
  );
}

function Focus({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { st: s, sd } = useStudy();
  const { today, state } = useStore();
  const [planned, setPlanned] = useState(blockMinutes(s.sessions));
  const [courseId, setCourseId] = useState<string>();
  const [start, setStart] = useState<number>();
  const [, tick] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  useEffect(() => {
    if (!start) return;
    timer.current = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(timer.current);
  }, [start]);
  const elapsed = start ? Math.floor((Date.now() - start) / 1000) : 0;
  const left = Math.max(0, planned * 60 - elapsed);
  const finish = () => {
    if (start) {
      const actual = Math.max(1, Math.round(elapsed / 60));
      sd({ type: 'session', x: { at: start, hour: new Date(start).getHours(), planned, actual, courseId } });
    }
    setStart(undefined);
    onClose();
  };
  useEffect(() => { if (start && left === 0) finish(); }, [left]);
  const upcomingCourses = upcoming(s, today).map((e) => s.courses.find((c) => c.id === e.courseId)).filter(Boolean) as Course[];
  const list = [...upcomingCourses, ...s.courses.filter((c) => !upcomingCourses.includes(c))];
  return (
    <Sheet visible={visible} onClose={() => (start ? undefined : onClose())} title="סשן לימוד">
      {!start ? (
        <>
          <T style={st.label}>קורס</T>
          <Row style={{ gap: 6, flexWrap: 'wrap' }}>{list.map((c) => <Chip key={c.id} label={c.name} active={courseId === c.id} color={c.color} onPress={() => setCourseId(c.id)} />)}</Row>
          <T style={st.label}>אורך</T>
          <Row style={{ gap: 6 }}>{[25, 40, 45, 60, 90].map((m) => <Chip key={m} label={`${m} ד׳`} active={planned === m} color={G} onPress={() => setPlanned(m)} />)}</Row>
          <T style={st.muted}>הטיימר לומד כמה זמן אתה באמת מחזיק ובאילו שעות, ומתאים את התוכנית.</T>
          <Btn label="התחל" onPress={() => setStart(Date.now())} />
        </>
      ) : (
        <View style={{ alignItems: 'center', gap: 12, paddingVertical: 10 }}>
          <Gauge p={1 - left / (planned * 60)} color={G} size={170}>
            <T style={{ fontSize: 36, fontWeight: '800', textAlign: 'center' }}>{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</T>
          </Gauge>
          <T style={st.muted}>{s.courses.find((c) => c.id === courseId)?.name ?? 'לימוד חופשי'}</T>
          <Btn label="סיימתי" onPress={finish} style={{ alignSelf: 'stretch' }} />
        </View>
      )}
    </Sheet>
  );
}

function parseDate(v: string, today: string): string | undefined {
  const m = v.trim().match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?$/);
  if (!m) return /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : undefined;
  const d = +m[1], mo = +m[2];
  let y = m[3] ? +m[3] : +today.slice(0, 4);
  if (y < 100) y += 2000;
  let key = dayKey(new Date(y, mo - 1, d));
  if (!m[3] && key < today) key = dayKey(new Date(y + 1, mo - 1, d));
  return key;
}

function Courses({ go }: { go: (t: string) => void }) {
  const { st: s, sd } = useStudy();
  const { state, today } = useStore();
  const [edit, setEdit] = useState<Course | 'new'>();
  const [bulk, setBulk] = useState('');
  const sem = currentSemester(s.academic, today);
  const addBulk = () => {
    const rows = bulk.split(/\n|,|;/).map((l) => l.trim()).filter(Boolean);
    for (const r of rows) {
      const m = r.match(/^(.*?)[\s\-–]*(\d+(?:\.\d)?)\s*(?:נ["״']?ז|נק["״']?ז)?$/);
      const name = (m ? m[1] : r).trim();
      if (name.length < 2 || s.courses.some((c) => c.name === name)) continue;
      sd({ type: 'upsertCourse', c: { name, credits: m ? Math.min(12, +m[2]) || 3 : 3, semester: sem?.name } });
    }
    setBulk('');
  };
  const groups = [...new Set(s.courses.map((c) => c.semester ?? ''))];
  return (
    <>
      <Row style={{ justifyContent: 'space-between' }}><T style={st.h1}>קורסים</T><Chip label="+ קורס" active color={G} onPress={() => setEdit('new')} /></Row>
      <AcademicStrip s={s} today={today} />
      {(s.courses.length === 0 || sem) && (
        <Card>
          <T style={st.h2}>{sem ? `הקורסים שלי בסמסטר ${sem.name}׳` : 'הוספת קורסים'}</T>
          <T style={st.muted}>{s.courses.length === 0 && s.academic ? 'הלו״ז האקדמי כולל את תאריכי השנה, אבל לא את רשימת הקורסים שלך. ' : ''}כתוב קורס בכל שורה, אפשר עם נק״ז בסוף. למשל: מימון התנהגותי 3</T>
          <Field multiline placeholder={'מימון התנהגותי 3\nסטטיסטיקה ב 4'} value={bulk} onChangeText={setBulk} style={{ minHeight: 70, textAlignVertical: 'top' }} />
          {bulk.trim().length > 0 && <Btn label="הוסף קורסים" onPress={addBulk} />}
          <Pressable onPress={() => go('import')}><T style={{ color: G, fontWeight: '700', marginTop: 6 }}>או העלה סילבוס של קורס ›</T></Pressable>
        </Card>
      )}
      {groups.map((g) => (
        <View key={g || 'none'} style={{ gap: 10 }}>
          {groups.length > 1 && <T style={st.label}>{g ? `סמסטר ${g}׳` : 'בלי סמסטר'}</T>}
      {s.courses.filter((c) => (c.semester ?? '') === g).map((c) => {
        const r = readiness(c, s, state.tasks);
        return (
          <Pressable key={c.id} onPress={() => setEdit(c)}>
            <Card accent={c.color}>
              <Row style={{ justifyContent: 'space-between' }}><T style={st.h2}>{c.name}</T><T style={st.muted}>{c.credits} נק״ז · יעד {c.target}</T></Row>
              <Bar p={r} color={readyColor(r)} />
              <T style={st.muted}>מוכנות {r}% · {hoursNeeded(c)} שעות חזרה מומלצות · {s.topics.filter((t) => t.courseId === c.id).length} נושאים</T>
            </Card>
          </Pressable>
        );
      })}
        </View>
      ))}
      <CourseSheet course={edit} onClose={() => setEdit(undefined)} />
    </>
  );
}

function CourseSheet({ course, onClose }: { course?: Course | 'new'; onClose: () => void }) {
  const { st: s, sd } = useStudy();
  const { today } = useStore();
  const c = course === 'new' ? undefined : course;
  const [f, setF] = useState({ name: '', credits: '3', target: '85', difficulty: 3, coursework: '', grade: '' });
  const [topic, setTopic] = useState({ name: '', weight: '' });
  const [exam, setExam] = useState({ date: '', weight: '60', moed: 'a' as 'a' | 'b' });
  useEffect(() => {
    if (course) setF({ name: c?.name ?? '', credits: String(c?.credits ?? 3), target: String(c?.target ?? 85), difficulty: c?.difficulty ?? 3, coursework: c?.coursework != null ? String(c.coursework) : '', grade: c?.grade != null ? String(c.grade) : '' });
  }, [course]);
  const save = () => {
    if (!f.name.trim()) return;
    sd({ type: 'upsertCourse', c: { id: c?.id, name: f.name.trim(), credits: +f.credits || 3, target: +f.target || 85, difficulty: f.difficulty, coursework: f.coursework ? +f.coursework : undefined, grade: f.grade ? +f.grade : undefined } });
    onClose();
  };
  const topics = c ? s.topics.filter((t) => t.courseId === c.id) : [];
  const exams = c ? s.exams.filter((e) => e.courseId === c.id) : [];
  return (
    <Sheet visible={!!course} onClose={onClose} title={c ? c.name : 'קורס חדש'}>
      <Field placeholder="שם הקורס" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} />
      <Row style={{ gap: 8 }}>
        <View style={{ flex: 1 }}><T style={st.label}>נק״ז</T><Field keyboardType="numeric" value={f.credits} onChangeText={(v) => setF({ ...f, credits: v })} /></View>
        <View style={{ flex: 1 }}><T style={st.label}>יעד ציון</T><Field keyboardType="numeric" value={f.target} onChangeText={(v) => setF({ ...f, target: v })} /></View>
      </Row>
      <T style={st.label}>כמה קשה לי</T>
      <Row style={{ gap: 6 }}>{[1, 2, 3, 4, 5].map((d) => <Chip key={d} label={String(d)} active={f.difficulty === d} color={G} onPress={() => setF({ ...f, difficulty: d })} />)}</Row>
      <Row style={{ gap: 8 }}>
        <View style={{ flex: 1 }}><T style={st.label}>ממוצע מטלות עד כה</T><Field keyboardType="numeric" placeholder="לא חובה" value={f.coursework} onChangeText={(v) => setF({ ...f, coursework: v })} /></View>
        <View style={{ flex: 1 }}><T style={st.label}>ציון סופי</T><Field keyboardType="numeric" placeholder="כשיגיע" value={f.grade} onChangeText={(v) => setF({ ...f, grade: v })} /></View>
      </Row>
      <Btn label="שמור" onPress={save} />
      {c && (
        <>
          <T style={[st.h2, { marginTop: 8 }]}>מבחנים</T>
          {exams.map((e) => (
            <Row key={e.id} style={{ justifyContent: 'space-between' }}>
              <T>מועד {e.moed === 'a' ? 'א׳' : 'ב׳'} · {formatDM(e.date)} · {e.weight}%</T>
              <Pressable onPress={() => sd({ type: 'delExam', id: e.id })}><T style={{ color: '#D9485F' }}>מחק</T></Pressable>
            </Row>
          ))}
          <Row style={{ gap: 6 }}>
            <View style={{ flex: 1.3 }}><Field placeholder="תאריך 02/02" value={exam.date} onChangeText={(v) => setExam({ ...exam, date: v })} /></View>
            <View style={{ flex: 1 }}><Field placeholder="% מהציון" keyboardType="numeric" value={exam.weight} onChangeText={(v) => setExam({ ...exam, weight: v })} /></View>
          </Row>
          <Row style={{ gap: 6 }}>
            <Chip label="מועד א׳" active={exam.moed === 'a'} color={G} onPress={() => setExam({ ...exam, moed: 'a' })} />
            <Chip label="מועד ב׳" active={exam.moed === 'b'} color={G} onPress={() => setExam({ ...exam, moed: 'b' })} />
            <View style={{ flex: 1 }} />
            <Chip label="+ מבחן" onPress={() => { const d = parseDate(exam.date, today); if (d) { sd({ type: 'upsertExam', e: { courseId: c.id, date: d, moed: exam.moed, weight: +exam.weight || 60 } }); setExam({ date: '', weight: '60', moed: 'a' }); } }} />
          </Row>
          <T style={[st.h2, { marginTop: 8 }]}>נושאים</T>
          <T style={st.muted}>כמה כל נושא שווה במבחן, ועד כמה אתה שולט בו (1–5).</T>
          {topics.map((t) => (
            <View key={t.id} style={{ gap: 4 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ fontWeight: '700' }}>{t.name} · {t.weight}%</T>
                <Pressable onPress={() => sd({ type: 'delTopic', id: t.id })}><T style={{ color: '#D9485F', fontSize: 12 }}>מחק</T></Pressable>
              </Row>
              <Row style={{ gap: 4 }}>{[1, 2, 3, 4, 5].map((m) => <Chip key={m} label={String(m)} active={t.mastery === m} color={readyColor((m - 1) * 25)} onPress={() => sd({ type: 'rate', id: t.id, mastery: m })} />)}</Row>
            </View>
          ))}
          <Row style={{ gap: 6 }}>
            <View style={{ flex: 2 }}><Field placeholder="נושא" value={topic.name} onChangeText={(v) => setTopic({ ...topic, name: v })} /></View>
            <View style={{ flex: 1 }}><Field placeholder="%" keyboardType="numeric" value={topic.weight} onChangeText={(v) => setTopic({ ...topic, weight: v })} /></View>
          </Row>
          <Btn dark={false} label="+ נושא" onPress={() => { if (topic.name.trim()) { sd({ type: 'upsertTopic', t: { courseId: c.id, name: topic.name.trim(), weight: +topic.weight || 10, mastery: 2 } }); setTopic({ name: '', weight: '' }); } }} />
          <Pressable onPress={() => { sd({ type: 'delCourse', id: c.id }); onClose(); }}><T style={{ color: '#D9485F', textAlign: 'center', marginTop: 10 }}>מחק קורס</T></Pressable>
        </>
      )}
    </Sheet>
  );
}

function Exams({ go }: { go: (t: string) => void }) {
  const { st: s, sd } = useStudy();
  const { state, today } = useStore();
  const [check, setCheck] = useState(false);
  const [draft, setDraft] = useState<Record<string, { a: string; b: string; w: string }>>({});
  const exams = upcoming(s, today);
  const backups = s.exams.filter((e) => e.moed === 'b' && e.date >= today);
  const courseIds = [...new Set(exams.map((e) => e.courseId))];
  const sem = currentSemester(s.academic, today);
  const missing = s.courses.filter((c) => c.grade == null && !c.noExam && !s.exams.some((e) => e.courseId === c.id && e.moed === 'a' && e.date >= today));
  const outside = (k?: string) => !!k && !!sem?.examsStart && !!sem.examsEnd && (k < sem.examsStart || k > sem.examsEnd);
  const saveRow = (cid: string) => {
    const d = draft[cid]; if (!d) return;
    const a = parseDate(d.a, today), b = parseDate(d.b, today);
    const w = +d.w || 60;
    if (a) sd({ type: 'upsertExam', e: { courseId: cid, date: a, moed: 'a', weight: w } });
    if (b) sd({ type: 'upsertExam', e: { courseId: cid, date: b, moed: 'b', weight: w } });
    setDraft({ ...draft, [cid]: { a: '', b: '', w: '' } });
  };
  return (
    <>
      <T style={st.h1}>מבחנים</T>
      {sem?.examsStart && (
        <Card>
          <T style={st.h2}>תקופת הבחינות, סמסטר {sem.name}׳</T>
          <T style={{ fontWeight: '700', marginTop: 2 }}>{'\u2066'}{formatDM(sem.examsStart)}{sem.examsEnd ? `–${formatDM(sem.examsEnd)}` : ''}{'\u2069'}{sem.examsStart > today ? ` · מתחילה בעוד ${daysBetween(today, sem.examsStart)} ימים` : ''}</T>
          <T style={st.muted}>מהלו״ז האקדמי. תאריך של כל מבחן מתפרסם בלוח המבחנים של המכללה.</T>
        </Card>
      )}
      {s.courses.length === 0 && (
        <Card>
          <T style={st.h2}>עוד אין קורסים</T>
          <T style={st.muted}>כדי לראות מבחנים צריך קודם קורסים. אפשר להוסיף אותם בלשונית קורסים, או להעלות סילבוס או לוח מבחנים.</T>
          <Row style={{ gap: 8, marginTop: 6 }}><Chip label="לקורסים" active color={G} onPress={() => go('courses')} /><Chip label="העלאת לוח מבחנים" onPress={() => go('import')} /></Row>
        </Card>
      )}
      {missing.length > 0 && (
        <Card>
          <T style={st.h2}>חסר תאריך מבחן ({missing.length})</T>
          <T style={st.muted}>הכי מהיר: להעלות את לוח המבחנים כשיתפרסם. או להזין כאן ידנית (יום/חודש).</T>
          {missing.map((c) => {
            const d = draft[c.id] ?? { a: '', b: '', w: '' };
            const set = (p: Partial<typeof d>) => setDraft({ ...draft, [c.id]: { ...d, ...p } });
            const warn = outside(parseDate(d.a, today)) || outside(parseDate(d.b, today));
            return (
              <View key={c.id} style={{ gap: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.soft, marginTop: 6 }}>
                <T style={{ fontWeight: '700' }}>{c.name}</T>
                <Row style={{ gap: 6 }}>
                  <View style={{ flex: 1 }}><Field placeholder="מועד א׳" value={d.a} onChangeText={(v) => set({ a: v })} /></View>
                  <View style={{ flex: 1 }}><Field placeholder="מועד ב׳" value={d.b} onChangeText={(v) => set({ b: v })} /></View>
                  <View style={{ width: 64 }}><Field placeholder="%" keyboardType="numeric" value={d.w} onChangeText={(v) => set({ w: v })} /></View>
                </Row>
                {warn && <T style={{ fontSize: 12, color: '#9B5B00' }}>התאריך מחוץ לתקופת הבחינות של הסמסטר. כדאי לבדוק.</T>}
                {(d.a || d.b) && <Chip label="שמור" active color={G} onPress={() => saveRow(c.id)} />}
              </View>
            );
          })}
        </Card>
      )}
      {exams.length === 0 && s.courses.length > 0 && missing.length === 0 && <T style={st.muted}>אין מבחנים קרובים.</T>}
      {exams.map((e) => {
        const c = s.courses.find((x) => x.id === e.courseId);
        if (!c) return null;
        const r = readiness(c, s, state.tasks);
        const b = backups.find((x) => x.courseId === c.id);
        return (
          <Card key={e.id}>
            <Row style={{ gap: 12 }}>
              <Gauge p={r / 100} color={readyColor(r)} size={52}><T style={{ fontWeight: '800', fontSize: 12, textAlign: 'center' }}>{r}%</T></Gauge>
              <View style={{ flex: 1 }}>
                <T style={st.h2}>{c.name}</T>
                <T style={st.muted}>{formatDM(e.date)}{e.hour !== undefined ? ` בשעה ${String(e.hour).padStart(2, '0')}:${String(e.minute ?? 0).padStart(2, '0')}` : ''} · עוד {daysBetween(today, e.date)} ימים{b ? ` · מועד ב׳ ${formatDM(b.date)}` : ''}</T>
                {e.format ? <T style={st.muted}>{e.format}{e.room ? ` · חדר ${e.room}` : ''}</T> : null}
                <T style={st.muted}>כדי להגיע ל-{c.target} צריך {requiredExam(c, e.weight)} במבחן</T>
              </View>
            </Row>
            {weakTopics(c.id, s).slice(0, 3).map((t) => <T key={t.id} style={{ fontSize: 13 }}>• {t.name}: {t.weight}% מהמבחן, שליטה {t.mastery}/5</T>)}
          </Card>
        );
      })}
      {courseIds.length > 0 && <Btn label="בדיקת מוכנות (30 שניות)" onPress={() => setCheck(true)} />}
      <Sheet visible={check} onClose={() => setCheck(false)} title="כמה אתה שולט?">
        {courseIds.map((cid) => {
          const c = s.courses.find((x) => x.id === cid)!;
          const tops = s.topics.filter((t) => t.courseId === cid);
          if (!tops.length) return <T key={cid} style={st.muted}>{c.name}: אין נושאים עדיין</T>;
          return (
            <View key={cid} style={{ gap: 6 }}>
              <T style={[st.h2, { color: c.color }]}>{c.name}</T>
              {tops.map((t) => (
                <View key={t.id} style={{ gap: 4 }}>
                  <T>{t.name}</T>
                  <Row style={{ gap: 4 }}>{[1, 2, 3, 4, 5].map((m) => <Chip key={m} label={String(m)} active={t.mastery === m} color={readyColor((m - 1) * 25)} onPress={() => sd({ type: 'rate', id: t.id, mastery: m })} />)}</Row>
                </View>
              ))}
            </View>
          );
        })}
        <Btn label="סיום" onPress={() => setCheck(false)} />
      </Sheet>
    </>
  );
}

function Grades({ go }: { go: (t: string) => void }) {
  const { st: s } = useStudy();
  const { today } = useStore();
  const avg = weightedAverage(s.courses);
  const sem = currentSemester(s.academic, today);
  const graded = s.courses.filter((c) => c.grade != null);
  return (
    <>
      <T style={st.h1}>ציונים</T>
      <Card>
        <T style={st.muted}>ממוצע משוקלל (לפי נק״ז)</T>
        <T style={[st.big, { color: G }]}>{avg ?? '—'}</T>
        {graded.length > 0 && <T style={st.muted}>{graded.length} קורסים עם ציון · {graded.reduce((n, c) => n + c.credits, 0)} נק״ז</T>}
        {graded.length === 0 && sem?.examsStart && <T style={st.muted}>הציונים של סמסטר {sem.name}׳ יתחילו להגיע אחרי הבחינות, {'\u2066'}{formatDM(sem.examsStart)}{sem.examsEnd ? `–${formatDM(sem.examsEnd)}` : ''}{'\u2069'}.</T>}
      </Card>
      {s.courses.length === 0 && (
        <Card>
          <T style={st.muted}>אין עדיין קורסים, אז אין ציונים להציג. הלו״ז האקדמי לא כולל ציונים: כל ציון נכנס בעמוד הקורס כשהוא מגיע.</T>
          <Chip label="להוספת קורסים" active color={G} onPress={() => go('courses')} />
        </Card>
      )}
      {s.courses.map((c) => {
        const e = s.exams.find((x) => x.courseId === c.id && x.moed === 'a');
        return (
          <Card key={c.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T style={st.h2}>{c.name}</T>
              <T style={{ fontWeight: '800', color: c.grade != null ? G : colors.muted }}>{c.grade ?? '—'}</T>
            </Row>
            <T style={st.muted}>{c.credits} נק״ז{c.grade == null && e ? ` · צריך ${requiredExam(c, e.weight)} במבחן כדי להגיע ל-${c.target}` : ''}</T>
          </Card>
        );
      })}
      <T style={st.muted}>ציון סופי וממוצע מטלות מעדכנים בעמוד הקורס.</T>
    </>
  );
}

function StudySettings() {
  const { st: s, sd } = useStudy();
  const { today } = useStore();
  return (
    <>
      <T style={st.h1}>הגדרות לימודים</T>
      <Card>
        <T style={st.h2}>מצב שבוע מבחנים</T>
        <T style={st.muted}>מסתיר במסך היום משימות לא דחופות שאינן לימודים, כדי להשאיר מקום למבחנים.</T>
        <Row style={{ gap: 6, marginTop: 6 }}>
          {([['auto', 'אוטומטי (7 ימים לפני מבחן)'], ['on', 'פעיל'], ['off', 'כבוי']] as const).map(([k, l]) => <Chip key={k} label={l} active={s.examMode === k} color={G} onPress={() => sd({ type: 'set', patch: { examMode: k } })} />)}
        </Row>
        <T style={st.muted}>{examModeOn(s, today) ? 'פעיל עכשיו' : 'לא פעיל עכשיו'}</T>
      </Card>
      <Card>
        <T style={st.h2}>תקרת לימוד ביום</T>
        <T style={st.label}>ביום עבודה</T>
        <Row style={{ gap: 6 }}>{[90, 120, 150, 180].map((m) => <Chip key={m} label={`${m / 60} ש׳`} active={s.capWork === m} color={G} onPress={() => sd({ type: 'set', patch: { capWork: m } })} />)}</Row>
        <T style={st.label}>ביום פנוי</T>
        <Row style={{ gap: 6 }}>{[180, 240, 300, 360].map((m) => <Chip key={m} label={`${m / 60} ש׳`} active={s.capFree === m} color={G} onPress={() => sd({ type: 'set', patch: { capFree: m } })} />)}</Row>
      </Card>
      <T style={st.muted}>סשנים בטיימר: {s.sessions.length}. מהם נלמדות שעות השיא ואורך הבלוק.</T>
      <View style={{ height: 1, backgroundColor: GRN, opacity: 0 }} />
    </>
  );
}
