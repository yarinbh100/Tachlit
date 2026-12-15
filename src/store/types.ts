import type { Priority, World } from '../theme';

export type Renewal = { id: string; name: string; due: string; kind: string; note?: string; remindDays: number; createdAt: number };

export type Task = {
  id: string;
  title: string;
  world: World;
  priority: Priority;
  /** Day the task is planned for (YYYY-MM-DD). */
  date: string;
  /** Optional start hour 0-23, feeds the hourly heat strip. */
  hour?: number;
  /** Estimated minutes, feeds the load chip. */
  minutes: number;
  done: boolean;
  doneAt?: number;
  /** How many times the task was pushed to a later day (manually or by rollover). */
  postponed: number;
  personId?: string;
  projectId?: string;
  /** Loop type with the linked person: waiting for them, or I owe them. */
  loop?: 'waiting' | 'owe';
  /** Study course this task belongs to (study platform). */
  courseId?: string;
  /** Placed by the study planner; replaced when the plan is rebuilt. */
  auto?: boolean;
  /** Hard deadline: cannot slide quietly; flagged when missed. Soft (default) rolls over. */
  hard?: boolean;
  /** Checklist steps (routines, or a task split by hand). */
  steps?: { t: string; done: boolean }[];
  /** Created by this routine. */
  routineId?: string;
  /** Captured into the inbox: no day yet, sorted later. */
  inbox?: boolean;
  createdAt: number;
};

export type Routine = {
  id: string;
  name: string;
  world: World;
  steps: string[];
  /** Weekdays 0=Sunday..6=Saturday. */
  days: number[];
  /** 1 = every week, 2 = every other week (counted from `anchor`). */
  every: 1 | 2;
  /** Monthly routine: day of month 1-31 (last day when the month is shorter). Overrides days/every. */
  monthDay?: number;
  anchor: string;
  hour?: number;
  minutes: number;
  createdAt: number;
};

export type Habit = {
  id: string;
  name: string;
  /** Daily target, e.g. 8 glasses of water. 1 = simple yes/no habit. */
  target: number;
  unit?: string;
  /** Progress per day key. */
  log: Record<string, number>;
  /** Flexible frequency: days per week (unset = every day). */
  perWeek?: number;
  /** In-app reminder hour. */
  remindAt?: number;
  /** Days covered by a streak freeze (max 2 a month). */
  freezes?: string[];
  /** Part of the day the habit is shown under. Unset: taken from the reminder hour. */
  part?: HabitPart;
  /** The moment it hangs on, e.g. "אחרי הקפה". */
  anchor?: string;
  createdAt: number;
};

export type HabitPart = 'morning' | 'noon' | 'evening' | 'any';

export type CalEvent = {
  id: string;
  title: string;
  date: string;
  /** Start hour and minute; end as minutes duration. */
  hour: number;
  minute: number;
  minutes: number;
  place?: string;
  /** A work shift (shift mode). */
  kind?: 'shift';
  createdAt: number;
};

export type PersonKind = 'employee' | 'supplier' | 'client' | 'family' | 'friend' | 'other';

export type Person = {
  id: string;
  name: string;
  kind?: PersonKind;
  role?: string;
  phone?: string;
  /** Private notes: stay on this device only, never synced. */
  notes?: string;
  /** Template fields (e.g. birthday, shift days, company). */
  fields?: Record<string, string>;
  /** Stay-in-touch cadence in days (contact as a habit). */
  contactEvery?: number;
  lastContact?: string;
  /** Days we were in touch (for the contact strip). */
  contacts?: string[];
  createdAt: number;
};

export type Project = {
  id: string;
  name: string;
  color: string;
  goal?: string;
  deadline?: string;
  status: 'planning' | 'active' | 'paused' | 'done';
  createdAt: number;
};

export type DaySummary = { date: string; done: number; moved: number; note?: string; oneThing?: string };

export type Settings = {
  /** Hour at which unfinished tasks roll to the next day. */
  rolloverHour: number;
  features: Record<string, boolean>;
  /** Holiday calendars to show: jewish, muslim, christian, druze. */
  holidays?: string[];
  /** Shift presets (start-end hours). */
  shiftPresets?: { name: string; start: number; end: number }[];
  /** Saved work location for store/home mode. */
  workPlace?: { lat: number; lon: number };
  /** Calendar layout the user picked. */
  calView?: 'sections' | 'agenda' | 'day' | '3day' | 'week' | 'month';
  /** Role for tips: manager, founder, student. */
  roles?: string[];
};

export type State = {
  version: 1;
  tasks: Task[];
  habits: Habit[];
  events: CalEvent[];
  people: Person[];
  projects: Project[];
  routines?: Routine[];
  /** Renewals center: licenses, insurance, vehicle test... */
  renewals?: Renewal[];
  summaries: DaySummary[];
  settings: Settings;
  onboarded?: boolean;
  preset?: 'simple' | 'balanced' | 'all';
  sources?: Record<string, boolean>;
  /** Sunday planning: goals per week (week = its Sunday key). */
  weekPlans?: { week: string; goals: { t: string; done: boolean }[]; doneAt: number }[];
  /** What the router learned from your corrections: word -> section counts. */
  learned?: Record<string, Partial<Record<string, number>>>;
  /** Last day key on which rollover ran. */
  lastRollover?: string;
};
