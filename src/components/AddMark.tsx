import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { BRAND_GREEN, WORD_LETTERS, WordDot, WordLetter } from './Logo';

/**
 * The mark at the top of every "add" window, as picked on 16/12 (sketch B):
 * the green check writes itself first, a thin grey line closes the ring around it and slowly fills to green,
 * "Tachlit" comes into focus letter by letter, and a thin green glow hugs the ring and breathes.
 * While typing or talking the glow wakes up and breathes faster.
 */

const RING = 2 * Math.PI * 34; // r=34 in a 80 box
const CHECK = 'M25 41l10 10 20-22';
const CHECK_LEN = 46;
const WORD = WORD_LETTERS;

// Timeline, in ms from opening.
const CHECK_AT = [300, 1500] as const;
const RING_AT = [1100, 3100] as const;
const FILL_AT = [2300, 3800] as const;
const WORD_AT = 2900, WORD_STEP = 90, WORD_LEN = 1800;
const GLOW_AT = 3300;
// Inline (edit windows, 17/12): "Tachlit" sits beside the mark and a green dot writes it left to right, grey to ink.
const PEN_AT = 3200, PEN_LEN = 1600, INK_STEP = 200, INK_LEN = 900;
const END = Math.max(WORD_AT + WORD_STEP * WORD.length + WORD_LEN, PEN_AT + 200 + INK_STEP * WORD.length + INK_LEN);

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2); // ease in-out, like cubic-bezier(.65,0,.35,1)
const seg = (t: number, [a, b]: readonly [number, number]) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
const mix = (a: number, b: number, p: number) => Math.round(a + (b - a) * p);
/** The pen writes grey first, then the ink settles in. */
const grey2ink = (p: number) => `rgb(${mix(0xc9, 0x14, p)},${mix(0xcb, 0x14, p)},${mix(0xc9, 0x18, p)})`;
/** Thin grey line that fills to the brand green (same mark as Logo.tsx). */
/** Grey to black ink, for the handwritten "Tachlit" word. */
const grey2ink = (p: number) => `rgb(${mix(0xc9, 0x14, p)},${mix(0xcb, 0x14, p)},${mix(0xc9, 0x18, p)})`;
const grey2green = (p: number) => `rgb(${mix(0xc9, 0x4f, p)},${mix(0xcb, 0xd1, p)},${mix(0xc9, 0x8b, p)})`;

// Voice input in other windows can tell the mark it is listening.
let listening = false;
const subs = new Set<(on: boolean) => void>();
export function markListening(on: boolean) {
  listening = on;
  subs.forEach(f => f(on));
}
/** True while a voice input is listening (for a small "מקשיב" label beside the mark). */
export function useMarkListening() {
  const [on, setOn] = useState(listening);
  useEffect(() => { subs.add(setOn); return () => { subs.delete(setOn); }; }, []);
  return on;
}
// The quiet countdown (0..1): the ring fills green and the window sends when it closes.
const cdSubs = new Set<(p: number) => void>();
export function markCountdown(p: number) { cdSubs.forEach(f => f(p)); }
// Every heard word gives the glow a small swell.
const pulseSubs = new Set<() => void>();
export function markPulse() { pulseSubs.forEach(f => f()); }

