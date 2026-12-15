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
