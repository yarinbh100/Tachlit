import { habitWeek } from '../store/logic';
import type { Habit } from '../store/types';

const daysWord = (n: number) => (n === 1 ? 'יום אחד' : n === 2 ? 'יומיים' : `${n} ימים`);

/** What a habit reminder says: where you stand today, or this week for a few-times-a-week habit. */
export function habitBody(h: Habit, day: string) {
  const lead = h.anchor ? `${h.anchor} · ` : '';
  if (h.perWeek) {
    const done = habitWeek(h, day);
    const left = 7 - new Date(day + 'T12:00:00').getDay(); // days left in the week (Sun–Sat), today included
    const need = h.perWeek - done;
    const where = done === 0 ? `עוד לא סימנת השבוע (0 מתוך ${h.perWeek})` : `השבוע: ${done} מתוך ${h.perWeek}`;
    const tail =
      need === left ? (left === 1 ? 'השבוע נגמר היום, וחסרה עוד פעם אחת ליעד' : 'כדי להגיע ליעד צריך גם היום')
      : left === 1 ? 'השבוע נגמר היום'
      : `נשארו ${daysWord(left)} עד סוף השבוע, כולל היום`;
    return `${lead}${where}. ${tail}`;
  }
  const got = h.log[day] ?? 0;
  if (h.target > 1) {
    const unit = h.unit ? ` ${h.unit}` : '';
    return `${lead}${got === 0 ? 'עוד לא סימנת היום' : 'היום עד עכשיו'}: ${got} מתוך ${h.target}${unit}`;
  }
  return `${lead}עוד לא סימנת היום`;
}
