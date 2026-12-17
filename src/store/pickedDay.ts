/**
 * The day open on the tasks board (or in the calendar's day view), so the plus at the bottom adds to it.
 * 17/12: Yarin picks Monday on the board, taps the plus, says a task without a day: it goes to Monday, not today.
 * Set by the screen while it is showing a day; cleared when it closes.
 */
let picked: string | undefined;
export const setPickedDay = (k?: string) => { picked = k; };
export const pickedDay = () => picked;

