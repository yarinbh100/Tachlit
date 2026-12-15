/**
 * Rule-based syllabus reader (free, on the device). Pulls out course name, credits, exams with dates
 * and weights, graded work, and the topic list from the text of a Hebrew (or English) syllabus or exam table.
 * The result is shown for review before anything is saved.
 */
import type { Imported } from './logic';

type ICourse = Imported['courses'][number];

const EXAM = /(מבחן|בחינה|בחינת|exam|final)/i;
const QUIZ = /(בוחן|בחנים|quiz)/i;
const WORK = /(עבוד|תרגיל|מטל|הגש|פרויקט|פרוייקט|רפרט|השתתפות|נוכחות|דו["״']?ח|assignment|homework|project)/i;
const MOED_B = /(מועד\s*ב|מועד\s*ב['׳]|מועד שני|moed\s*b)/i;
const TOPIC_HEAD = /(נושאי\s*ה?קורס|תוכנית\s*ה?קורס|תכנית\s*ה?קורס|תוכן\s*ה?קורס|מבנה\s*ה?קורס|פירוט\s*ה?נושאים|נושאי\s*ה?לימוד|נושאים|מערך\s*שיעורים|לוח\s*שיעורים|course\s*(outline|content|schedule)|topics)/i;
const END_HEAD = /(הרכב\s*ה?ציון|מרכיבי\s*ה?ציון|דרישות|חובות\s*ה?סטודנט|ביבליוגרפיה|רשימת\s*קריאה|קריאת\s*חובה|ספרות|מקורות|grading|requirements|bibliography|reading)/i;
const NOISE = /^(סילבוס|syllabus|מרצה|מתרגל|שעות\s*קבלה|דוא["״]?ל|טלפון|סמסטר|שנה"?ל|שנת\s*הלימודים|אתר\s*ה?קורס|מטרות|תיאור)/i;

export type ParseResult = { data: Imported; found: string[]; missing: string[] };

/** Academic year guess for dates written without a year: Sep-Dec belong to the year it starts, Jan-Aug to the next. */
function fullDate(d: number, m: number, y: number | undefined, today: string): string | undefined {
  if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12)) return;
  let year = y;
  if (year === undefined) {
    const [ty, tm] = today.split('-').map(Number);
    const startYear = tm >= 8 ? ty : ty - 1;
    year = m >= 8 ? startYear : startYear + 1;
  } else if (year < 100) year += 2000;
  if (year < 2000 || year > 2100) return;
  return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const DATE_RE = /(?<!\d)(\d{1,2})[./\-](\d{1,2})(?:[./\-](\d{2,4}))?(?!\d)/g;

function datesIn(line: string, today: string): string[] {
  const out: string[] = [];
  for (const m of line.matchAll(DATE_RE)) {
    const k = fullDate(+m[1], +m[2], m[3] ? +m[3] : undefined, today);
    if (k) out.push(k);
  }
  return out;
}

function percentIn(line: string): number | undefined {
  const m = line.match(/(\d{1,3}(?:\.\d+)?)\s*%/) ?? line.match(/%\s*(\d{1,3}(?:\.\d+)?)/);
  if (!m) return;
  const v = parseFloat(m[1]);
  return v > 0 && v <= 100 ? Math.round(v) : undefined;
}

const clean = (s: string) => s
  .replace(DATE_RE, ' ')
  .replace(/\d{1,3}(?:\.\d+)?\s*%|%\s*\d{1,3}/g, ' ')
  .replace(/\b\d{1,2}:\d{2}\b/g, ' ')
  .replace(/[|•·▪\-–—:]+/g, ' ')
  .replace(/\(\s*\)/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

function courseName(lines: string[]): string | undefined {
  for (const l of lines.slice(0, 40)) {
    const m = l.match(/(?:שם\s*ה?קורס|קורס|course(?:\s*name)?)\s*[:：\-–]\s*(.{2,60})/i);
    if (m) return clean(m[1]).replace(/\s*\(?\d{3,}[-\d]*\)?\s*$/, '').trim();
  }
  for (const l of lines.slice(0, 12)) {
    const t = clean(l.replace(/סילבוס|syllabus/gi, ''));
    if (t.length >= 3 && t.length <= 50 && !NOISE.test(l) && !/\d{3,}/.test(t) && !/(המרכז|מכללה|אוניברסיט|הפקולטה|החוג|בית\s*הספר)/.test(t)) return t;
  }
}

function credits(text: string): number | undefined {
  const m = text.match(/(\d+(?:\.\d+)?)\s*(?:נ["״']?ז|נק["״']?ז|נקודות\s*זכות|ש["״']?ס|שעות\s*סמסטריאליות|credits?)/i)
    ?? text.match(/(?:נ["״']?ז|נקודות\s*זכות|credits?)\s*[:\-]?\s*(\d+(?:\.\d+)?)/i);
  const v = m ? parseFloat(m[1]) : undefined;
  return v && v > 0 && v <= 12 ? v : undefined;
}

function topics(lines: string[]): { name: string; weight?: number }[] {
  let start = lines.findIndex((l) => TOPIC_HEAD.test(l) && l.length < 60);
  const out: string[] = [];
  const take = (l: string) => {
    const m = l.match(/^(?:שבוע|שיעור|מפגש|פרק|week|lesson|unit)?\s*\d{1,2}\s*[.):\-–]?\s*(.+)$/i) ?? l.match(/^[•\-*▪]\s*(.+)$/);
    if (!m) return false;
    const n = clean(m[1]).replace(/^(שבוע|שיעור|מפגש|פרק)\s*/, '');
    if (n.length < 3 || n.length > 70 || NOISE.test(n) || /^\d+$/.test(n)) return true;
    if (!out.some((x) => x === n)) out.push(n);
    return true;
  };
  if (start >= 0) {
    for (let i = start + 1; i < lines.length && out.length < 24; i++) {
      const l = lines[i];
      if (END_HEAD.test(l) && l.length < 50) break;
      if (!take(l)) {
        const n = clean(l);
        // Plain lines in a topic section count too, if short and not a heading of something else.
        if (n.length >= 4 && n.length <= 60 && !NOISE.test(n) && !EXAM.test(n) && percentIn(l) === undefined && out.length) out.push(n);
      }
    }
  } else {
    for (const l of lines) if (/^(?:שבוע|שיעור|מפגש|week|lesson)\s*\d{1,2}/i.test(l)) take(l);
  }
  const list = out.slice(0, 20);
  const w = list.length ? Math.max(1, Math.round(100 / list.length)) : 0;
  return list.map((name) => ({ name, weight: w }));
}

/** An exam table: many lines that each hold a course name and a date (no single course header). */
function examTable(lines: string[], today: string): ICourse[] | undefined {
  const rows = lines.filter((l) => datesIn(l, today).length && /[א-תa-z]{2,}/i.test(clean(l)));
  const looksTable = rows.length >= 3 && rows.filter((l) => /מועד|בחינ|מבחן|exam/i.test(l)).length >= Math.min(3, rows.length) - 1;
  if (!looksTable) return;
  const by = new Map<string, ICourse>();
  for (const l of rows) {
    const date = datesIn(l, today)[0];
    const name = clean(l.replace(/מועד\s*[אב]['׳]?|מועד\s*(ראשון|שני)|בחינ\S*|מבחן|סופי|אולם\s*\S+|חדר\s*\S+|exam|final/gi, '')).replace(/\s*\d{3,}[-\d]*/g, '').trim();
    if (name.length < 2 || name.length > 60 || /סמסטר|שבוע|השלמ|החוגים|לימודים|הקמפוס|יום\s+(ראשון|שני|שלישי|רביעי|חמישי|שישי)|^MBA/.test(name)) continue;
    const c = by.get(name) ?? { name, exams: [] };
    c.exams!.push({ date, moed: MOED_B.test(l) || c.exams!.length ? 'b' : 'a' });
    by.set(name, c);
  }
  return by.size >= 2 ? [...by.values()] : undefined;
}

export function parseSyllabus(raw: string, today: string): ParseResult {
  const lines = raw.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const text = lines.join('\n');
  const hasHeader = lines.slice(0, 40).some((l) => /(שם\s*ה?קורס|course\s*name)\s*[:\-–]/i.test(l)) || lines.some((l) => TOPIC_HEAD.test(l) && l.length < 60);
  const table = hasHeader ? undefined : examTable(lines, today);
  if (table) return { data: { courses: table }, found: [`לוח מבחנים: ${table.length} קורסים`], missing: [] };

  const c: ICourse = { name: courseName(lines) ?? '', exams: [], topics: [], assignments: [] };
  const cr = credits(text);
  if (cr) c.credits = cr;

  let examWeight: number | undefined;
  const workWeights: { title: string; weight: number }[] = [];
  for (const l of lines) {
    const pct = percentIn(l);
    const ds = datesIn(l, today);
    const isExam = EXAM.test(l) && !QUIZ.test(l);
    if (pct !== undefined && !ds.length) {
      if (isExam) examWeight = examWeight === undefined ? pct : Math.max(examWeight, pct);
      else if (WORK.test(l) || QUIZ.test(l)) { const t = clean(l); if (t.length >= 2 && t.length <= 50) workWeights.push({ title: t, weight: pct }); }
    }
    if (ds.length) {
      if (isExam || /מועד\s*[אב]/.test(l)) {
        ds.forEach((d, i) => {
          const moed: 'a' | 'b' = MOED_B.test(l) || i > 0 ? 'b' : 'a';
          if (!c.exams!.some((e) => e.moed === moed)) c.exams!.push({ date: d, moed, weight: pct });
        });
      } else if (WORK.test(l) || QUIZ.test(l)) {
        const t = clean(l) || 'מטלה';
        c.assignments!.push({ title: t.slice(0, 50), date: ds[0], weight: pct });
      }
    }
  }
  if (examWeight !== undefined) c.exams = c.exams!.map((e) => ({ ...e, weight: e.weight ?? examWeight }));
  if (!c.exams!.length && examWeight !== undefined) c.exams!.push({ date: '', moed: 'a', weight: examWeight });
  for (const w of workWeights) {
    const a = c.assignments!.find((x) => x.title.includes(w.title) || w.title.includes(x.title));
    if (a) a.weight = a.weight ?? w.weight;
  }
  c.topics = topics(lines);

  const found: string[] = [];
  const missing: string[] = [];
  (c.name ? found : missing).push(c.name ? `קורס: ${c.name}` : 'שם הקורס');
  if (c.credits) found.push(`${c.credits} נ״ז`);
  const dated = c.exams!.filter((e) => e.date);
  if (dated.length) found.push(`${dated.length} מועדי מבחן`); else missing.push('תאריך מבחן');
  if (examWeight !== undefined) found.push(`מבחן ${examWeight}%`); else missing.push('משקל המבחן');
  if (c.topics!.length) found.push(`${c.topics!.length} נושאים`); else missing.push('נושאים');
  if (c.assignments!.length) found.push(`${c.assignments!.length} מטלות עם תאריך`);
  if (workWeights.length) found.push(`${workWeights.length} רכיבי ציון נוספים`);
  return { data: { courses: [c] }, found, missing };
}
