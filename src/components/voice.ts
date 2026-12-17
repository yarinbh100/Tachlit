import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { markCountdown, markListening, markPulse } from './AddMark';
import { mergeSegments, withBase } from './speechMerge';
import { CLIPS, type Clip } from '../store/followUp';

/**
 * One voice engine for every "add" window (16/12):
 * - starts by itself when the window opens,
 * - after SILENCE_MS of quiet following speech, calls onSilence so the window can send by itself,
 * - exposes listening / progress (0..1 of the quiet countdown) / pulse (bumps on every heard word) for the glowing mic and the mark.
 * On iPhone, Safari needs the start to come from a tap, so the plus calls primeVoice() inside its press,
 * and the window adopts that running recognizer.
 * Quality (16/12): repeated results are merged into one sentence, and when the browser stops listening by itself
 * mid-thought (Safari after a pause, Chrome after a minute or a "no-speech"), it starts again and keeps what was said.
 */

/** 16/12: Yarin asked for 3 quiet seconds before sending (was 8). */
export const SILENCE_MS = 3000;
/** A breath between words; the ring starts closing after it. */
const GRACE_MS = 600;
/** Seconds left before the window sends, for the "נשלח בעוד" line. */
export const secondsLeft = (progress: number) => Math.max(1, Math.ceil(((SILENCE_MS - GRACE_MS) * (1 - progress)) / 1000));
/** How many times a recognizer that ended by itself is started again while the window is open. */
const MAX_RESTARTS = 6;

export type VoiceError = 'denied' | 'no-mic' | 'network' | 'stuck' | undefined;
/** What to tell when the mic can't work, in plain words. */
export const VOICE_ERROR_TEXT: Record<Exclude<VoiceError, undefined>, string> = {
  denied: 'אין גישה למיקרופון. אפשר לאשר אותו בהגדרות הדפדפן, או לכתוב',
  'no-mic': 'לא מצאתי מיקרופון, אפשר לכתוב',
  network: 'הזיהוי צריך אינטרנט, אפשר לכתוב',
  stuck: 'המיקרופון לא נפתח. נגיעה בו תפתח אותו, או אפשר לכתוב',
};

export function speechCtor(): any {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

type Primed = { r: any; text: string; ended: boolean; at: number; err?: string; alive?: boolean; onText?: (t: string) => void; onEnd?: (err?: string) => void };
let primed: Primed | null = null;

function make(continuous: boolean) {
  const C = speechCtor();
  if (!C) return null;
  const r = new C();
  r.lang = 'he-IL';
  r.interimResults = true;
  r.continuous = continuous;
  r.maxAlternatives = 1;
  return r;
}

/**
 * 17/12: Yarin found the voice conversation went deaf after the first answer, and after closing and opening again.
 * iPhone runs one recognizer at a time: a new start() while an older one is still stopping can hang with no event at all.
 * So there is one live recognizer for the whole app: starting one first silences and aborts the one before it,
 * and an old recognizer's late events are ignored.
 */
let live: any = null;
function kill(r: any) {
  if (!r) return;
  try { r.onresult = null; r.onerror = null; r.onend = null; r.onstart = null; r.onaudiostart = null; } catch {}
  try { r.abort?.(); } catch {}
  if (live === r) live = null;
}
function launch(r: any) {
  if (live && live !== r) kill(live);
  live = r;
  r.start();
}

const join = (e: any) => mergeSegments(Array.from(e.results as ArrayLike<any>).map((x: any) => x[0]?.transcript ?? ''));

/**
 * Speaking back, always in the recorded male voice ("רשמי 1", BlueTTS, MIT; voice style from LibriTTS-R, CC BY 4.0),
 * never the phone's female voice. Every line lives in public/voice/; a line with no recording is not said aloud.
 * 17/12: played through Web Audio, not an <audio> element. On iPhone, after an <audio> element played, the next
 * SpeechRecognition.start() hangs with no event at all (the audio element does not hand the audio session back to
 * recording), which is why the conversation went deaf after its first question. Web Audio, unlocked by the tap on
 * the plus, leaves the mic free.
 */
const clipUrl = (c: string) => `/voice/${c}.mp3`;
const web = () => Platform.OS === 'web' && typeof window !== 'undefined';
let ctx: any = null;
const ac = () => {
  if (!web()) return null;
  if (!ctx) { const C = (window as any).AudioContext || (window as any).webkitAudioContext; if (C) { try { ctx = new C(); } catch { ctx = null; } } }
  return ctx;
};
const buffers = new Map<string, Promise<any>>();
function load(c: string): Promise<any> {
  let p = buffers.get(c);
  if (!p) {
    const a = ac();
    p = !a || typeof fetch === 'undefined' ? Promise.resolve(null) : fetch(clipUrl(c))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('clip'))))
      .then((b) => new Promise((res) => { try { const q = a.decodeAudioData(b, res, () => res(null)); q?.catch?.(() => res(null)); } catch { res(null); } }))
      .catch(() => null);
    // a failed load is tried again next time
    p.then((b) => { if (!b) buffers.delete(c); });
    buffers.set(c, p);
  }
  return p;
}
function primeAudio() {
  const a = ac();
  if (!a) return;
  try {
    a.resume?.();
    // a silent sound inside the tap unlocks playback on iPhone
    const src = a.createBufferSource(); src.buffer = a.createBuffer(1, 1, 22050); src.connect(a.destination); src.start(0);
  } catch {}
}
export const canSpeak = () => !!ac();

