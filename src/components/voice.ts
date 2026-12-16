import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { markCountdown, markListening, markPulse } from './AddMark';

/**
 * One voice engine for every "add" window (16/12):
 * - starts by itself when the window opens,
 * - after SILENCE_MS of quiet following speech, calls onSilence so the window can send by itself,
 * - exposes listening / progress (0..1 of the quiet countdown) / pulse (bumps on every heard word) for the glowing mic and the mark.
 * On iPhone, Safari needs the start to come from a tap, so the plus calls primeVoice() inside its press,
 * and the window adopts that running recognizer.
 */

export const SILENCE_MS = 8000;
const GRACE_MS = 1500;

export function speechCtor(): any {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

type Primed = { r: any; text: string; ended: boolean; at: number; onText?: (t: string) => void; onEnd?: () => void };
let primed: Primed | null = null;

function make(continuous: boolean) {
  const C = speechCtor();
  if (!C) return null;
  const r = new C();
  r.lang = 'he-IL';
  r.interimResults = true;
  r.continuous = continuous;
  return r;
}

const join = (e: any) => Array.from(e.results).map((x: any) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim();

/** Call inside a tap that opens an add window, so iPhone lets the mic start. */
export function primeVoice() {
  try {
    primed?.r?.abort?.();
    const r = make(true);
    if (!r) return;
    const p: Primed = { r, text: '', ended: false, at: Date.now() };
    r.onresult = (e: any) => { p.text = join(e); p.onText?.(p.text); };
    r.onend = () => { p.ended = true; p.onEnd?.(); };
    r.onerror = () => { p.ended = true; p.onEnd?.(); };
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

  const ended = () => { setListening(false); markListening(false); };

  const start = () => {
    if (!supported) return;
    stopCountdown();
    text.current = '';
    // Adopt the recognizer the plus started inside its tap.
    if (primed && !primed.ended && Date.now() - primed.at < 3000) {
      const p = primed; primed = null;
      rec.current = p.r;
      p.onText = heard; p.onEnd = ended;
      setListening(true); markListening(true);
      if (p.text) heard(p.text);
      return;
    }
    try {
      const r = make(continuous);
      if (!r) return;
      r.onresult = (e: any) => heard(join(e));
      r.onend = ended;
      r.onerror = ended;
      rec.current = r;
      r.start();
      setListening(true); markListening(true);
    } catch { ended(); }
  };

  const stop = () => {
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
    return () => { try { rec.current?.abort?.(); } catch {} clearInterval(timer.current); markListening(false); markCountdown(0); };
  }, [open]);

  return { supported, listening, progress, pulse, toggle, start, stop, cancelCountdown, counting: progress > 0 };
}
