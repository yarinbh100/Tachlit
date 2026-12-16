/**
 * The section router: free, on the device, no AI.
 * 1) explicit #tag wins (handled in parse), 2) what it learned from your own corrections,
 * 3) a wide keyword list per section. Every time you move a task to another section,
 * its words count toward that section, so the guesses become yours over time.
 */
import type { World } from '../theme';
import { INFINITIVES } from './spokenTime';

type Learned = Record<string, Partial<Record<string, number>>>;

const STOP = new Set(['את', 'של', 'עם', 'על', 'אל', 'זה', 'גם', 'רק', 'כל', 'לא', 'יש', 'אני', 'הוא', 'היא', 'מה', 'או', 'אם', 'כי', 'אחרי', 'לפני', 'מחר', 'היום', 'צריך', 'לעשות', 'לבדוק', 'לסדר']);
const PREFIX = /^(ו|ה|ל|ב|ש|מ|כ|וה|ול|וב|וש|שה|לה|מה|בה)(?=[֐-׿]{3,})/;

export function words(title: string): string[] {
  const out = new Set<string>();
  for (const raw of title.toLowerCase().split(/[^\p{L}\p{N}']+/u)) {
    if (raw.length < 2 || STOP.has(raw)) continue;
    out.add(raw);
    const bare = raw.replace(PREFIX, '');
    if (bare !== raw && !STOP.has(bare)) out.add(bare);
  }
  return Array.from(out).slice(0, 12);
}

const KEYWORDS: [World, RegExp][] = [
  ['work', /(משמרת|חנות|סניף|ספק|עובד|עובדת|צוות|לקוח|מלאי|ספירה|הזמנה|משלוח|קופה|יעד|מכירות|מנהל|ישיבה|פגישת צוות|דוח|חשבונית|הצעת מחיר|juice|ג'וס|מכונ|תפוז|רלף|פקטורי|מותג|לנדאו|שופיפיי|shopify|אמירנט|קמפוס|משרד|ספקים|גלילות|תשלום לספק|וואטסאפ לצוות)/i],
  ['study', /(מבחן|בוחן|מטלה|עבודה להגשה|הגשה|הרצאה|תרגיל|סמינר|סילבוס|ציון|מרצה|קורס|סמסטר|פרס|מודל|תרגול|סיכום חומר|לימוד|ללמוד ל|פרויקט גמר)/],
  ['dev', /(לקרוא ספר|ספר|פודקאסט|קורס אונליין|אנגלית|מדיטציה|יומן אישי|להתאמן|כושר|ריצה|יוגה|הרגל|השראה|מנטור|תכנון חיים|מטרות|לכתוב)/],
  ['personal', /(אמא|אבא|אח|אחות|סבתא|סבא|משפחה|חבר|חברה|יום הולדת|מתנה|רופא|שיניים|תור|קניות|סופר|כביסה|ניקיון|דירה|שכירות|ביטוח|רכב|טסט|מוסך|בנק|חשבון חשמל|ארנונה|נהריה|בית|חופשה|טיסה|מספרה)/],
];

/** Best section for a title and a short reason; undefined when there is nothing to go on. */
export function route(title: string, learned: Learned = {}): { world: World; why: string } | undefined {
  const score: Record<string, number> = {};
  let learnedHit = '';
  for (const w of words(title)) {
    const counts = learned[w];
    if (!counts) continue;
    const total = Object.values(counts).reduce<number>((a, b) => a + (b ?? 0), 0);
    for (const [k, n] of Object.entries(counts)) {
      score[k] = (score[k] ?? 0) + ((n ?? 0) / total) * Math.min(3, total);
      if (!learnedHit) learnedHit = w;
    }
  }
  for (const [world, re] of KEYWORDS) if (re.test(title)) score[world] = (score[world] ?? 0) + 1.5;
  const best = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] < 0.8) return undefined;
  const fromLearning = learnedHit && (learned[learnedHit]?.[best[0]] ?? 0) > 0;
  return { world: best[0] as World, why: fromLearning ? `למדתי ממך: "${learnedHit}"` : 'לפי מילות מפתח' };
}

export function learnFrom(learned: Learned, title: string, world: string): Learned {
  const next: Learned = { ...learned };
  for (const w of words(title)) next[w] = { ...(next[w] ?? {}), [world]: ((next[w]?.[world]) ?? 0) + 1 };
  // keep it small
  const keys = Object.keys(next);
  if (keys.length > 1500) for (const k of keys.slice(0, keys.length - 1500)) delete next[k];
  return next;
}

/**
 * Splits a long spoken message into separate tasks: at "ואז", "וגם", "ובנוסף", at a full stop,
 * and at "ו" before a new task verb ("לקנות חלב ולהתקשר לאמא"). A short tail with no verb and no time
 * ("לקנות חלב וגם לחם") stays with the task before it.
 */
export function splitMessage(text: string): string[] {
  const verbAfterVav = new RegExp(`\\s+ו(?=(?:${[...INFINITIVES].join('|')})(?:\\s|$))`, 'g');
  const parts = text
    .replace(/\s+(ואחר כך|ואחרי זה|ואז|וגם|ובנוסף|בנוסף|חוץ מזה|ועוד|דבר נוסף|ודבר אחרון|וצריך|ולא לשכוח|ותזכיר לי|ותזכירי לי|ותרשום לי)\s+/g, '|$1 ')
    .replace(verbAfterVav, '|')
    .split(/(?:[|;\n]|(?<!\d)\.|\.(?!\d))+|,\s+(?=ל[֐-׿]{2,})/)
    .map((x) => x.trim());
  const out: string[] = [];
  for (const raw of parts) {
    const joiner = raw.match(/^(ואחר כך|ואחרי זה|ואז|וגם|ובנוסף|בנוסף|חוץ מזה|ועוד|דבר נוסף|ודבר אחרון|וצריך|ולא לשכוח|ותזכיר לי|ותזכירי לי|ותרשום לי)\s+/)?.[1];
    const x = (joiner ? raw.slice(joiner.length) : raw).replace(/^(אני\s+)?(צריך|צריכה|חייב|חייבת|רוצה|לא לשכוח)\s+/, '').trim();
    if (x.length <= 2) continue;
    // "וגם לחם": a few words with no verb, no day and no time belong to the task before
    const first = x.split(/\s+/)[0];
    const loose = out.length && joiner && /^(וגם|ועוד)$/.test(joiner) && x.split(/\s+/).length <= 3 && !INFINITIVES.has(first)
      && !/^ת[א-ת]{2,}/.test(first) && !/\d|מחר|היום|ביום|בשעה|בעוד|בערב|בבוקר/.test(x);
    if (loose) out[out.length - 1] += ` ${joiner} ${x}`;
    else out.push(x);
  }
  return out;
}
