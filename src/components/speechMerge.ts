/**
 * Turns the recognizer's result list into one clean sentence.
 * Chrome on Android (and sometimes Safari) repeats the whole sentence so far in every new result,
 * so a plain join gives "להתקשר להתקשר לג׳וני להתקשר לג׳וני מחר". Here a segment that already
 * contains what came before replaces it, and a repeated segment is dropped.
 */
export function mergeSegments(segments: string[]): string {
  let acc = '';
  for (const raw of segments) {
    const seg = clean(raw);
    if (!seg) continue;
    if (!acc) { acc = seg; continue; }
    if (seg.startsWith(acc)) acc = seg; // cumulative result: the new one holds everything
    else if (acc.endsWith(seg) || acc.includes(seg) && seg.split(' ').length >= 3) continue; // a repeat
    else {
      // overlap: "להתקשר לג׳וני" + "לג׳וני מחר" → "להתקשר לג׳וני מחר"
      const a = acc.split(' '), b = seg.split(' ');
      let k = Math.min(a.length, b.length);
      while (k > 0 && a.slice(-k).join(' ') !== b.slice(0, k).join(' ')) k--;
      acc = k >= 2 ? [...a, ...b.slice(k)].join(' ') : `${acc} ${seg}`;
    }
  }
  return acc;
}

/** Spaces, and the dashes Safari writes between a letter and a number ("ב- 8"). */
export function clean(s: string): string {
  return s.replace(/\s+/g, ' ').replace(/([בלמ])-\s+(?=\d)/g, '$1-').trim();
}

/** Text from earlier recognizer runs plus the current one, without repeating a joint word. */
export function withBase(base: string, now: string): string {
  if (!base) return now;
  if (!now) return base;
  return mergeSegments([base, now]);
}
