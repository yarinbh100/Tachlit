/**
 * Exam plan from a spreadsheet (Excel / CSV), like the personal exam plan the college's student portal exports.
 * Finds the header row by its titles, so column order does not matter.
 */
import * as XLSX from 'xlsx';

export type SheetExam = {
  course: string;
  code?: string;
  lecturer?: string;
  semester?: string;
  moed: 'a' | 'b';
  moedN: number;
  date: string;
  hour?: number;
  minute?: number;
  minutes?: number;
  kind: 'exam' | 'paper';
  type?: string;
  room?: string;
};

const COLS: Record<string, RegExp> = {
  course: /^(שם\s*ה?קורס|שם\s*ה?מקצוע|קורס|מקצוע|course(\s*name)?)$/i,
  code: /^(קוד\s*ה?קורס|מספר\s*ה?קורס|קוד|course\s*(code|id))$/i,
  lecturer: /^(שם\s*ה?מרצה|מרצה|lecturer)$/i,
  semester: /^(סמסטר|semester)$/i,
  moed: /^(מועד|moed|sitting)$/i,
  date: /^(תאריך(\s*(ה?בחינה|ה?מבחן))?|date)$/i,
  time: /^(שעת\s*התחלה|שעה|שעת\s*ה?בחינה|time|start)$/i,
  dur: /^(משך(\s*ה?בחינה)?|duration)$/i,
  type: /^(סוג\s*(מקצוע|בחינה|ה?מבחן)?|type)$/i,
  room: /^(חדר(\s*בחינה)?|כיתה|מיקום|room)$/i,
};

/** Excel serial day (1900 system) to YYYY-MM-DD, without time zone drift. */
function serialToKey(n: number) {
  const ms = Math.round((Math.floor(n) - 25569) * 86400000);
  return new Date(ms).toISOString().slice(0, 10);
}
function toKey(v: unknown): string | undefined {
  if (typeof v === 'number' && v > 20000 && v < 80000) return serialToKey(v);
  if (v instanceof Date && !isNaN(+v)) return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d{1,2})[./\-](\d{1,2})[./\-](\d{2,4})/);
    if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
    if (/^\d{4}-\d{2}-\d{2}/.test(v.trim())) return v.trim().slice(0, 10);
  }
}
/** Minutes from a time cell: Excel fraction of a day, "17:00", or "2:15". */
function toMinutes(v: unknown): number | undefined {
  if (typeof v === 'number') return v < 1 ? Math.round(v * 1440) : v <= 24 ? Math.round(v * 60) : Math.round(v);
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d{1,2}):(\d{2})/);
    if (m) return +m[1] * 60 + +m[2];
    const n = parseFloat(v);
    if (!isNaN(n)) return n <= 6 ? Math.round(n * 60) : Math.round(n);
  }
}

export function readSheetRows(buf: ArrayBuffer | Uint8Array): unknown[][] {
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });
  const rows: unknown[][] = [];
  for (const name of wb.SheetNames) rows.push(...XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: '' }));
  return rows;
}

export function parseExamRows(rows: unknown[][]): SheetExam[] | undefined {
  const norm = (c: unknown) => String(c ?? '').replace(/\s+/g, ' ').trim();
  const hi = rows.findIndex((r) => {
    const cells = r.map(norm);
    return cells.some((c) => COLS.course.test(c)) && cells.some((c) => COLS.date.test(c));
  });
  if (hi < 0) return;
  const head = rows[hi].map(norm);
  const col = (k: string) => head.findIndex((c) => COLS[k].test(c));
  const ix = Object.fromEntries(Object.keys(COLS).map((k) => [k, col(k)])) as Record<string, number>;
  const out: SheetExam[] = [];
  for (const r of rows.slice(hi + 1)) {
    const course = norm(r[ix.course]);
    const date = toKey(r[ix.date]);
    if (!course || !date) continue;
    const type = ix.type >= 0 ? norm(r[ix.type]) : '';
    const kind: SheetExam['kind'] = /^(עבודה|עבודה\s*מסכמת|הגשה|פרויקט|paper|project)/i.test(type) ? 'paper' : 'exam';
    const t = ix.time >= 0 ? toMinutes(r[ix.time]) : undefined;
    const dur = ix.dur >= 0 ? toMinutes(r[ix.dur]) : undefined;
    const moedRaw = ix.moed >= 0 ? norm(r[ix.moed]) : '1';
    const moedN = /ב|2|b/i.test(moedRaw) ? 2 : /ג|3|c/i.test(moedRaw) ? 3 : 1;
    const room = ix.room >= 0 ? norm(r[ix.room]) : '';
    out.push({
      course,
      code: ix.code >= 0 ? norm(r[ix.code]) || undefined : undefined,
      lecturer: ix.lecturer >= 0 ? norm(r[ix.lecturer]) || undefined : undefined,
      semester: ix.semester >= 0 ? norm(r[ix.semester]) || undefined : undefined,
      moed: moedN === 1 ? 'a' : 'b',
      moedN,
      date,
      hour: t !== undefined ? Math.floor(t / 60) : undefined,
      minute: t !== undefined ? t % 60 : undefined,
      minutes: dur && dur > 0 ? dur : undefined,
      kind,
      type: type.replace(/^בחינה\s*-\s*/, '') || undefined,
      room: room && !/טרם\s*נקבע/.test(room) ? room : undefined,
    });
  }
  return out.length ? out : undefined;
}

/** Plain-language exam type: "בחינה אמריקאית פרונטלית בקמפוס" → "אמריקאית, בקמפוס". */
export function shortType(t?: string) {
  if (!t) return '';
  const parts: string[] = [];
  if (/אמריקאית/.test(t)) parts.push('אמריקאית');
  else if (/משולבת/.test(t)) parts.push('משולבת');
  else if (/פתוחה/.test(t)) parts.push('פתוחה');
  if (/בלינק|מקוון|zoom|מצלמה/i.test(t)) parts.push('מהבית, במצלמה');
  else if (/פרונטלית|בקמפוס/.test(t)) parts.push('בקמפוס');
  return parts.join(', ') || t;
}
