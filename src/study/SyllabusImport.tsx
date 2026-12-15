import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Share, View } from 'react-native';
import { Btn, Chip, Row, T } from '../components/ui';
import { Card, Field, st } from '../money/ui';
import { useStore } from '../store/store';
import { colors } from '../theme';
import { pickFile, readFileText } from './fileText';
import { CLAUDE_PROMPT, Imported, parseImport } from './logic';
import { useStudy } from './store';
import { parseSyllabus } from './syllabus';
import { parseExamRows, readSheetRows, SheetExam, shortType } from './examSheet';
import { Academic, AcadDay, academicNow, currentSemester, looksAcademic, parseAcademic, Track } from './academic';

const G = '#17876A';
type ICourse = Imported['courses'][number];

const toDM = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(k) ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : '');
function fromDM(s: string): string {
  const m = s.trim().match(/^(\d{1,2})[./\-](\d{1,2})[./\-](\d{2,4})$/);
  if (!m) return '';
  const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/** Syllabus import: pick a file (or paste text), the app reads it on the device, you check and save. */
export function SyllabusImport({ done }: { done: () => void }) {
  const { sd, st: study } = useStudy();
  const { dispatch, today, state } = useStore();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const [msg, setMsg] = useState<string>();
  const [file, setFile] = useState<string>();
  const [courses, setCourses] = useState<ICourse[]>();
  const [found, setFound] = useState<string[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [paste, setPaste] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [json, setJson] = useState('');
  const [acad, setAcad] = useState<Academic>();
  const [sheet, setSheet] = useState<(SheetExam & { on: boolean })[]>();

  const load = (text: string, name?: string) => {
    if (text.replace(/\s/g, '').length < 20) {
      setErr('לא מצאתי טקסט בקובץ. כנראה זה סריקה או תמונה. נסה את קובץ ה-PDF המקורי או קובץ Word.');
      return;
    }
    if (typeof window !== 'undefined') (window as any).__tachlitLastImport = text;
    if (looksAcademic(text)) {
      const a = parseAcademic(text);
      if (a.semesters.length) { setAcad(a); setCourses(undefined); setFile(name); setErr(undefined); return; }
    }
    const r = parseSyllabus(text, today);
    setCourses(r.data.courses.map((c) => ({ ...c, exams: c.exams?.length ? c.exams : [{ date: '', moed: 'a' }] })));
    setFound(r.found); setMissing(r.missing); setFile(name); setErr(undefined);
  };
  const choose = async () => {
    setErr(undefined); setMsg(undefined);
    if (Platform.OS !== 'web') { setErr('העלאת קובץ זמינה באפליקציה מהמסך הבית (tachlit.pages.dev).'); return; }
    const f = await pickFile('.pdf,.docx,.txt,.xlsx,.xls,.csv,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv,text/plain');
    if (!f) return;
    setBusy(true);
    try {
      if (/\.(xlsx|xls|csv)$/i.test(f.name)) {
        const rows = readSheetRows(new Uint8Array(await f.arrayBuffer()));
        const ex = parseExamRows(rows);
        if (!ex) { setErr('לא מצאתי בגיליון עמודות של קורס ותאריך. זה לוח בחינות?'); return; }
        setSheet(ex.map((e) => ({ ...e, on: true }))); setFile(f.name); setCourses(undefined); setAcad(undefined);
        return;
      }
      const r = await readFileText(f);
      load(r.text, f.name);
    } catch (e: any) {
      setErr(String(e?.message) === 'doc' ? 'קובץ ‎.doc‎ ישן לא נתמך. שמור אותו כ-PDF או ‎.docx‎ ונסה שוב.' : 'לא הצלחתי לקרוא את הקובץ. נסה PDF, Word ‎(.docx)‎ או טקסט.');
    } finally { setBusy(false); }
  };

  const patch = (i: number, p: Partial<ICourse>) => setCourses((cs) => cs!.map((c, j) => (j === i ? { ...c, ...p } : c)));
  const save = () => {
    if (!courses) return;
    const clean: Imported = {
      courses: courses.filter((c) => c.name.trim()).map((c) => ({
        ...c,
        name: c.name.trim(),
        semester: currentSemester(study.academic, today)?.name,
        exams: (c.exams ?? []).filter((e) => /^\d{4}-\d{2}-\d{2}$/.test(e.date)),
        topics: (c.topics ?? []).filter((t) => t.name.trim()).map((t, _i, all) => ({ name: t.name.trim(), weight: Math.max(1, Math.round(100 / all.length)) })),
        assignments: (c.assignments ?? []).filter((a) => a.title.trim()),
      })),
    };
    if (!clean.courses.length) { setErr('חסר שם קורס.'); return; }
    sd({ type: 'import', data: clean });
    let n = 0;
    for (const c of clean.courses) for (const a of c.assignments ?? []) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(a.date) && a.date >= today) { dispatch({ type: 'addTask', task: { title: `${c.name}: ${a.title}`, world: 'study', priority: 2, date: a.date, minutes: 60 } }); n++; }
    }
    const ex = clean.courses.reduce((s, c) => s + (c.exams?.length ?? 0), 0);
    setMsg(`נשמר: ${clean.courses.length} קורסים, ${ex} מבחנים${n ? `, ${n} מטלות נוספו למשימות` : ''}.`);
    setCourses(undefined);
    setTimeout(done, 1100);
  };

  const runJson = () => {
    const data = parseImport(json);
    if (!data) { setErr('לא מצאתי JSON תקין.'); return; }
    setCourses(data.courses); setFound(['ייבוא מ-Claude']); setMissing([]); setFile(undefined);
  };
  const copyPrompt = async () => {
    try {
      if (Platform.OS === 'web' && (navigator as any).clipboard) { await (navigator as any).clipboard.writeText(CLAUDE_PROMPT); setMsg('ההנחיה הועתקה.'); }
      else await Share.share({ message: CLAUDE_PROMPT });
    } catch { setErr('לא הצלחתי להעתיק.'); }
  };

  return (
    <>
      <T style={st.h1}>ייבוא סילבוס</T>
      {sheet && <ExamPlanReview rows={sheet} onChange={setSheet} onCancel={() => setSheet(undefined)} onSave={() => {
        const on = sheet.filter((r) => r.on);
        const byCourse = new Map<string, Imported['courses'][number]>();
        for (const r of on) {
          if (r.kind !== 'exam') continue;
          const c = byCourse.get(r.course) ?? { name: r.course, code: r.code, lecturer: r.lecturer, semester: r.semester && r.semester.length <= 4 ? r.semester : currentSemester(study.academic, today)?.name, exams: [] };
          c.exams!.push({ date: r.date, moed: r.moed, hour: r.hour, minute: r.minute, minutes: r.minutes, format: shortType(r.type), room: r.room });
          byCourse.set(r.course, c);
        }
        for (const r of on) if (r.kind === 'paper' && !byCourse.has(r.course)) byCourse.set(r.course, { name: r.course, code: r.code, lecturer: r.lecturer, semester: r.semester && r.semester.length <= 4 ? r.semester : undefined, noExam: true, exams: [] });
        sd({ type: 'import', data: { courses: [...byCourse.values()] } });
        const evs = new Set(state.events.map((e) => `${e.title}|${e.date}`));
        let n = 0;
        for (const r of on) {
          if (r.kind === 'exam') {
            const title = `מבחן ב${r.course}${r.moedN > 1 ? ` (מועד ${r.moedN === 2 ? 'ב׳' : 'ג׳'})` : ''}`;
            if (!evs.has(`${title}|${r.date}`)) { dispatch({ type: 'upsertEvent', e: { title, date: r.date, hour: r.hour ?? 9, minute: r.minute ?? 0, minutes: r.minutes ?? 120, place: r.room } }); n++; }
          } else if (r.date >= today && !state.tasks.some((t) => t.title === `להגיש עבודה ב${r.course}` && t.date === r.date)) {
            dispatch({ type: 'addTask', task: { title: `להגיש עבודה ב${r.course}`, world: 'study', priority: 3, date: r.date, minutes: 30, hard: true } as any });
          }
        }
        const exams = on.filter((r) => r.kind === 'exam').length, papers = on.length - exams;
        setMsg(`נכנסו ${exams} מבחנים${papers ? ` ו-${papers === 1 ? 'עבודה אחת' : `${papers} עבודות`}` : ''}. הם מופיעים ביומן, בלשונית מבחנים ובמסך היום.`);
        setSheet(undefined);
        setTimeout(done, 1600);
      }} />}
      {acad && <AcademicReview a={acad} file={file} onChange={setAcad} onCancel={() => setAcad(undefined)} onSave={() => {
        sd({ type: 'set', patch: { academic: acad } });
        setMsg(`נשמר לוח הזמנים האקדמי: ${acad.semesters.length} סמסטרים. הימים בלי לימודים וההשלמות מופיעים עכשיו ביומן.`);
        setAcad(undefined);
        setTimeout(done, 1400);
      }} />}
      {!courses && !acad && !sheet && (
        <Card>
          <T style={st.h2}>העלה סילבוס או לוח זמנים</T>
          <T style={st.muted}>סילבוס של קורס, לוח הבחינות מהידיעון (אקסל), או הלו״ז האקדמי של השנה. PDF, Word, אקסל או טקסט. הקובץ נשאר בטלפון.</T>
          {busy ? <Row style={{ gap: 8, paddingVertical: 10 }}><ActivityIndicator color={G} /><T>קורא את הקובץ…</T></Row>
            : <Btn label="📄 בחר קובץ" onPress={choose} />}
          <T style={[st.label, { marginTop: 10 }]}>או הדבק כאן את הטקסט (למשל מהאתר של המכללה)</T>
          <Field multiline placeholder="הדבק טקסט של סילבוס או לוח מבחנים" value={paste} onChangeText={setPaste} style={{ minHeight: 90, textAlignVertical: 'top' }} />
          {paste.trim().length > 0 && <Btn label="קרא את הטקסט" dark={false} onPress={() => load(paste)} />}
        </Card>
      )}
      {err && <T style={{ color: '#B3261E', fontWeight: '700' }}>{err}</T>}
      {msg && <T style={{ color: G, fontWeight: '700' }}>{msg}</T>}

      {courses && (
        <>
          <Card>
            <T style={st.h2}>{file ? `מה מצאתי ב-${file}` : 'מה מצאתי'}</T>
            <Row style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
              {found.map((f) => <View key={f} style={pill('#E3F3EC')}><T style={{ fontSize: 12, color: '#0F5E48', fontWeight: '700' }}>✓ {f}</T></View>)}
              {missing.map((f) => <View key={f} style={pill('#FCEBD9')}><T style={{ fontSize: 12, color: '#8A4B10', fontWeight: '700' }}>חסר: {f}</T></View>)}
            </Row>
            <T style={[st.muted, { marginTop: 6 }]}>בדוק ותקן אם צריך, ואז שמור.</T>
          </Card>
          {courses.map((c, i) => <CourseReview key={i} c={c} onChange={(p) => patch(i, p)} onRemove={courses.length > 1 ? () => setCourses(courses.filter((_, j) => j !== i)) : undefined} />)}
          <Btn label="שמור לתכלית" onPress={save} />
          <Btn label="ביטול" dark={false} onPress={() => setCourses(undefined)} />
        </>
      )}

      {!courses && !acad && !sheet && (
        <Pressable onPress={() => setAdvanced(!advanced)} style={{ paddingVertical: 6 }}>
          <T style={{ fontSize: 13, color: '#55525a', fontWeight: '700' }}>{advanced ? '▾' : '◂'} סילבוס סרוק או מסובך? דרך Claude</T>
        </Pressable>
      )}
      {!courses && !acad && !sheet && advanced && (
        <Card>
          <T style={st.muted}>מעתיקים הנחיה ל-Claude, מצרפים את הקובץ, ומדביקים כאן את התשובה.</T>
          <Btn label="העתק הנחיה" dark={false} onPress={copyPrompt} />
          <Field multiline placeholder='{"courses": ...}' value={json} onChangeText={setJson} style={{ minHeight: 80, textAlignVertical: 'top' }} />
          <Btn label="קרא תשובה" dark={false} onPress={runJson} />
        </Card>
      )}
    </>
  );
}

