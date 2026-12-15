import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Vibration } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors, Priority } from '../theme';

/**
 * Check animation: circle fills and the tick pops (Apple Pay style, sketch 1),
 * with intensity by priority (sketch 8): higher priority = bigger pop and a ripple.
 */
export function CheckCircle({ done, priority, onPress, size = 24 }: { done: boolean; priority: Priority; onPress: () => void; size?: number }) {
  const fill = useRef(new Animated.Value(done ? 1 : 0)).current;
  const pop = useRef(new Animated.Value(1)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    Animated.timing(fill, { toValue: done ? 1 : 0, duration: 180, useNativeDriver: false }).start();
    if (done) {
      if (Platform.OS !== 'web') Vibration.vibrate(priority === 2 ? [0, 18, 50, 18] : 12);
      const peak = [1.15, 1.3, 1.5][priority];
      pop.setValue(0.6);
      Animated.spring(pop, { toValue: 1, friction: 3 + (2 - priority), tension: 120, useNativeDriver: true }).start();
      Animated.sequence([
        Animated.timing(pop, { toValue: peak, duration: 0, useNativeDriver: true }),
        Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true }),
      ]).start();
      if (priority > 0) {
        ripple.setValue(0);
        Animated.timing(ripple, { toValue: 1, duration: 450 + priority * 150, useNativeDriver: true }).start();
      }
    }
  }, [done]);

  const bg = fill.interpolate({ inputRange: [0, 1], outputRange: ['rgba(79,209,139,0)', colors.done] });
  const border = fill.interpolate({ inputRange: [0, 1], outputRange: ['#c9c4ba', colors.done] });

  return (
    <Pressable onPress={onPress} hitSlop={12} style={{ width: size, height: size }} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={done ? 'בוצע, הקש לביטול' : 'סמן כבוצע'}>
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: size,
            backgroundColor: colors.done,
            opacity: ripple.interpolate({ inputRange: [0, 0.01, 1], outputRange: [0, 0.5, 0] }),
            transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [1, 1.6 + priority * 0.5] }) }],
          },
        ]}
      />
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 2,
          borderColor: border,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ scale: pop }],
        }}
      >
        {done && (
          <Svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24">
            <Path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" strokeWidth={3.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        )}
      </Animated.View>
    </Pressable>
  );
}
