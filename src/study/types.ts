export type Course = {
  id: string;
  name: string;
  color: string;
  credits: number;
  /** Target final grade. */
  target: number;
  /** How hard it is for me, 1-5. */
  difficulty: number;
  /** Average of assignments/quizzes so far (non-exam part). */
  coursework?: number;
  /** Final grade once known. */
  grade?: number;
  /** Semester name from the academic calendar (א, ב, קיץ). */
  semester?: string;
  code?: string;
  lecturer?: string;
  /** Graded by a paper, no exam. */
  noExam?: boolean;
};

export type Exam = { id: string; courseId: string; date: string; moed: 'a' | 'b'; /** Share of the final grade, %. */ weight: number; hour?: number; minute?: number; minutes?: number; /** Exam format, short ("אמריקאית, בקמפוס"). */ format?: string; room?: string };

export type Topic = { id: string; courseId: string; name: string; /** Approximate share of the exam, %. */ weight: number; /** Self rating 1-5. */ mastery: number };

/** One focus session from the timer: what was planned and how long I actually kept going. */
export type Session = { id: string; at: number; hour: number; planned: number; actual: number; courseId?: string };

export type StudyState = {
  courses: Course[];
  exams: Exam[];
  topics: Topic[];
  sessions: Session[];
  /** Exam-week mode: auto = on when an exam is within 7 days. */
  examMode: 'auto' | 'on' | 'off';
  /** Academic year calendar (semesters, days off, make-up days), from an uploaded file. */
  academic?: import('./academic').Academic;
  /** Daily study cap in minutes on a working day and on a free day. */
  capWork: number;
  capFree: number;
};
