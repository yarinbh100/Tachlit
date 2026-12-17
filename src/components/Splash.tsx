import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { BRAND_GREEN } from './Logo';

const AC = Animated.createAnimatedComponent(Circle);
const AP = Animated.createAnimatedComponent(Path);

/** Night look for the opening and sign-in screens: 19:00 to 06:00. */
export function isNight(d = new Date()) {
  const h = d.getHours();
  return h >= 19 || h < 6;
}

export const NIGHT_BG = '#0A0D0B';

/**
 * On the web the opening animation lives in index.html (#boot), so it starts the moment the page opens,
 * while the app code is still loading. These helpers let the app take over from it.
 */
const bootEl = (): HTMLElement | null => (Platform.OS === 'web' && typeof document !== 'undefined' ? document.getElementById('boot') : null);
export const hasBoot = !!bootEl();

/** How long until the HTML animation has played out (same timings as the in-app splash below). */
export function bootLeft() {
  const w = typeof window !== 'undefined' ? (window as any) : {};
  const start = typeof w.__bootT === 'number' ? w.__bootT : 0;
  const full = 4000; // the name and the line under the logo have written in (same timings as #boot in index.html)
  return Math.max(0, start + full - performance.now());
}

/** Fades the HTML opening screen out, once the app has something real to show under it. */
export function hideBoot() {
  const el = bootEl();
  if (!el || el.classList.contains('out')) return;
  el.classList.add('out');
  setTimeout(() => el.remove(), 260);
}

/** Put this next to any real screen: when it mounts, the opening screen goes away. */
export function BootDone() {
  // Waits for the opening animation to play out (the sign-in, onboarding and lock screens come up before it ends).
  useEffect(() => { const t = setTimeout(hideBoot, bootLeft()); return () => clearTimeout(t); }, []);
  return null;
}

/**
 * Opening screen, in the style of Apple's app launch screens.
 * Day (sketch 3): on white, the green ring closes, the check pops in and a soft green ripple spreads out.
 * Night (sketch 4): on near-black, the logo sits on a dark tile while a green glow breathes behind it.
 */
export function Splash({ onDone }: { onDone: () => void }) {
  const night = useRef(isNight()).current;
  const ring = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const wave = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const breathe = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    if (night) breathe.start();
    Animated.sequence([
      Animated.parallel([
        Animated.timing(pop, { toValue: 1, duration: 380, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
        Animated.sequence([Animated.delay(120), Animated.timing(ring, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: false })]),
      ]),
      Animated.parallel([
        Animated.timing(tick, { toValue: 1, duration: 300, easing: Easing.out(Easing.back(2)), useNativeDriver: false }),
        Animated.timing(wave, { toValue: 1, duration: 900, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true }),
      ]),
      Animated.delay(night ? 500 : 150),
    ]).start(() => { breathe.stop(); onDone(); });
    return () => breathe.stop();
  }, []);

  const C = 2 * Math.PI * 34;
  const size = night ? 92 : 120;
  const mark = (
    <Svg width={size} height={size} viewBox="0 0 80 80">
      <AC cx={40} cy={40} r={34} stroke={BRAND_GREEN} strokeWidth={5} fill="none" strokeLinecap="round"
        strokeDasharray={`${C} ${C}`} strokeDashoffset={ring.interpolate({ inputRange: [0, 1], outputRange: [C, 0] })} rotation={-90} origin="40,40" />
      <AP d="M25 41l10 10 20-22" stroke={BRAND_GREEN} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray="46 46" strokeDashoffset={tick.interpolate({ inputRange: [0, 1], outputRange: [46, 0] })} />
    </Svg>
  );
  const enter = { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1] }) }] };

  if (night) {
    return (
      <View style={[s.wrap, { backgroundColor: NIGHT_BG }]} accessibilityLabel="Tachlit נפתחת">
        <Animated.View pointerEvents="none" style={[s.glow, {
          opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 0.7] }),
          transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] }) }],
        }]}>
          <Svg width={420} height={420}>
            <Defs>
              <RadialGradient id="g" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={BRAND_GREEN} stopOpacity={0.55} />
                <Stop offset="0.65" stopColor={BRAND_GREEN} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Circle cx={210} cy={210} r={210} fill="url(#g)" />
          </Svg>
        </Animated.View>
        <Animated.View style={[s.tile, enter]}>{mark}</Animated.View>
      </View>
    );
  }

  return (
    <View style={[s.wrap, { backgroundColor: '#fff' }]} accessibilityLabel="Tachlit נפתחת">
      <Animated.View pointerEvents="none" style={[s.wave, {
        opacity: wave.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
        transform: [{ scale: wave.interpolate({ inputRange: [0, 1], outputRange: [0, 9] }) }],
      }]} />
      <Animated.View style={enter}>{mark}</Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  wave: { position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: BRAND_GREEN },
  glow: { position: 'absolute', width: 420, height: 420 },
  tile: {
    width: 128, height: 128, borderRadius: 30, backgroundColor: '#141A16', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center', justifyContent: 'center', shadowColor: BRAND_GREEN, shadowOpacity: 0.35, shadowRadius: 40, shadowOffset: { width: 0, height: 0 },
  },
});
