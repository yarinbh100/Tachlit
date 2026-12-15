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
  const { sd } = useStudy();
  const { dispatch, today } = useStore();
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

  const load = (text: string, name?: string) => {
    if (text.replace(/\s/g, '').length < 20) {
      setErr('לא מצאתי טקסט בקובץ. כנראה זה סריקה או תמונה. נסה את קובץ ה-PDF המקורי או קובץ Word.');
      return;
    }
    const r = parseSyllabus(text, today);
    setCourses(r.data.courses.map((c) => ({ ...c, exams: c.exams?.length ? c.exams : [{ date: '', moed: 'a' }] })));
    setFound(r.found); setMissing(r.missing); setFile(name); setErr(undefined);
  };
  const choose = async () => {
    setErr(undefined); setMsg(undefined);
    if (Platform.OS !== 'web') { setErr('העלאת קובץ זמינה באפליקציה מהמסך הבית (tachlit.pages.dev).'); return; }
    const f = await pickFile();
    if (!f) return;
    setBusy(true);
    try {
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
      {!courses && (
        <Card>
          <T style={st.h2}>העלה את הסילבוס</T>
          <T style={st.muted}>PDF, Word או טקסט. גם לוח מבחנים עובד. הקובץ נקרא בטלפון ולא נשלח לשום מקום.</T>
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

      {!courses && (
        <Pressable onPress={() => setAdvanced(!advanced)} style={{ paddingVertical: 6 }}>
          <T style={{ fontSize: 13, color: '#55525a', fontWeight: '700' }}>{advanced ? '▾' : '◂'} סילבוס סרוק או מסובך? דרך Claude</T>
        </Pressable>
      )}
      {!courses && advanced && (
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
