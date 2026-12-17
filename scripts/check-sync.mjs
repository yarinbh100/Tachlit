// Fails when the code saves a 'tachlit/...' key that src/cloud/synced.ts doesn't list
// (as synced to the cloud, or as device-only on purpose). Run: npm test
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const registry = readFileSync(join(root, 'src/cloud/synced.ts'), 'utf8');
const listed = new Set([...registry.matchAll(/'(tachlit\/[^']*)':/g)].map((m) => m[1]));

const files = [join(root, 'App.tsx')];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(tsx?|jsx?)$/.test(f) && files.push(p); } };
walk(join(root, 'src'));

const missing = [];
for (const f of files) {
  if (f.endsWith('src/cloud/synced.ts')) continue;
  for (const m of readFileSync(f, 'utf8').matchAll(/['"`](tachlit\/[^'"`$]*)['"`]/g)) {
    if (!listed.has(m[1])) missing.push(`${m[1]}  (${f.slice(root.length)})`);
  }
}
if (missing.length) {
  console.error('Saved on the device but not in src/cloud/synced.ts. Add it to the backup (SYNCED_KEYS) or mark it device-only (DEVICE_KEYS):\n  ' + missing.join('\n  '));
  process.exit(1);
}
console.log(`check-sync: ${listed.size} keys listed, all saved keys covered.`);
