/**
 * Inside the Claude artifact viewer, the page's own storage does not last between visits.
 * There, every tachlit/* and sign-in key is mirrored to the viewer's private artifact storage
 * (data/users/<id>, private even from other editors) and restored before the app starts.
 */
const PREFIXES = ['tachlit/', 'sb-'];
const CHUNK = 200_000;
const mine = (k: string) => PREFIXES.some((p) => k.startsWith(p));
const docId = (k: string, i: number) => `${k.replace(/[^a-zA-Z0-9_-]/g, '_')}~${i}`;

type Db = any;
let db: Db | null = null;
/** 'ok' when data is being kept in the viewer's storage; 'unavailable' inside Claude without it. */
export let mirrorStatus: 'off' | 'ok' | 'unavailable' = 'off';
let base = '';
const last = new Map<string, string>();

async function getClaude(): Promise<any> {
  const w = window as any;
  for (let i = 0; i < 10 && !w.claude?.use; i++) await new Promise((r) => setTimeout(r, 50));
  return w.claude?.use ? w.claude : null;
}

export const inArtifact = () => typeof window !== 'undefined' && !!(window as any).claude?.use;

/** Restore from the artifact's storage. Resolves within ~8 s whatever happens. */
export async function hydrate(): Promise<void> {
  if (typeof window === 'undefined') return;
  const claude = await getClaude();
  if (!claude) return;
  mirrorStatus = 'unavailable';
  let late = false;
  const work = (async () => {
    const [d, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!d || !user || late) return;
    const id = await user.id();
    if (!id) return;
    db = d; base = `data/users/${id}`;
    mirrorStatus = 'ok';
    const snap = await d.collection(base).get();
    // Restored too late (the app already started fresh): don't overwrite what is saved.
    if (late) { mirrorStatus = 'unavailable'; db = null; return; }
    const parts = new Map<string, { n: number; p: string[] }>();
    for (const doc of snap.docs) {
      const v = doc.data();
      if (!v?.k) continue;
      const e = parts.get(v.k) ?? { n: v.n, p: [] };
      e.p[v.i] = v.v; parts.set(v.k, e);
    }
    for (const [k, e] of parts) {
      if (e.p.length !== e.n || e.p.some((x) => x == null)) continue;
      const val = e.p.join('');
      last.set(k, val);
      if (localStorage.getItem(k) == null) localStorage.setItem(k, val);
    }
    setInterval(flush, 1500);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  })().catch(() => {});
  await Promise.race([work, new Promise((r) => setTimeout(r, 12000))]);
  late = true;
}

let busy = false;
async function flush() {
  if (!db || busy) return;
  busy = true;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (!mine(k)) continue;
      const v = localStorage.getItem(k) ?? '';
      if (last.get(k) === v) continue;
      const n = Math.max(1, Math.ceil(v.length / CHUNK));
      const prevN = Math.max(1, Math.ceil((last.get(k)?.length ?? 0) / CHUNK));
      for (let c = 0; c < n; c++) await db.doc(`${base}/${docId(k, c)}`).set({ k, i: c, n, v: v.slice(c * CHUNK, (c + 1) * CHUNK) });
      for (let c = n; c < prevN; c++) await db.doc(`${base}/${docId(k, c)}`).delete().catch(() => {});
      last.set(k, v);
    }
    for (const k of Array.from(last.keys())) {
      if (localStorage.getItem(k) != null) continue;
      const n = Math.max(1, Math.ceil((last.get(k)?.length ?? 0) / CHUNK));
      for (let c = 0; c < n; c++) await db.doc(`${base}/${docId(k, c)}`).delete().catch(() => {});
      last.delete(k);
    }
  } catch {} finally { busy = false; }
}
