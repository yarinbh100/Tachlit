import { useEffect, useRef } from 'react';

/**
 * Quick actions from a long press on the bottom bar. The bar switches tab and asks;
 * the screen that owns the sheet answers, also when it mounts right after the ask.
 */
let pending: string | undefined;
const subs = new Set<() => void>();

export function askQuick(action: string) {
  pending = action;
  subs.forEach((f) => f());
}

export function useQuick(action: string, run: () => void) {
  const fn = useRef(run);
  fn.current = run;
  useEffect(() => {
    const check = () => { if (pending === action) { pending = undefined; fn.current(); } };
    subs.add(check);
    check();
    return () => { subs.delete(check); };
  }, [action]);
}
