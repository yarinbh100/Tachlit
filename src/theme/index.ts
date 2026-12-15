export const colors = {
  bg: '#F5F3EE',
  card: '#ffffff',
  ink: '#141418',
  muted: '#86838C',
  line: '#E6E2D9',
  done: '#34C77B',
  heat: '#E8743B',
  soft: '#EFECE5',
};

/** Soft card elevation, same on web and native. */
export const shadow = {
  shadowColor: '#2a2118',
  shadowOpacity: 0.07,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
} as const;

/** Sunset palette (landscape 4: sunset over the sea), by hour of day. */
export function skyFor(hour: number): [string, string, string] {
  if (hour < 5) return ['#0F1630', '#1C2650', '#2C2F5E'];
  if (hour < 8) return ['#F7B267', '#F4845F', '#7C6FB0'];
  if (hour < 16) return ['#8EC5FC', '#B8DCF7', '#F3E7C9'];
  if (hour < 20) return ['#FF9A62', '#F25F5C', '#6C4F9C'];
  return ['#2B2457', '#4A3A7A', '#1B1D3A'];
}

export type World = 'work' | 'personal' | 'study' | 'dev';

export const worlds: Record<World, { label: string; color: string }> = {
  work: { label: 'עבודה', color: '#2F6FDB' },
  personal: { label: 'אישי', color: '#E07A2E' },
  study: { label: 'לימודים', color: '#1E9C7A' },
  dev: { label: 'פיתוח אישי', color: '#7A55C8' },
};

export const habitColor = '#27ae60';

export type Priority = 0 | 1 | 2;
export const priorities: { value: Priority; label: string }[] = [
  { value: 0, label: 'נמוך' },
  { value: 1, label: 'גבוה' },
  { value: 2, label: 'גבוה מאוד' },
];
