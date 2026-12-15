/**
 * Holidays by religion, computed on the device from the calendars the engine knows
 * (Hebrew and Umm al-Qura), so no list goes stale. Christian dates use the Easter computus.
 */
export const RELIGIONS = [
  { key: 'jewish', label: 'יהודי' },
  { key: 'muslim', label: 'מוסלמי' },
  { key: 'christian', label: 'נוצרי' },
  { key: 'druze', label: 'דרוזי' },
] as const;

type H = { name: string; rel: string; off?: boolean };

const JEWISH: Record<string, H> = {
  'Tishri-1': { name: 'ראש השנה', rel: 'jewish', off: true },
  'Tishri-2': { name: 'ראש השנה', rel: 'jewish', off: true },
  'Tishri-10': { name: 'יום כיפור', rel: 'jewish', off: true },
  'Tishri-15': { name: 'סוכות', rel: 'jewish', off: true },
  'Tishri-22': { name: 'שמחת תורה', rel: 'jewish', off: true },
  'Kislev-25': { name: 'חנוכה', rel: 'jewish' },
  'Shevat-15': { name: 'ט״ו בשבט', rel: 'jewish' },
  'Adar-14': { name: 'פורים', rel: 'jewish' },
  'Adar II-14': { name: 'פורים', rel: 'jewish' },
  'Nisan-15': { name: 'פסח', rel: 'jewish', off: true },
  'Nisan-21': { name: 'שביעי של פסח', rel: 'jewish', off: true },
  'Nisan-27': { name: 'יום השואה', rel: 'jewish' },
  'Iyar-4': { name: 'יום הזיכרון', rel: 'jewish' },
  'Iyar-5': { name: 'יום העצמאות', rel: 'jewish', off: true },
  'Iyar-18': { name: 'ל״ג בעומר', rel: 'jewish' },
  'Sivan-6': { name: 'שבועות', rel: 'jewish', off: true },
  'Av-9': { name: 'תשעה באב', rel: 'jewish' },
};

const ISLAMIC: Record<string, H> = {
  '1-1': { name: 'ראש השנה ההג׳רית', rel: 'muslim' },
  '3-12': { name: 'מולד הנביא', rel: 'muslim' },
  '9-1': { name: 'תחילת הרמדאן', rel: 'muslim' },
  '10-1': { name: 'עיד אל-פיטר', rel: 'muslim', off: true },
  '12-10': { name: 'עיד אל-אדחא', rel: 'muslim', off: true },
};

function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day, 12);
}

const fmtCache: Record<string, Intl.DateTimeFormat | null> = {};
function fmt(loc: string, opt: Intl.DateTimeFormatOptions) {
  if (!(loc in fmtCache)) {
    try { fmtCache[loc] = new Intl.DateTimeFormat(loc, opt); } catch { fmtCache[loc] = null; }
  }
  return fmtCache[loc];
}

function partsOf(f: Intl.DateTimeFormat | null, d: Date) {
  if (!f) return undefined;
  const p = f.formatToParts(d);
  return { month: p.find((x) => x.type === 'month')?.value ?? '', day: p.find((x) => x.type === 'day')?.value ?? '' };
}

/** Holidays on a given day for the chosen religions. */
export function holidaysOn(key: string, religions: string[] = ['jewish']): H[] {
  const d = new Date(key + 'T12:00:00');
  const out: H[] = [];
  if (religions.includes('jewish')) {
    const p = partsOf(fmt('en-u-ca-hebrew', { month: 'long', day: 'numeric' }), d);
    const h = p && JEWISH[`${p.month}-${p.day}`];
    if (h) out.push(h);
  }
  if (religions.includes('muslim') || religions.includes('druze')) {
    const p = partsOf(fmt('en-u-ca-islamic-umalqura', { month: 'numeric', day: 'numeric' }), d);
    const h = p && ISLAMIC[`${p.month}-${p.day}`];
    if (h && (religions.includes('muslim') || h.name === 'עיד אל-אדחא')) out.push({ ...h, rel: religions.includes('muslim') ? 'muslim' : 'druze' });
  }
  if (religions.includes('druze') && d.getMonth() === 3 && d.getDate() === 25) out.push({ name: 'זיארת נבי שועייב', rel: 'druze', off: true });
  if (religions.includes('christian')) {
    const m = d.getMonth() + 1, day = d.getDate();
    if (m === 12 && day === 25) out.push({ name: 'חג המולד', rel: 'christian', off: true });
    if (m === 1 && day === 1) out.push({ name: 'השנה האזרחית החדשה', rel: 'christian' });
    if (m === 1 && day === 7) out.push({ name: 'חג המולד האורתודוקסי', rel: 'christian', off: true });
    const e = easter(d.getFullYear());
    const diff = Math.round((d.getTime() - e.getTime()) / 864e5);
    if (diff === 0) out.push({ name: 'פסחא', rel: 'christian', off: true });
    if (diff === -2) out.push({ name: 'יום שישי הטוב', rel: 'christian', off: true });
  }
  return out;
}
