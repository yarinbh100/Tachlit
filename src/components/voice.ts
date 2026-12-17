import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { markCountdown, markListening, markPulse } from './AddMark';
import { mergeSegments, withBase } from './speechMerge';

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

export type VoiceError = 'denied' | 'no-mic' | 'network' | undefined;
/** What to tell when the mic can't work, in plain words. */
export const VOICE_ERROR_TEXT: Record<Exclude<VoiceError, undefined>, string> = {
  denied: 'אין גישה למיקרופון. אפשר לאשר אותו בהגדרות הדפדפן, או לכתוב',
  'no-mic': 'לא מצאתי מיקרופון, אפשר לכתוב',
  network: 'הזיהוי צריך אינטרנט, אפשר לכתוב',
};

export function speechCtor(): any {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

type Primed = { r: any; text: string; ended: boolean; at: number; err?: string; onText?: (t: string) => void; onEnd?: (err?: string) => void };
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

const join = (e: any) => mergeSegments(Array.from(e.results as ArrayLike<any>).map((x: any) => x[0]?.transcript ?? ''));

/** Speaking back, for the questions of the voice conversation (the phone's own voice, he-IL). */
const synth = (): any => (Platform.OS === 'web' && typeof window !== 'undefined' ? (window as any).speechSynthesis : null);
export const canSpeak = () => !!synth();

/** iPhone lets a page talk only after a tap: a silent word inside the tap opens it. */
function primeSpeech() {
  const s = synth();
  if (!s) return;
  try { const u = new (window as any).SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'he-IL'; s.speak(u); } catch {}
}

/**
 * 17/12: Yarin wanted a clear, formal male voice. The phone has only a female Hebrew voice,
 * so the line is said by Google's male Hebrew voice through our "tts" function; if it can't be reached, the phone's voice says it.
 */
const TTS = 'https://ysdnfthbmqysppusvxhi.supabase.co/functions/v1/tts';
let remoteOff = false;
const clips = new Map<string, Promise<string | null>>();
let player: any = null;
/** One audio element for every line: iPhone lets it play later only if a tap started it once. */
const audio = () => {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof (window as any).Audio === 'undefined') return null;
  if (!player) player = new (window as any).Audio();
  return player;
};
const SILENT = 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4LjI5LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAASW5mbwAAAA8AAAACAAABhgC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjU0AAAAAAAAAAAAAAAAJAAAAAAAAAAAAYYoRBqpAAAAAAD/+xDEAAPAAAGkAAAAIAAANIAAAARMQU1FMy4xMDBVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVX/+xDEDwPAAAGkAAAAIAAANIAAAARVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV';
function primeAudio() {
  const a = audio();
  if (!a) return;
  try { a.src = SILENT; a.volume = 0; const p = a.play(); p?.catch?.(() => {}); } catch {}
}

/** Fetches a line once and keeps it; null when the male voice can't be had. */
function clip(text: string): Promise<string | null> {
  if (remoteOff || typeof fetch === 'undefined') return Promise.resolve(null);
  let c = clips.get(text);
  if (!c) {
    c = (async () => {
      const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const t = setTimeout(() => ctl?.abort(), 3500);
      try {
        const r = await fetch(TTS, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: ctl?.signal });
        if (!r.ok) { if (r.status === 503 || r.status === 404 || r.status === 403) remoteOff = true; return null; }
        return URL.createObjectURL(await r.blob());
      } catch { return null; } finally { clearTimeout(t); }
    })();
    clips.set(text, c);
    c.then((u) => { if (!u) clips.delete(text); });
  }
  return c;
}

/** Fetches lines ahead, so the first question is heard right away. */
export function preloadVoice(lines: string[]) { lines.forEach((l) => { clip(l); }); }

/** Says a line in the male voice, or the phone's voice if it can't; done is called when it ends. */
export function speak(text: string, done?: () => void) {
  const a = audio();
  if (!a || remoteOff) { speakPhone(text, done); return; }
  let called = false;
  const fin = () => { if (!called) { called = true; done?.(); } };
  const my = ++speakTurn;
  clip(text).then((url) => {
    if (my !== speakTurn) return;
    if (!url) { speakPhone(text, fin); return; }
    try {
      a.onended = fin; a.onerror = () => speakPhone(text, fin);
      a.src = url; a.volume = 1;
      const p = a.play();
      p?.catch?.(() => speakPhone(text, fin));
      setTimeout(fin, 9000);
    } catch { speakPhone(text, fin); }
  });
}
let speakTurn = 0;

