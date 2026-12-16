import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { BRAND_GREEN } from './Logo';
import { MicIcon } from './QuickAdd';

/**
 * The mic of every add window (16/12, sketch 1+2).
 * Off: a grey button. Listening: black, a green glow that breathes like the mark, and green bars that move with each heard word.
 * In the quiet after speaking, a green ring closes around it; when it closes, the window sends.
 */
export function VoiceMic({ listening, progress, pulse, onPress, size = 52 }: {
  listening: boolean; progress: number; pulse: number; onPress: () => void; size?: number;
}) {
  const breathe = useRef(new Animated.Value(0)).current;
  const bars = useRef([0, 1, 2, 3, 4].map(() => new Animated.Value(0))).current;

  useEffect(() => {
    if (!listening) { breathe.stopAnimation(); breathe.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      Animated.timing(breathe, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [listening]);

  // Each heard word makes the bars jump and settle.
  useEffect(() => {
    if (!pulse) return;
    Animated.parallel(bars.map((b, i) => Animated.sequence([
      Animated.timing(b, { toValue: 0.5 + Math.random() * 0.5, duration: 110 + i * 15, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.timing(b, { toValue: 0, duration: 450, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
    ]))).start();
  }, [pulse]);

  const counting = progress > 0;
  const R = size / 2 + 4, C = 2 * Math.PI * R, box = size + 12;
  const glow = Platform.OS === 'web'
    ? { boxShadow: breathe.interpolate({ inputRange: [0, 1], outputRange: ['0 0 8px 2px rgba(79,209,139,0.45), 0 0 0 2px rgba(79,209,139,0.6)', '0 0 22px 8px rgba(79,209,139,0.55), 0 0 0 4px rgba(79,209,139,0.35)'] }) }
    : { shadowColor: BRAND_GREEN, shadowOpacity: 0.6, shadowRadius: 12, shadowOffset: { width: 0, height: 0 } };
  const MAX = [10, 16, 20, 14, 8];
  const showBars = listening && !counting;

  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button"
      accessibilityLabel={listening ? 'מקשיב, לעצור' : counting ? 'נשלח בקרוב, לבטל' : 'להגיד בקול'}
      accessibilityState={{ selected: listening }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {counting && (
        <Svg width={box} height={box} style={{ position: 'absolute', left: -6, top: -6 }} pointerEvents="none">
          <Circle cx={box / 2} cy={box / 2} r={R} fill="none" stroke={BRAND_GREEN} strokeWidth={3} strokeLinecap="round"
            strokeDasharray={`${C} ${C}`} strokeDashoffset={C * (1 - progress)} transform={`rotate(-90 ${box / 2} ${box / 2})`} />
        </Svg>
      )}
      <Animated.View style={[s.btn, { width: size, height: size, borderRadius: size / 2 }, (listening || counting) ? s.on : s.off, listening ? (glow as any) : null]}>
        {showBars ? (
          <View style={s.bars}>
            {bars.map((b, i) => (
              <Animated.View key={i} style={[s.bar, { height: b.interpolate({ inputRange: [0, 1], outputRange: [5, 5 + MAX[i]] }) }]} />
            ))}
          </View>
        ) : (
          <MicIcon color={listening || counting ? '#fff' : '#86838C'} />
        )}
      </Animated.View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  btn: { alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: '#141418' },
  off: { backgroundColor: '#F2F2F0' },
  bars: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 26 },
  bar: { width: 3, borderRadius: 2, backgroundColor: BRAND_GREEN },
});
