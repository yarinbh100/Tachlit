import type { Priority, World } from '../theme';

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
  createdAt: number;
};

export type CalEvent = {
  id: string;
  title: string;
  date: string;
  /** Start hour and minute; end as minutes duration. */
  hour: number;
  minute: number;
  minutes: number;
  place?: string;
  createdAt: number;
};

export type Person = {
  id: string;
  name: string;
  createdAt: number;
};

export type Settings = {
  /** Hour at which unfinished tasks roll to the next day. */
  rolloverHour: number;
  features: Record<string, boolean>;
};

export type State = {
  version: 1;
  tasks: Task[];
  habits: Habit[];
  events: CalEvent[];
  people: Person[];
  settings: Settings;
  /** Last day key on which rollover ran. */
  lastRollover?: string;
};