/** The phone's own voice. */
function speakPhone(text: string, done?: () => void) {
  const s = synth();
  let called = false;
  const fin = () => { if (!called) { called = true; done?.(); } };
  if (!s) { fin(); return; }
  try {
    s.cancel();
    const u = new (window as any).SpeechSynthesisUtterance(text);
    u.lang = 'he-IL';
    u.rate = 1.05;
    const he = s.getVoices?.().find((v: any) => /^he|iw/i.test(v.lang));
    if (he) u.voice = he;
    u.onend = fin; u.onerror = fin;
    s.speak(u);
    setTimeout(fin, 1200 + text.length * 110);
  } catch { fin(); }
}
export const hush = () => { speakTurn++; try { synth()?.cancel(); } catch {} try { player?.pause?.(); } catch {} };

/** Call inside a tap that opens an add window, so iPhone lets the mic start. */
export function primeVoice() {
  primeSpeech();
  primeAudio();
  try {
    primed?.r?.abort?.();
    const r = make(true);
    if (!r) return;
    const p: Primed = { r, text: '', ended: false, at: Date.now() };
    r.onresult = (e: any) => { p.text = join(e); p.onText?.(p.text); };
    r.onend = () => { p.ended = true; p.onEnd?.(p.err); };
    r.onerror = (e: any) => { p.err = e?.error; };
    r.start();
    primed = p;
  } catch { primed = null; }
}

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
      want.current = false;
      try { rec.current?.stop?.(); } catch {}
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
  const lastErr = useRef<string | undefined>(undefined);

  const ended = () => { setListening(false); markListening(false); };

  const bind = (r: any) => {
    r.onresult = (e: any) => heard(withBase(base.current, join(e)));
    r.onerror = (e: any) => { lastErr.current = e?.error; };
    r.onend = () => onEnd(lastErr.current);
  };

  /** The browser stopped. If the window still wants to listen and it was not a refusal, start again. */
  const onEnd = (err?: string) => {
    lastErr.current = undefined;
    if (err === 'not-allowed' || err === 'service-not-allowed') { want.current = false; setError('denied'); ended(); return; }
    if (err === 'audio-capture') { want.current = false; setError('no-mic'); ended(); return; }
    if (err === 'network') setError('network');
    // One-shot fields (continuous off) are done once something was heard.
    if (want.current && isOpen.current && restarts.current < MAX_RESTARTS && (continuous || !text.current)) {
      restarts.current += 1;
      base.current = text.current;
      try {
        const r = make(continuous);
        if (r) { bind(r); rec.current = r; r.start(); return; }
      } catch {}
    }
    want.current = false;
    ended();
  };

  const start = () => {
    if (!supported) return;
    stopCountdown();
    text.current = '';
    base.current = '';
    restarts.current = 0;
    lastErr.current = undefined;
    want.current = true;
    setError(undefined);
    // Adopt the recognizer the plus started inside its tap.
    if (primed && Date.now() - primed.at < 3000 && (!primed.ended || !primed.err)) {
      const p = primed; primed = null;
      setListening(true); markListening(true);
      if (p.ended) { if (p.text) heard(p.text); onEnd(p.err); return; }
      rec.current = p.r;
      bind(p.r);
      if (p.text) heard(p.text);
      return;
    }
    try {
      const r = make(continuous);
      if (!r) return;
      bind(r);
      rec.current = r;
      r.start();
      setListening(true); markListening(true);
    } catch { want.current = false; ended(); }
  };

  const stop = () => {
    want.current = false;
    try { rec.current?.stop?.(); } catch {}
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
    return () => { want.current = false; try { rec.current?.abort?.(); } catch {} clearInterval(timer.current); markListening(false); markCountdown(0); };
  }, [open]);

  return { supported, listening, progress, pulse, error, toggle, start, stop, cancelCountdown, counting: progress > 0 };
}