export function AddMark({ size = 58, live, word = true, inline }: { size?: number; live?: boolean; word?: boolean; inline?: boolean }) {
  const [wordW, setWordW] = useState(0);
  const tl = useRef(new Animated.Value(0)).current;
  const [t, setT] = useState(0);
  const glowIn = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const [typing, setTyping] = useState(false);
  const [talking, setTalking] = useState(listening);
  const [cd, setCd] = useState(0);
  const swell = useRef(new Animated.Value(0)).current;
  const awake = !!live || typing || talking || cd > 0;
  useEffect(() => {
    const onPulse = () => {
      swell.stopAnimation();
      Animated.sequence([
        Animated.timing(swell, { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: false }),
        Animated.timing(swell, { toValue: 0, duration: 520, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      ]).start();
    };
    cdSubs.add(setCd); pulseSubs.add(onPulse);
    return () => { cdSubs.delete(setCd); pulseSubs.delete(onPulse); };
  }, []);

  // Opening timeline.
  useEffect(() => {
    const id = tl.addListener(({ value }) => setT(value));
    Animated.timing(tl, { toValue: END, duration: END, easing: Easing.linear, useNativeDriver: false }).start();
    const g = setTimeout(() => Animated.timing(glowIn, { toValue: 1, duration: 1500, easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start(), GLOW_AT);
    return () => { tl.removeListener(id); tl.stopAnimation(); clearTimeout(g); };
  }, []);

  // Wake up on any typing in the open window (web), and on voice input.
  useEffect(() => {
    subs.add(setTalking);
    if (Platform.OS !== 'web' || typeof document === 'undefined') return () => { subs.delete(setTalking); };
    let h: any;
    const onInput = () => { setTyping(true); clearTimeout(h); h = setTimeout(() => setTyping(false), 1400); };
    document.addEventListener('input', onInput, true);
    return () => { subs.delete(setTalking); document.removeEventListener('input', onInput, true); clearTimeout(h); };
  }, []);

  // Breathing: slow at rest, quicker when awake.
  useEffect(() => {
    const half = awake ? 800 : 2500;
    breathe.stopAnimation();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      Animated.timing(breathe, { toValue: 0, duration: half, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [awake]);

  const check = seg(t, CHECK_AT);
  const ring = seg(t, RING_AT);
  const fill = seg(t, FILL_AT);
  const ringW = 1.5 + 3.5 * fill;
  const glowD = size * 0.87;

  const glowOpacity = Animated.multiply(glowIn, breathe.interpolate({ inputRange: [0, 1], outputRange: awake ? [0.55, 1] : [0.35, 0.65] }));
  const glowScale = Animated.add(breathe.interpolate({ inputRange: [0, 1], outputRange: awake ? [1, 1.12] : [1, 1.05] }), swell.interpolate({ inputRange: [0, 1], outputRange: [0, 0.12] }));
  const showPill = talking || cd > 0;

  return (
    <View style={[s.wrap, inline && s.inline]} pointerEvents="none" accessibilityLabel="Tachlit">
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[s.glow, {
          width: glowD, height: glowD, borderRadius: glowD / 2,
          opacity: glowOpacity, transform: [{ scale: glowScale }],
          borderWidth: awake ? 2 : 1.5,
          ...(Platform.OS === 'web' ? { boxShadow: awake ? '0 0 18px 5px rgba(79,209,139,0.5)' : '0 0 10px 2px rgba(79,209,139,0.35)' } : { shadowRadius: awake ? 16 : 9 }),
        } as any]} />
        <Svg width={size} height={size} viewBox="0 0 80 80">
          <Circle cx={40} cy={40} r={34} fill="none" stroke={grey2green(fill)} strokeWidth={ringW} strokeLinecap="round"
            strokeDasharray={`${RING} ${RING}`} strokeDashoffset={RING * (1 - ring)} transform="rotate(-40 40 40)" />
          {cd > 0 && (
            <Circle cx={40} cy={40} r={34} fill="none" stroke={BRAND_GREEN} strokeWidth={5} strokeLinecap="round"
              strokeDasharray={`${RING} ${RING}`} strokeDashoffset={RING * (1 - cd)} transform="rotate(-90 40 40)" />
          )}
          <Path d={CHECK} fill="none" stroke={BRAND_GREEN} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round"
            strokeDasharray={`${CHECK_LEN} ${CHECK_LEN}`} strokeDashoffset={CHECK_LEN * (1 - check)} />
        </Svg>
      </View>
      {inline && (() => {
        const pen = seg(t, [PEN_AT, PEN_AT + PEN_LEN]);
        const fs = Math.round(size * 0.66);
        return (
          <View style={{ height: fs * 1.3, justifyContent: 'center' }}>
            {/* measure the full word once, then reveal it from the left */}
            <View style={[s.word, { position: 'absolute', opacity: 0 }]} onLayout={(e) => setWordW(e.nativeEvent.layout.width)}>
              {WORD.map((c, i) => <WordLetter key={i} c={c} fs={fs} style={s.pen} />)}
              <WordDot fs={fs} />
            </View>
            <View style={{ width: wordW ? wordW * pen : 0, overflow: 'hidden', height: fs * 1.3, justifyContent: 'center' }}>
              <View style={[s.word, { width: wordW || undefined }]}>
                {WORD.map((c, i) => {
                  const ink = seg(t, [PEN_AT + 200 + i * INK_STEP, PEN_AT + 200 + i * INK_STEP + INK_LEN]);
                  return <WordLetter key={i} c={c} fs={fs} style={[s.pen, { color: grey2ink(ink) }]} markOpacity={ink} />;
                })}
                <WordDot fs={fs} opacity={seg(t, [PEN_AT + 200 + WORD.length * INK_STEP, PEN_AT + 200 + WORD.length * INK_STEP + INK_LEN])} />
              </View>
            </View>
            {pen > 0 && pen < 1 && (
              <View style={[s.penDot, { left: wordW * pen - 3.5 }, Platform.OS === 'web' ? ({ boxShadow: '0 0 10px 3px rgba(79,209,139,0.55)' } as any) : null]} />
            )}
          </View>
        );
      })()}
      {!inline && word && showPill && (
        <View style={s.pill} accessibilityLiveRegion="polite">
          <View style={s.dot} />
          <Text style={s.pillT}>{cd > 0 ? 'שולח בשקט...' : 'מקשיב'}</Text>
        </View>
      )}
      {!inline && word && !showPill && (
        <View style={s.word}>
          {WORD.map((c, i) => {
            const p = seg(t, [WORD_AT + i * WORD_STEP, WORD_AT + i * WORD_STEP + WORD_LEN]);
            return (
              <WordLetter key={i} c={c} fs={size * 0.4} markOpacity={p} style={[s.letter, { opacity: p, ...(Platform.OS === 'web' ? { filter: `blur(${(10 * (1 - p)).toFixed(1)}px)` } : null) } as any]} />
            );
          })}
          <WordDot fs={size * 0.4} opacity={seg(t, [WORD_AT + WORD.length * WORD_STEP, WORD_AT + WORD.length * WORD_STEP + WORD_LEN])} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 6 },
  inline: { flexDirection: 'row', direction: 'ltr', gap: 9 } as any,
  pen: { fontWeight: '800', color: '#141418', letterSpacing: 0.3 },
  penDot: { position: 'absolute', top: '50%', marginTop: -3.5, width: 7, height: 7, borderRadius: 4, backgroundColor: BRAND_GREEN, shadowColor: BRAND_GREEN, shadowOpacity: 0.8, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  glow: {
    position: 'absolute', borderColor: 'rgba(79,209,139,0.55)',
    shadowColor: BRAND_GREEN, shadowOpacity: 0.7, shadowOffset: { width: 0, height: 0 },
  },
  word: { flexDirection: 'row', direction: 'ltr', alignItems: 'flex-end' } as any,
  pill: { flexDirection: 'row-reverse', alignItems: 'center', gap: 6, backgroundColor: '#E3F6EB', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: BRAND_GREEN },
  pillT: { fontSize: 12.5, color: '#16794A', fontWeight: '600' },
  // Pressed into the white: light letters with a highlight above and a soft shade below.
  letter: {
    fontWeight: '800', color: '#E2E3E1', letterSpacing: 0.3,
    textShadowColor: 'rgba(0,0,0,0.28)', textShadowOffset: { width: 0, height: 1.5 }, textShadowRadius: 1.5,
  },
});
