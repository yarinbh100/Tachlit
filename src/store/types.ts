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
  /** Optional start minute (8:45), with hour. */
  minute?: number;
  /** Where, when it was said ("לקנות חלב בסופר"). */
  place?: string;
  /** Minutes before the start to remind; 0 = no reminder. Unset: 10 minutes. Set in the voice conversation. */
  remindBefore?: number;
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
  /** Business this task belongs to (set by hand or worked out from its project / words). */
  biz?: BizId;
  createdAt: number;
};

export type BizId = 'jl' | 'tl';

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
  /** Fixed weekdays, 0 = Sunday (unset = every day). Not used together with perWeek. */
  days?: number[];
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
  /** Came from Google Calendar: the event id there and the calendar it lives in. */
  gid?: string;
  gcal?: string;
  /** Section the event belongs to (from the calendar's mapping). */
  world?: World;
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
  /** A client of one of the businesses. */
  biz?: BizId;
  createdAt: number;
};

export type Project = {
  id: string;
  name: string;
  color: string;
  goal?: string;
  deadline?: string;
  status: 'planning' | 'active' | 'paused' | 'done';
  biz?: BizId;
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
  /** The period the whole app is set to (exams, shifts, time off). Unset = a normal week. */
  season?: Season;
  /** Past periods, for the end-of-period comparison. */
  seasons?: Season[];
  /** Business board settings. */
  biz?: BizSettings;
  /** Google Calendar sync: which calendars, mapped to which section. Tokens are kept apart, never in state. */
  gcal?: { calendars: { id: string; name: string; world: World; on: boolean; color?: string }[]; writeTo?: string; lastSync?: number; pushed?: Record<string, { gid: string; sig: string }> };
  /** Last day the morning screen was shown. */
  morningSeen?: string;
};

export type SeasonKind = 'exams' | 'shifts' | 'off';
export type Season = {
  kind: SeasonKind;
  from: string;
  /** Last day (inclusive). Exams: the last exam; unset = until switched off. */
  until?: string;
  /** Habits that stay on during the period (others are paused, streak kept). */
  keep?: string[];
  /** Weekly cap during the period (time off: budget for the whole period). */
  cap?: number;
  /** Filled when the period ends. */
  ended?: string;
};

export type BizSettings = {
  /** Hide business tasks after this hour and on Saturday (unless urgent). Default 20. Unset hour = off. */
  quietFrom?: number | null;
  /** Weekly hours target per business. */
  hours?: Partial<Record<BizId, number>>;
  /** Registered for VAT (put 18% of income aside). */
  vat?: Partial<Record<BizId, boolean>>;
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
