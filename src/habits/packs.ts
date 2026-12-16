import { freqLabel } from '../store/logic';
import type { Habit } from '../store/types';

export type PackHabit = Omit<Habit, 'id' | 'log' | 'createdAt'>;
export type Pack = { key: string; title: string; sub: string; color: string; habits: PackHabit[] };

/** Ready-made starter sets for an empty habits page. */
export const packs: Pack[] = [
  {
    key: 'morning', title: 'בוקר טוב', sub: '3 הרגלים · כ־10 דקות', color: '#1E8A4C',
    habits: [
      { name: 'כוס מים', target: 1, part: 'morning', anchor: 'כשקמים' },
      { name: 'ויטמינים', target: 1, part: 'morning', anchor: 'אחרי הקפה' },
      { name: '5 דקות לתכנן את היום', target: 1, part: 'morning' },
    ],
  },
  {
    key: 'exams', title: 'תקופת מבחנים', sub: '3 הרגלים · 5 ימים בשבוע', color: '#C4561F',
    habits: [
      { name: 'שעה ללמוד', target: 1, perWeek: 5, part: 'noon' },
      { name: 'הפסקה כל 50 דקות', target: 3, unit: 'הפסקות', part: 'any' },
      { name: 'לישון עד 00:00', target: 1, part: 'evening', remindAt: 23 },
    ],
  },
  {
    key: 'body', title: 'גוף', sub: '3 הרגלים', color: '#2F6FDB',
    habits: [
      { name: '8,000 צעדים', target: 1, part: 'noon' },
      { name: 'אימון', target: 1, perWeek: 3, part: 'evening', anchor: 'אחרי העבודה' },
      { name: 'מים', target: 8, unit: 'כוסות', part: 'any' },
    ],
  },
  {
    key: 'evening', title: 'ערב רגוע', sub: '2 הרגלים · לפני השינה', color: '#141418',
    habits: [
      { name: 'טלפון לטעינה בסלון', target: 1, part: 'evening', anchor: 'לפני השינה' },
      { name: '20 דקות קריאה', target: 1, part: 'evening', anchor: 'במיטה' },
    ],
  },
];

/** Short line under a pack item: how often and when. */
export function packLine(h: PackHabit) {
  return [
    h.anchor ?? '',
    h.days?.length || h.perWeek ? freqLabel(h.perWeek, h.days) : '',
    h.target > 1 ? `${h.target} ${h.unit ?? 'ביום'}` : '',
    h.remindAt !== undefined ? `תזכורת ${String(h.remindAt).padStart(2, '0')}:00` : '',
  ].filter(Boolean).join(' · ');
}