const pill = (bg: string) => ({ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 });

function CourseReview({ c, onChange, onRemove }: { c: ICourse; onChange: (p: Partial<ICourse>) => void; onRemove?: () => void }) {
  const exams = c.exams ?? [];
  const topics = c.topics ?? [];
  const asg = c.assignments ?? [];
  const setExam = (i: number, p: Partial<NonNullable<ICourse['exams']>[number]>) => onChange({ exams: exams.map((e, j) => (j === i ? { ...e, ...p } : e)) });
  const del = <X,>(arr: X[], i: number) => arr.filter((_, j) => j !== i);
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={st.label}>שם הקורס</T>
        {onRemove && <Pressable onPress={onRemove} hitSlop={8}><T style={{ fontSize: 12, color: '#B3261E' }}>הסר קורס</T></Pressable>}
      </Row>
      <Field value={c.name} onChangeText={(v) => onChange({ name: v })} placeholder="שם הקורס" />
      <Row style={{ gap: 8, alignItems: 'center', marginTop: 6 }}>
        <T style={st.label}>נקודות זכות</T>
        <Field value={c.credits ? String(c.credits) : ''} onChangeText={(v) => onChange({ credits: parseFloat(v) || undefined })} keyboardType="decimal-pad" placeholder="3" style={{ width: 70 }} />
      </Row>

      <T style={[st.label, { marginTop: 10 }]}>מבחנים</T>
      {exams.map((e, i) => (
        <Row key={i} style={{ gap: 6, alignItems: 'center', marginTop: 4, flexWrap: 'wrap' }}>
          <Chip label="מועד א" active={e.moed !== 'b'} color={G} onPress={() => setExam(i, { moed: 'a' })} />
          <Chip label="מועד ב" active={e.moed === 'b'} color={G} onPress={() => setExam(i, { moed: 'b' })} />
          <Field value={toDM(e.date) || (e as any)._raw || ''} onChangeText={(v) => setExam(i, { date: fromDM(v), ...({ _raw: v } as any) })} placeholder="יום/חודש/שנה" style={{ width: 104, paddingHorizontal: 8 }} />
          <Field value={e.weight ? String(e.weight) : ''} onChangeText={(v) => setExam(i, { weight: parseInt(v) || undefined })} keyboardType="number-pad" placeholder="%" style={{ width: 46, paddingHorizontal: 6 }} />
          <Pressable onPress={() => onChange({ exams: del(exams, i) })} hitSlop={8} accessibilityLabel="מחק מבחן"><T style={{ color: colors.muted, fontSize: 16 }}>✕</T></Pressable>
        </Row>
      ))}
      <Pressable onPress={() => onChange({ exams: [...exams, { date: '', moed: exams.length ? 'b' : 'a', weight: exams[0]?.weight }] })}><T style={{ color: G, fontWeight: '700', marginTop: 4 }}>+ מבחן</T></Pressable>

      <T style={[st.label, { marginTop: 10 }]}>נושאים ({topics.length})</T>
      {topics.map((t, i) => (
        <Row key={i} style={{ gap: 6, alignItems: 'center', marginTop: 4 }}>
          <Field value={t.name} onChangeText={(v) => onChange({ topics: topics.map((x, j) => (j === i ? { ...x, name: v } : x)) })} style={{ flex: 1 }} />
          <Pressable onPress={() => onChange({ topics: del(topics, i) })} hitSlop={8} accessibilityLabel="מחק נושא"><T style={{ color: colors.muted, fontSize: 16 }}>✕</T></Pressable>
        </Row>
      ))}
      <Pressable onPress={() => onChange({ topics: [...topics, { name: '' }] })}><T style={{ color: G, fontWeight: '700', marginTop: 4 }}>+ נושא</T></Pressable>

      {asg.length > 0 && <T style={[st.label, { marginTop: 10 }]}>מטלות (ייכנסו כמשימות)</T>}
      {asg.map((a, i) => (
        <Row key={i} style={{ gap: 6, alignItems: 'center', marginTop: 4 }}>
          <Field value={a.title} onChangeText={(v) => onChange({ assignments: asg.map((x, j) => (j === i ? { ...x, title: v } : x)) })} style={{ flex: 1 }} />
          <Field value={toDM(a.date) || (a as any)._raw || ''} onChangeText={(v) => onChange({ assignments: asg.map((x, j) => (j === i ? { ...x, date: fromDM(v), _raw: v } as any : x)) })} placeholder="יום/חודש/שנה" style={{ width: 118 }} />
          <Pressable onPress={() => onChange({ assignments: del(asg, i) })} hitSlop={8} accessibilityLabel="מחק מטלה"><T style={{ color: colors.muted, fontSize: 16 }}>✕</T></Pressable>
        </Row>
      ))}
    </Card>
  );
}