/** Warms the cache, so the first question is heard right away. */
export function preloadVoice() {
  if (!web()) return;
  CLIPS.forEach((c) => { load(c); });
}

let speakTurn = 0;
let playing: any = null;

/**
 * Says a line by its recording. done is called when it ends, or right away when it can't play
 * (the question is on screen anyway). A call with no clip says nothing.
 */
export function speak(_text: string, done?: () => void, clip?: Clip) {
  const my = ++speakTurn;
  try { playing?.stop?.(); } catch {}
  let called = false;
  const fin = () => { if (!called) { called = true; if (my === speakTurn) done?.(); } };
  const a = ac();
  if (!clip || !a) { setTimeout(fin, 0); return; }
  load(clip).then(async (buf) => {
    if (my !== speakTurn) return fin();
    if (!buf) return fin();
    try {
      if (a.state !== 'running') await a.resume?.();
      const src = a.createBufferSource(); src.buffer = buf; src.connect(a.destination);
      src.onended = fin; playing = src; src.start(0);
      setTimeout(fin, buf.duration * 1000 + 700);
    } catch { fin(); }
  });
  // never wait forever for a clip
  setTimeout(fin, 7000);
}

export const hush = () => { speakTurn++; try { playing?.stop?.(); } catch {} };

/** Call inside a tap that opens an add window, so iPhone lets the mic start. */
export function primeVoice() {
  primeAudio();
  try {
    if (primed) kill(primed.r);
    primed = null;
    const r = make(true);
    if (!r) return;
    const p: Primed = { r, text: '', ended: false, at: Date.now() };
    r.onresult = (e: any) => { p.alive = true; p.text = join(e); p.onText?.(p.text); };
    r.onstart = () => { p.alive = true; };
    r.onaudiostart = () => { p.alive = true; };
    r.onend = () => { p.ended = true; p.onEnd?.(p.err); };
    r.onerror = (e: any) => { p.err = e?.error; };
    launch(r);
    primed = p;
  } catch { primed = null; }
}

/** How long a started recognizer may stay silent (no start, no sound, no words) before it counts as stuck. */
const WATCHDOG_MS = 4000;

