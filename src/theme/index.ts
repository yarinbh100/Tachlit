export const colors = {
  bg: '#fbfaf7',
  card: '#ffffff',
  ink: '#15151a',
  muted: '#8a8790',
  line: '#e5e1d8',
  done: '#4fd18b',
  heat: '#E07A2E',
};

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
