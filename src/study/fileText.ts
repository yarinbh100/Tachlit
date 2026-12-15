/**
 * Read the text out of a syllabus file on the device. Nothing leaves the phone.
 * PDF via the self-hosted pdf.js (public/pdfjs), Word (.docx) by unzipping word/document.xml,
 * plain text as is. Scanned PDFs (pictures only) have no text to read.
 */

export type FileText = { name: string; kind: 'pdf' | 'docx' | 'text'; text: string };

/** Open the system file picker (web / home-screen app). */
export function pickFile(accept = '.pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain'): Promise<File | undefined> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') return resolve(undefined);
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.onchange = () => { resolve(input.files?.[0]); input.remove(); };
    document.body.appendChild(input);
    input.click();
  });
}

export async function readFileText(file: File): Promise<FileText> {
  const name = file.name;
  const lower = name.toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  if (lower.endsWith('.pdf') || (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46)) return { name, kind: 'pdf', text: await pdfText(buf) };
  if (lower.endsWith('.docx') || (buf[0] === 0x50 && buf[1] === 0x4b)) return { name, kind: 'docx', text: await docxText(buf) };
  if (lower.endsWith('.doc')) throw new Error('doc');
  return { name, kind: 'text', text: new TextDecoder('utf-8').decode(buf) };
}

// ---------- PDF ----------
const HEB = /[֐-׿]/;
/** pdf.js is loaded by a small module script from /pdfjs (no eval, so the site's strict CSP holds). */
let pdfjsLoad: Promise<any> | null = null;
function loadPdfjs(base: string): Promise<any> {
  const w = window as any;
  if (w.__pdfjs) return Promise.resolve(w.__pdfjs);
  pdfjsLoad ??= new Promise((resolve, reject) => {
    const done = () => resolve(w.__pdfjs);
    window.addEventListener('pdfjs-ready', done, { once: true });
    const el = document.createElement('script');
    el.type = 'module';
    el.src = base + 'load.mjs';
    el.onerror = () => { pdfjsLoad = null; window.removeEventListener('pdfjs-ready', done); reject(new Error('pdfjs')); };
    document.head.appendChild(el);
  });
  return pdfjsLoad;
}

async function pdfText(data: Uint8Array): Promise<string> {
  const base = new URL('/pdfjs/', window.location.href).href;
  const pdfjs = await loadPdfjs(base);
  pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data, cMapUrl: base + 'cmaps/', cMapPacked: true, isEvalSupported: false }).promise;
  const out: string[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, 40); p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    // Group items into lines by their baseline, then order each line by x (right to left when it is Hebrew).
    const lines: { y: number; items: { x: number; s: string }[] }[] = [];
    for (const it of tc.items as any[]) {
      if (!it.str || !it.str.trim()) { continue; }
      const y = it.transform[5];
      const x = it.transform[4];
      let line = lines.find((l) => Math.abs(l.y - y) < Math.max(2, (it.height || 10) * 0.4));
      if (!line) { line = { y, items: [] }; lines.push(line); }
      line.items.push({ x, s: it.str });
    }
    lines.sort((a, b) => b.y - a.y);
    for (const l of lines) {
      const heb = l.items.some((i) => HEB.test(i.s));
      l.items.sort((a, b) => (heb ? b.x - a.x : a.x - b.x));
      out.push(fixReversed(l.items.map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim()));
    }
    out.push('');
  }
  return out.join('\n');
}

/** Some PDFs store Hebrew in visual order (reversed). Final letters at the start of words give it away. */
export function fixReversed(line: string): string {
  const words = line.split(' ').filter((w) => HEB.test(w));
  if (words.length < 2) return line;
  const startFinal = words.filter((w) => /^[םןץףך]/.test(w)).length;
  const endFinal = words.filter((w) => /[םןץףך]$/.test(w)).length;
  if ((startFinal >= 2 && startFinal > endFinal) || (startFinal >= 1 && endFinal === 0)) {
    return line.split(' ').reverse().map((w) => (HEB.test(w) ? [...w].reverse().join('') : w)).join(' ');
  }
  return line;
}

// ---------- DOCX ----------
async function docxText(buf: Uint8Array): Promise<string> {
  const xml = await unzipEntry(buf, 'word/document.xml');
  if (!xml) throw new Error('docx');
  return xml
    .replace(/<w:tab\/>/g, ' ')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<\/w:tc>/g, ' | ')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .split('\n').map((l) => l.trim()).join('\n');
}

/** Minimal ZIP reader: finds one entry through the central directory and inflates it with the browser's DecompressionStream. */
async function unzipEntry(buf: Uint8Array, want: string): Promise<string | undefined> {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return;
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) return;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nlen));
    if (name === want) {
      const lnlen = dv.getUint16(local + 26, true), lxlen = dv.getUint16(local + 28, true);
      const start = local + 30 + lnlen + lxlen;
      const raw = buf.subarray(start, start + csize);
      if (method === 0) return dec.decode(raw);
      const ds = new (globalThis as any).DecompressionStream('deflate-raw');
      const out = await new Response(new Blob([raw as unknown as BlobPart]).stream().pipeThrough(ds)).arrayBuffer();
      return dec.decode(out);
    }
    p += 46 + nlen + xlen + clen;
  }
}
