import { useEffect, useState } from 'react';
import { useStore } from '../store/store';
import { useStudy } from '../study/store';
import { useHealth } from '../health/store';
import { addDays } from '../store/dates';

/**
 * What is really urgent per bottom-bar tab, kept short on purpose:
 * a hard deadline today or late, a task or event starting within half an hour,
 * an exam today or tomorrow, a dose that is due and not taken, a renewal within 3 days.
 * Each value is a signature of the items, so a tab you already opened stays quiet
 * until something new joins it.
 */
export function useUrgent(): Partial<Record<string, string>> {
  const { state, today } = useStore();
  const { st } = useStudy();
  const { h } = useHealth();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60e3); return () => clearInterval(t); }, []);
  const f = state.settings.features;
  const min = now.getHours() * 60 + now.getMinutes();
  const soon = (hour: number, minute = 0) => { const d = hour * 60 + minute - min; return d >= -10 && d <= 30; };
  const sig = (ids: string[]) => (ids.length ? ids.sort().join(',') : undefined);
  const out: Partial<Record<string, string>> = {};

  out.today = sig(state.tasks.filter((t) => !t.done && !t.inbox && (
    (t.hard && t.date <= today) || (t.date === today && t.hour != null && soon(t.hour, t.minute))
  )).map((t) => t.id));

  out.calendar = sig(state.events.filter((e) => e.date === today && soon(e.hour, e.minute)).map((e) => e.id));

  if (f.study) {
    const tomorrow = addDays(today, 1);
    out.study = sig(st.exams.filter((x) => x.date === today || x.date === tomorrow).map((x) => x.id));
  }

  if (f.health !== false) {
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    out.health = sig(h.meds.flatMap((m) => m.times.filter((t) => t <= hhmm && !(m.log[today] ?? []).includes(t)).map((t) => `${m.id}@${t}`)));
  }

  if (f.renewals !== false) {
    const edge = addDays(today, 3);
    out.more = sig((state.renewals ?? []).filter((r) => r.due <= edge).map((r) => `${r.id}@${r.due}`));
  }
  return out;
}
