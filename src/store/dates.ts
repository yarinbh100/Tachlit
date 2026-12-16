// Dates are stored as local YYYY-MM-DD strings so a task belongs to a calendar day, not an instant.
export function dayKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export const hebrewDayLetters = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];

/** Sunday-first week containing the given day (Israeli week). */
export function weekOf(key: string): string[] {
  const d = fromKey(key);
  const sunday = addDays(key, -d.getDay());
  return Array.from({ length: 7 }, (_, i) => addDays(sunday, i));
}

export function formatDM(key: string): string {
  const d = fromKey(key);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Hebrew month names for "5 בינואר", "ב-28 לפברואר". */
export const HE_MONTHS = 'ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר';
const MONTH_IDX: Record<string, number> = { ינואר: 1, פברואר: 2, מרץ: 3, מרס: 3, אפריל: 4, מאי: 5, יוני: 6, יולי: 7, אוגוסט: 8, ספטמבר: 9, אוקטובר: 10, נובמבר: 11, דצמבר: 12 };

/** Day + month name to a key, on its next occurrence from today. */
export function monthDayKey(day: number, monthName: string, today: string): string | undefined {
  const month = MONTH_IDX[monthName];
  if (!month || day < 1 || day > 31) return undefined;
  const t = fromKey(today);
  let y = t.getFullYear();
  if (month < t.getMonth() + 1 || (month === t.getMonth() + 1 && day < t.getDate())) y += 1;
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