const KIND: Record<AcadDay['kind'], { l: string; bg: string; fg: string }> = {
  off: { l: 'אין לימודים', bg: '#FDECEA', fg: '#9B1C1C' },
  short: { l: 'יום מקוצר', bg: '#FFF4D6', fg: '#7A5200' },
  makeup: { l: 'השלמה', bg: '#E8EEFB', fg: '#1D4F9E' },
  exams: { l: 'בחינות', bg: '#E3F3EC', fg: '#0F5E48' },
  mark: { l: 'אבן דרך', bg: '#EFECE5', fg: '#141418' },
};
const dm = (k: string) => `${k.slice(8, 10)}/${k.slice(5, 7)}`;
const range = (d: { date: string; to?: string }) => `\u2066${dm(d.date)}${d.to && d.to !== d.date ? `–${dm(d.to)}` : ''}\u2069`;

function AcademicReview({ a, file, onChange, onCancel, onSave }: { a: Academic; file?: string; onChange: (a: Academic) => void; onCancel: () => void; onSave: () => void }) {
  const { today } = useStore();
  const mine = a.days.filter((d) => d.track === 'all' || d.track === a.track);
  const count = (k: AcadDay['kind']) => mine.filter((d) => d.kind === k).length;
  const now = academicNow(a, today);
  const [all, setAll] = useState(false);
  const upcoming = mine.filter((d) => (d.to ?? d.date) >= today);
  const shown = all ? upcoming : upcoming.slice(0, 10);
  const setTrack = (t: Track) => onChange({ ...a, track: t });
  return (
    <>
      <Card>
        <T style={st.h2}>{file ? `זיהיתי לוח זמנים אקדמי${a.year ? ` ${a.year}` : ''}` : 'לוח זמנים אקדמי'}</T>
        <T style={st.muted}>זה לא סילבוס של קורס, אלא הלו״ז של כל השנה. מה מצאתי:</T>
        <Row style={{ gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
          <View style={pill('#E3F3EC')}><T style={{ fontSize: 12, color: '#0F5E48', fontWeight: '700' }}>✓ {a.semesters.length} סמסטרים</T></View>
          {(['off', 'short', 'makeup'] as const).map((k) => count(k) ? <View key={k} style={pill(KIND[k].bg)}><T style={{ fontSize: 12, color: KIND[k].fg, fontWeight: '700' }}>{count(k)} × {KIND[k].l}</T></View> : null)}
        </Row>
        {a.special && (
          <>
            <T style={[st.label, { marginTop: 10 }]}>באיזה מסלול אתה? (יש תאריכים שונים)</T>
            <Row style={{ gap: 6, flexWrap: 'wrap' }}>
              <Chip label="שאר החוגים" active={a.track === 'rest'} color={G} onPress={() => setTrack('rest')} />
              <Chip label={a.special.length > 34 ? a.special.slice(0, 34) + '…' : a.special} active={a.track === 'special'} color={G} onPress={() => setTrack('special')} />
            </Row>
          </>
        )}
        {now && 'week' in now && <T style={{ marginTop: 8, fontWeight: '700', color: G }}>היום: סמסטר {now.semester}׳, שבוע {now.week ?? '–'} מתוך {now.teachWeeks}. הבחינות מתחילות בעוד {now.daysToExams} ימים.</T>}
      </Card>
      {a.semesters.map((s) => {
        const end = s.end[a.track] ?? s.end.rest;
        const ex = s.examsStart[a.track] ?? s.examsStart.rest;
        const teach = s.weeks.filter((w) => w.n > 0 && (!end || w.start <= end)).length;
        const lastWeek = s.weeks[s.weeks.length - 1];
        return (
          <Card key={s.name}>
            <T style={st.h2}>סמסטר {s.name}׳</T>
            <Row style={{ justifyContent: 'space-between', marginTop: 4 }}><T style={st.muted}>פתיחה</T><T style={{ fontWeight: '700' }}>{toDM(s.start)}</T></Row>
            {end && <Row style={{ justifyContent: 'space-between' }}><T style={st.muted}>סיום לימודים (כולל השלמות)</T><T style={{ fontWeight: '700' }}>{toDM(end)}</T></Row>}
            {ex && <Row style={{ justifyContent: 'space-between' }}><T style={st.muted}>תחילת בחינות</T><T style={{ fontWeight: '700' }}>{toDM(ex)}</T></Row>}
            {lastWeek && <Row style={{ justifyContent: 'space-between' }}><T style={st.muted}>סוף תקופת הבחינות</T><T style={{ fontWeight: '700' }}>{toDM(lastWeek.end)}</T></Row>}
            <T style={[st.muted, { marginTop: 4 }]}>{teach} שבועות לימוד{s.weeks.some((w) => w.n === 0) ? ', כולל שבועות מיוחדים סביב החגים' : ''}.</T>
          </Card>
        );
      })}
      <Card>
        <T style={st.h2}>ימים מיוחדים קרובים</T>
        {shown.map((d, i) => (
          <Row key={d.date + d.kind + i} style={{ gap: 8, paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: colors.soft, alignItems: 'center' }}>
            <T style={{ fontSize: 12, fontWeight: '700', minWidth: 74 }}>{range(d)}</T>
            <View style={pill(KIND[d.kind].bg)}><T style={{ fontSize: 11, color: KIND[d.kind].fg, fontWeight: '700' }}>{d.kind === 'short' && d.until ? `עד ${d.until}` : KIND[d.kind].l}</T></View>
            <T style={{ flex: 1, fontSize: 13 }} numberOfLines={2}>{d.label}</T>
            <Pressable hitSlop={8} accessibilityLabel="הסר" onPress={() => onChange({ ...a, days: a.days.filter((x) => x !== d) })}><T style={{ color: colors.muted }}>✕</T></Pressable>
          </Row>
        ))}
        {upcoming.length > 10 && <Pressable onPress={() => setAll(!all)}><T style={{ color: G, fontWeight: '700', marginTop: 4 }}>{all ? 'הצג פחות' : `הצג את כל ה-${upcoming.length}`}</T></Pressable>}
      </Card>
      <Btn label="שמור לתכלית" onPress={onSave} />
      <Btn label="ביטול" dark={false} onPress={onCancel} />
    </>
  );
}

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const hhmm = (h?: number, m?: number) => (h === undefined ? '' : `${String(h).padStart(2, '0')}:${String(m ?? 0).padStart(2, '0')}`);
const howLong = (m?: number) => {
  if (!m) return '';
  const h = Math.floor(m / 60), r = m % 60;
  const hs = h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : h ? `${h} שעות` : '';
  const rs = r === 15 ? 'רבע' : r === 30 ? 'חצי' : r === 45 ? '45 דק׳' : r ? `${r} דק׳` : '';
  return h && rs ? `${hs} ו${rs}` : hs || rs;
};

function ExamPlanReview({ rows, onChange, onCancel, onSave }: { rows: (SheetExam & { on: boolean })[]; onChange: (r: (SheetExam & { on: boolean })[]) => void; onCancel: () => void; onSave: () => void }) {
  const sorted = [...rows].sort((a, b) => a.date.localeCompare(b.date));
  const exams = rows.filter((r) => r.kind === 'exam').length;
  return (
    <>
      <Card>
        <T style={st.h2}>לוח הבחינות שלך</T>
        <T style={st.muted}>{exams} מבחנים{rows.length > exams ? ` ו-${rows.length - exams === 1 ? 'עבודה להגשה' : `${rows.length - exams} עבודות להגשה`}` : ''}. מה שלא צריך, אפשר להוריד את הסימון.</T>
      </Card>
      {sorted.map((r) => {
        const d = new Date(r.date + 'T12:00:00');
        return (
          <Pressable key={r.course + r.date + r.moedN} onPress={() => onChange(rows.map((x) => (x === r ? { ...x, on: !x.on } : x)))} accessibilityRole="checkbox" accessibilityState={{ checked: r.on }}>
            <Card style={{ opacity: r.on ? 1 : 0.45 }}>
              <Row style={{ justifyContent: 'space-between', gap: 8 }}>
                <T style={[st.h2, { flex: 1 }]} numberOfLines={2}>{r.course}</T>
                <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: G, backgroundColor: r.on ? G : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{r.on && <T style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>✓</T>}</View>
              </Row>
              <T style={{ fontWeight: '700', marginTop: 2 }}>
                {r.kind === 'paper' ? 'הגשת עבודה' : r.moedN > 1 ? `מועד ${r.moedN === 2 ? 'ב׳' : 'ג׳'}` : 'מועד א׳'} · יום {DAYS[d.getDay()]} {toDM(r.date).slice(0, 5)}{r.kind === 'exam' && r.hour !== undefined ? ` · ${hhmm(r.hour, r.minute)}` : ''}
              </T>
              {r.kind === 'exam' && <T style={st.muted}>{[howLong(r.minutes), shortType(r.type), r.room].filter(Boolean).join(' · ')}</T>}
            </Card>
          </Pressable>
        );
      })}
      <Btn label="הכנס ללוח שלי" onPress={onSave} />
      <Btn label="ביטול" dark={false} onPress={onCancel} />
    </>
  );
}