export function useVoice({ open, onText, onSilence, continuous = true, auto = true, silence = true }: {
  open: boolean; onText: (t: string) => void; onSilence?: (t: string) => void; continuous?: boolean; auto?: boolean;
  /** false: no quiet countdown (form fields that fill themselves from what was said). */ silence?: boolean;
}) {
  const supported = !!speechCtor();
  const [listening, setListening] = useState(false);
  const [progress, setProgress] = useState(0);
  const [pulse, setPulse] = useState(0);
  const rec = useRef<any>(null);
  const last = useRef(0); // time of the last heard word, 0 = nothing heard yet
  const text = useRef('');
  const timer = useRef<any>(null);
  const dog = useRef<any>(null);
  const cb = useRef({ onText, onSilence });
  cb.current = { onText, onSilence };

  const stopCountdown = () => { clearInterval(timer.current); timer.current = null; last.current = 0; setProgress(0); markCountdown(0); };

  const tick = () => {
    if (!last.current) return;
    // The first moment of quiet is just a breath between words; the ring starts filling after it.
    const dt = Date.now() - last.current;
    const p = Math.min(1, Math.max(0, (dt - GRACE_MS) / (SILENCE_MS - GRACE_MS)));
    setProgress(p); markCountdown(p);
    if (p >= 1) {
      const t = text.current;
      stopCountdown();
      stopRec();
      ended();
      if (t) cb.current.onSilence?.(t);
    }
  };

  const heard = (t: string) => {
    text.current = t;
    cb.current.onText(t);
    if (t) {
      last.current = Date.now();
      setPulse((n) => n + 1); markPulse();
      if (silence && !timer.current) timer.current = setInterval(tick, 100);
    }
  };

  const [error, setError] = useState<VoiceError>();
  const isOpen = useRef(open);
  isOpen.current = open;
  const base = useRef(''); // what earlier recognizer runs heard, kept across restarts
  const want = useRef(false); // the window wants to keep listening
  const restarts = useRef(0);
  const unstuck = useRef(0); // fresh recognizers made because one hung
  const lastErr = useRef<string | undefined>(undefined);

  const ended = () => { setListening(false); markListening(false); };
  const calm = () => { clearTimeout(dog.current); dog.current = null; };

  /** Lets go of the current recognizer: its late events are ignored from now on. */
  const stopRec = () => {
    want.current = false;
    calm();
    const r = rec.current;
    rec.current = null;
    if (r) { try { r.onresult = null; r.onerror = null; r.onend = null; r.onstart = null; r.onaudiostart = null; } catch {} try { r.stop?.(); } catch {} if (live === r) live = null; }
  };

  /** A recognizer that shows no sign of life is aborted and replaced once; after that the mic waits for a tap. */
  const watch = (r: any) => {
    calm();
    dog.current = setTimeout(() => {
      if (rec.current !== r || !want.current) return;
      kill(r);
      rec.current = null;
      if (unstuck.current < 1 && isOpen.current) {
        unstuck.current += 1;
        if (fresh()) return;
      }
      want.current = false;
      setError('stuck');
      ended();
    }, WATCHDOG_MS);
  };

  const bind = (r: any) => {
    rec.current = r;
    const mine = () => rec.current === r;
    const alive = () => { if (mine()) calm(); };
    r.onstart = alive;
    r.onaudiostart = alive;
    r.onresult = (e: any) => { if (!mine()) return; calm(); heard(withBase(base.current, join(e))); };
    r.onerror = (e: any) => { if (mine()) lastErr.current = e?.error; };
    r.onend = () => { if (mine()) onEnd(lastErr.current); };
  };

  /** A new recognizer, bound and started. */
  const fresh = () => {
    try {
      const r = make(continuous);
      if (!r) return false;
      bind(r);
      launch(r);
      watch(r);
      return true;
    } catch { rec.current = null; return false; }
  };

  /** The browser stopped. If the window still wants to listen and it was not a refusal, start again. */
  const onEnd = (err?: string) => {
    lastErr.current = undefined;
    calm();
    if (live === rec.current) live = null;
    rec.current = null;
    if (err === 'not-allowed' || err === 'service-not-allowed') { want.current = false; setError('denied'); ended(); return; }
    if (err === 'audio-capture') { want.current = false; setError('no-mic'); ended(); return; }
    if (err === 'network') setError('network');
    // One-shot fields (continuous off) are done once something was heard.
    if (want.current && isOpen.current && restarts.current < MAX_RESTARTS && (continuous || !text.current)) {
      restarts.current += 1;
      base.current = text.current;
      if (fresh()) return;
    }
    want.current = false;
    ended();
  };

  const start = () => {
    if (!supported) return;
    stopCountdown();
    stopRec();
    text.current = '';
    base.current = '';
    restarts.current = 0;
    unstuck.current = 0;
    lastErr.current = undefined;
    want.current = true;
    setError(undefined);
    setListening(true); markListening(true);
    // Adopt the recognizer the plus started inside its tap.
    if (primed && Date.now() - primed.at < 3000 && (!primed.ended || !primed.err)) {
      const p = primed; primed = null;
      if (p.ended) { if (p.text) heard(p.text); onEnd(p.err); return; }
      bind(p.r);
      if (!p.alive) watch(p.r);
      if (p.text) heard(p.text);
      return;
    }
    if (primed) { kill(primed.r); primed = null; }
    if (!fresh()) { want.current = false; ended(); }
  };

  const stop = () => {
    stopRec();
    ended();
  };

  /** The mic button: off → listen; listening → stop; counting down → keep talking. */
  const toggle = () => {
    if (listening) { stop(); stopCountdown(); }
    else start();
  };

  /** Typing by hand cancels the quiet countdown. */
  const cancelCountdown = () => { if (last.current) stopCountdown(); };

  useEffect(() => {
    if (open && auto) start();
    if (!open) { stop(); stopCountdown(); }
    return () => {
      want.current = false; calm();
      const r = rec.current; rec.current = null; if (r) kill(r);
      clearInterval(timer.current); timer.current = null; markListening(false); markCountdown(0);
    };
  }, [open]);

  return { supported, listening, progress, pulse, error, toggle, start, stop, cancelCountdown, counting: progress > 0 };
}
