/**
 * Reader for an academic year calendar (לוח זמנים אקדמי): semesters, their weeks, days without classes,
 * short days, make-up days and exam periods, per track ("שאר החוגים" vs a named group of programs).
 * Built against the Peres Academic Center calendar for תשפ"ז, written to cope with the same layout elsewhere.
 */

export type Track = 'rest' | 'special';
export type AcadDay = { date: string; to?: string; kind: 'off' | 'short' | 'makeup' | 'exams' | 'mark'; label: string; until?: string; track: Track | 'all' };
export type Semester = { name: string; start: string; weeks: { n: number; start: string; end: string }[]; end: Partial<Record<Track, string>>; examsStart: Partial<Record<Track, string>> };
export type Academic = { year?: string; special?: string; semesters: Semester[]; days: AcadDay[]; nextYear?: string; track: Track; importedAt: number };

const D = /(?<!\d)(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?!\d)/g;
const iso = (d: string, m: string, y: string) => {
  const yy = y.length === 2 ? 2000 + +y : +y;
  if (+m < 1 || +m > 12 || +d < 1 || +d > 31) return '';
  return `${yy}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
};
const datesOf = (l: string) => [...l.matchAll(D)].map((m) => iso(m[1], m[2], m[3])).filter(Boolean);
const addDays = (k: string, n: number) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const span = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 864e5);

/** pdf.js splits Hebrew punctuation off words: תשפ " ז, א ' . Glue it back. */
export function normalizeHeb(t: string) {
  return t
    .replace(/([א-ת]) ?(["״]) ?([א-ת])/g, '$1"$3')
    .replace(/([א-ת]) (['׳])(?=[\s:,.)]|$)/gm, "$1'")
    .replace(/ ([,.:)])/g, '$1')
    .replace(/\( /g, '(')
    .replace(/[ \t]+/g, ' ');
}

export function looksAcademic(text: string) {
  const t = normalizeHeb(text);
  return /לוח\s*(זמנים\s*)?אקדמי|שנת\s*(ה)?לימודים|פתיחת\s*סמסטר/.test(t) && (t.match(/פתיחת\s*סמסטר/g)?.length ?? 0) >= 1 && /\n\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*-\s*\d{1,2}\/\d{1,2}\/\d{2,4}/.test('\n' + t);
}

const WD = '(?:ראשון|שני|שלישי|רביעי|חמישי|שישי|שבת)';
const stripWeekdays = (t: string) => t.replace(new RegExp(`(ימים|יום)\\s+${WD}(\\s*-\\s*(יום\\s+)?${WD})?\\s*-?`, 'g'), ' ');
const SPECIAL_HDR = /^(.{3,80}?)\s*בלבד\s*:?\s*$/;
const REST_HDR = /^(שאר\s*החוגים|כל\s*החוגים\s*למעט)/;
const ALL_HDR = /^כל\s*החוגים\s*:/;
const WEEK_ROW = /^(\d{1,2}\s+)?(\d{1,2}\/\d{1,2}\/?\d{2,4})\s*-\s*(\d{1,2}\/\d{1,2}\/\d{2,4})(\s+\d{1,2}|\s*\*)?$/;

function labelOf(rest: string) {
  const parts = rest.split(/\s+-\s+|,/).map((s) => s.trim()).filter(Boolean);
  const generic = /^(אין לימודים|הקמפוס סגור|יום שבתון|לימודים עד השעה.*|לימודים כרגיל|אין בחינות|\+.*|\.|-)$/;
  const keep = parts.filter((p) => !generic.test(p.replace(/[.\-]+$/, '').trim()));
  const raw = (keep[0] ?? parts[0] ?? '').replace(/[.\-]+$/, '').trim();
  return raw.replace(/\s*לימודים עד השעה.*$/, '').replace(/\s*(אין לימודים|הקמפוס סגור|אין בחינות|לימודים כרגיל)\s*\.?$/, '').replace(/\s*\+\s*סיום.*$/, '').trim();
}

export function parseAcademic(raw: string): Academic {
  const lines0 = normalizeHeb(raw).split(/\n/).map((l) => l.trim()).filter(Boolean);
  const lines: string[] = [];
  for (let l of lines0) {
    l = l.replace(/^(שבוע\s*השלמות\s*לפני\s*\S+|\*\s*אופן\s*הלמידה\s*בשבוע|השלמות\s*לפני\s*\S+\s*-\s*בזום)\s*/, '').trim();
    if (!l) continue;
    const prev = lines[lines.length - 1];
    const tail = l.match(/^(\d{1,2}:\d{2})\s+(.*)$/);
    if (prev && /עד\s*השעה$/.test(prev) && tail) { lines[lines.length - 1] = `${prev} ${tail[1]}`; if (tail[2]) lines.push(tail[2]); continue; }
    if (prev && /\d\/\d/.test(prev) && !/\d\/\d/.test(l) && l.length <= 14 && !/:$|^שאר|^כל|^בחינות|^תקופת|^עמוד|^\*$|^לימודים כרגיל/.test(l)) { lines[lines.length - 1] = `${prev} ${l}`; continue; }
    lines.push(l);
  }
  const out: Academic = { semesters: [], days: [], track: 'rest', importedAt: Date.now() };
  const y = raw.match(/תשפ\s*"?\s*[א-ת]|תש[א-ת]\s*"?\s*[א-ת]/);
  if (y) out.year = y[0].replace(/\s/g, '').replace(/^(...)(.)$/, '$1"$2');
  let sem: Semester | undefined;
  let block: 'end' | 'exams' | undefined;
  let track: Track | 'all' = 'all';
  let pendingDay: { date: string; to?: string } | undefined;

  const push = (d: AcadDay) => {
    if (!out.days.some((x) => x.date === d.date && x.kind === d.kind && x.track === d.track && x.label === d.label)) out.days.push(d);
  };
  const note = (dates: string[], rest: string) => {
    const text = rest.trim();
    const lbl = labelOf(text);
    const until = text.match(/עד\s*השעה\s*(\d{1,2}:\d{2})/)?.[1];
    const [date, to] = dates.length >= 2 ? [dates[0] < dates[1] ? dates[0] : dates[1], dates[0] < dates[1] ? dates[1] : dates[0]] : [dates[0], undefined];
    const shift = text.match(/^לימודי\s*(בוקר|ערב)\s*-\s*(.+)$/);
    if (/^\*/.test(lbl) && !/סגור|אין לימודים/.test(text)) return true;
    const offLbl = text.split(/\s+-\s+|,/).map((x) => x.trim().replace(/[.\-]+$/, '').trim()).find((x) => x && !/^השלמ|^\*|^אין לימודים|^הקמפוס סגור|^יום שבתון/.test(x));
    if (/אין\s*לימודים|הקמפוס\s*סגור|שבתון/.test(text) && offLbl) push({ date, to, kind: 'off', label: offLbl.replace(/\s*(אין לימודים|הקמפוס סגור)$/, ''), track });
    else if (/השלמ/.test(text)) push({ date, to, kind: 'makeup', label: shift ? `לימודי ${shift[1]}: ${labelOf(shift[2])}` : lbl || 'השלמות', track });
    else if (until) push({ date, to, kind: 'short', label: lbl || 'יום מקוצר', until, track });
    else if (/אין\s*בחינות/.test(text)) push({ date, to, kind: 'off', label: lbl || 'אין בחינות', track });
    else if (/בחינות/.test(text)) return true;
    else return false;
    return true;
  };

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^עמוד\s*\d+\s*מתוך/.test(l) || /^לוח\s*זמנים\s*אקדמי/.test(l)) continue;

    const open = l.match(/פתיחת\s*סמסטר\s*([א-ת]+'?)\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/);
    if (open) {
      const [d] = datesOf(l);
      sem = { name: open[1].replace("'", ''), start: d, weeks: [], end: {}, examsStart: {} };
      out.semesters.push(sem); block = undefined; track = 'all';
      continue;
    }
    if (/^המשך\s*סמסטר/.test(l)) { track = 'all'; block = undefined; continue; }
    if (/^סיום\s*לימודים/.test(l)) { block = 'end'; continue; }
    if (/^תחילת\s*בחינות/.test(l)) { block = 'exams'; continue; }
    const next = l.match(/תחילת\s*שנת\s*(ה)?לימודים.*?(\d{1,2}\/\d{1,2}\/\d{2,4})/);
    if (next) { out.nextYear = datesOf(l)[0]; continue; }
    if (/^שבוע\s*תאריכים|^הערות/.test(l)) { block = undefined; continue; }

    if (block && sem) {
      const d = datesOf(l)[0];
      if (d) {
        const key = block === 'end' ? 'end' : 'examsStart';
        if (/^שאר\s*החוגים/.test(l)) sem[key].rest = d;
        else { sem[key].special = d; out.special ??= l.split(/\s+-\s+/)[0].replace(/\s*,\s*/g, ', ').trim(); }
        continue;
      }
      block = undefined;
    }

    // A week row: "end - start N" (pdf.js) or "N start - end", possibly with a note glued before it.
    const wm = l.match(/(?:^|\s)(\d{1,2}\s+)?(\d{1,2}\/\d{1,2}\/?\d{2,4})\s*-\s*(\d{1,2}\/\d{1,2}\/\d{2,4})(?:\s+(\d{1,2}))?(?=\s|$)/);
    const wspan = wm ? Math.abs(span(datesOf(wm[2])[0] ?? '2000-01-01', datesOf(wm[3])[0] ?? '2000-01-01')) : 99;
    if (wm && sem && !/^(יום|ימים)\s/.test(l.slice(0, wm.index ?? 0).replace(/^\*\s*/, '').trim() || 'x') && (wm[1] || wm[4] || WEEK_ROW.test(l) || (wspan >= 4 && wspan <= 6) || !datesOf(wm[2]).length)) {
      const nRaw = parseInt(wm[4] ?? wm[1] ?? '', 10);
      const n = nRaw >= 1 && nRaw <= 20 ? nRaw : 0;
      const ds = datesOf(wm[2] + ' ' + wm[3]).sort();
      const prev = sem.weeks[sem.weeks.length - 1];
      let start = ds[0], end = ds[1];
      if (!start || !end || span(start, end) < 3 || span(start, end) > 7) {
        start = prev ? addDays(prev.start, 7) : (ds.find((x) => x) ?? sem.start);
        end = addDays(start, 5);
      }
      if (prev && span(prev.start, start) !== 7 && span(prev.start, addDays(prev.start, 7)) === 7 && Math.abs(span(prev.start, start)) > 14) { start = addDays(prev.start, 7); end = addDays(start, 5); }
      if (!sem.weeks.some((w) => w.start === start)) sem.weeks.push({ n, start, end });
      const before = l.slice(0, wm.index ?? 0).trim();
      const after = l.slice((wm.index ?? 0) + wm[0].length).trim();
      if (/^\*|\*$/.test(before) || /^\*/.test(after) || (lines[i + 1] ?? '') === '*') sem.weeks[sem.weeks.length - 1].n = n || 0;
      const bodyBefore = before.replace(/^\*\s*/, '');
      if (bodyBefore) {
        const bd = datesOf(bodyBefore);
        if (bd.length) note(bd, stripWeekdays(bodyBefore.replace(D, ' ')).replace(/^[\s,\-:]+/, ''));
      }
      if (after && !/^\*$/.test(after)) {
        const ad = datesOf(after);
        const lastNote = out.days[out.days.length - 1];
        const t = after.match(/^השעה\s*(\d{1,2}:\d{2})/);
        if (t) { /* hour continuing the line before, handled there */ }
        else if (ad.length) note(ad, stripWeekdays(after.replace(D, ' ')).replace(/^[\s,\-:]+/, ''));
        else if (pendingDay) { note([pendingDay.date], after); }
      }
      continue;
    }

    if (SPECIAL_HDR.test(l) && !/\d\/\d/.test(l)) { track = 'special'; if (!out.special) out.special = l.replace(/\s*בלבד.*$/, '').replace(/\s*,\s*/g, ', ').trim(); continue; }
    if (REST_HDR.test(l)) { track = 'rest'; continue; }
    if (ALL_HDR.test(l)) { track = 'all'; continue; }
    if (/^:?\s*MBA\s*:?$/.test(l)) continue;

    const ds = datesOf(l);
    if (ds.length) {
      let rest = stripWeekdays(l.replace(D, ' ')).replace(/^[\s,\-:]+/, '');
      if (/עד(\s*השעה)?$/.test(rest)) { const h = (lines[i + 1] ?? '').match(/(?:השעה\s*)?(\d{1,2}:\d{2})/); if (h) rest = rest.replace(/עד(\s*השעה)?$/, `עד השעה ${h[1]}`); }
      if (rest.replace(/[\s,\-:.]/g, '').length < 2) { pendingDay = { date: ds[0], to: ds[1] }; continue; }
      if (note(ds, rest)) { pendingDay = undefined; continue; }
      pendingDay = undefined;
      continue;
    }
    // A note that continues the line before ("לימודי ערב - השלמה ..."), or a lone "תקופת בחינות" / "בחינות".
    if (pendingDay && /^(לימודי\s*(בוקר|ערב)|השלמ|אין\s|הקמפוס)/.test(l)) { note([pendingDay.date, ...(pendingDay.to ? [pendingDay.to] : [])], l.replace(/^לימודי\s*(בוקר|ערב)\s*-\s*/, (m) => m.replace(/\s*-\s*$/, ' - '))); continue; }

  }
  // Exam period per semester from "תחילת בחינות" to the last week of the semester.
  for (const s of out.semesters) {
    const last = s.weeks[s.weeks.length - 1];
    for (const t of ['rest', 'special'] as Track[]) {
      const st = s.examsStart[t];
      if (st && last && last.end > st && !out.days.some((d) => d.kind === 'exams' && d.track === t && d.date === st)) push({ date: st, to: last.end, kind: 'exams', label: `תקופת בחינות סמסטר ${s.name}`, track: t });
    }
  }
  out.days.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

/** Items of the calendar that apply to my track on a day. */
export function academicOn(a: Academic | undefined, key: string): AcadDay[] {
  if (!a) return [];
  const marks: AcadDay[] = [];
  for (const s of a.semesters) {
    const end = s.end[a.track] ?? s.end.rest;
    const ex = s.examsStart[a.track] ?? s.examsStart.rest;
    if (s.start === key) marks.push({ date: key, kind: 'mark', label: `פתיחת סמסטר ${s.name}׳`, track: 'all' });
    if (end === key) marks.push({ date: key, kind: 'mark', label: `סיום לימודים סמסטר ${s.name}׳`, track: 'all' });
    if (ex === key) marks.push({ date: key, kind: 'mark', label: `תחילת בחינות סמסטר ${s.name}׳`, track: 'all' });
  }
  if (a.nextYear === key) marks.push({ date: key, kind: 'mark', label: 'פתיחת שנת הלימודים הבאה', track: 'all' });
  return [...marks, ...a.days.filter((d) => (d.track === 'all' || d.track === a.track) && d.kind !== 'exams' && key >= d.date && key <= (d.to ?? d.date))];
}

/** The semester that is running now, or the next one. With its dates for my track. */
export function currentSemester(a: Academic | undefined, today: string) {
  if (!a) return;
  const s = a.semesters.find((x) => today <= (x.weeks[x.weeks.length - 1]?.end ?? x.start)) ?? a.semesters[a.semesters.length - 1];
  if (!s) return;
  const end = s.end[a.track] ?? s.end.rest;
  const examsStart = s.examsStart[a.track] ?? s.examsStart.rest;
  const examsEnd = s.weeks[s.weeks.length - 1]?.end;
  return { name: s.name, start: s.start, end, examsStart, examsEnd };
}

/** Where I am in the year: semester, week, days to exams. */
export function academicNow(a: Academic | undefined, today: string) {
  if (!a) return;
  for (const s of a.semesters) {
    const end = s.end[a.track] ?? s.end.rest ?? s.weeks[s.weeks.length - 1]?.end;
    const examsStart = s.examsStart[a.track] ?? s.examsStart.rest;
    const lastWeek = s.weeks[s.weeks.length - 1]?.end ?? end;
    if (today < s.start || (lastWeek && today > lastWeek)) continue;
    const week = s.weeks.find((w) => today >= w.start && today <= addDays(w.start, 6));
    const teachWeeks = s.weeks.filter((w) => w.n > 0 && (!end || w.start <= end)).length;
    return { semester: s.name, week: week?.n || undefined, teachWeeks, end, examsStart, daysToExams: examsStart ? span(today, examsStart) : undefined, inExams: !!examsStart && today >= examsStart };
  }
  const nextSem = a.semesters.find((s) => s.start > today);
  if (nextSem) return { semester: nextSem.name, startsIn: span(today, nextSem.start), start: nextSem.start };
}
