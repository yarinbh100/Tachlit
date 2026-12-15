import React, { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { T } from './ui';
import { BRAND_GREEN } from './Logo';

const AC = Animated.createAnimatedComponent(Circle);
const AP = Animated.createAnimatedComponent(Path);

/** Opening screen 2: the green check circle draws itself and becomes the logo, on white with black type. */
export function Splash({ onDone }: { onDone: () => void }) {
  const ring = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;
  const word = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.timing(ring, { toValue: 1, duration: 520, useNativeDriver: false }),
      Animated.timing(tick, { toValue: 1, duration: 260, useNativeDriver: false }),
      Animated.timing(word, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.delay(350),
    ]).start(onDone);
  }, []);
  const C = 2 * Math.PI * 34;
  return (
    <View style={{ flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 18 }} accessibilityLabel="Tachlit נפתחת">
      <Svg width={96} height={96} viewBox="0 0 80 80">
        <Circle cx={40} cy={40} r={34} stroke="#E4F8EC" strokeWidth={5} fill="none" />
        <AC cx={40} cy={40} r={34} stroke={BRAND_GREEN} strokeWidth={5} fill="none" strokeLinecap="round"
          strokeDasharray={`${C} ${C}`} strokeDashoffset={ring.interpolate({ inputRange: [0, 1], outputRange: [C, 0] })} rotation={-90} origin="40,40" />
        <AP d="M25 41l10 10 20-22" stroke={BRAND_GREEN} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round"
          strokeDasharray="46 46" strokeDashoffset={tick.interpolate({ inputRange: [0, 1], outputRange: [46, 0] })} />
      </Svg>
      <Animated.View style={{ opacity: word, alignItems: 'center' }}>
        <T style={{ fontSize: 30, fontWeight: '800', letterSpacing: 1, textAlign: 'center' }}>Tachlit</T>
        <T style={{ fontSize: 13, color: '#86838C', textAlign: 'center', marginTop: 4 }}>לא רק לעשות. לדעת בשביל מה.</T>
      </Animated.View>
    </View>
  );
}
