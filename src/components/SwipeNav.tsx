import React, { useRef } from 'react';
import { Animated, PanResponder, Platform, StyleProp, ViewStyle } from 'react-native';

const native = Platform.OS !== 'web';

// On the web a drag ends with a click on whatever is under the finger; swallow it right after a swipe.
let lastSwipe = 0;
if (!native && typeof document !== 'undefined') {
  document.addEventListener('click', (e) => { if (Date.now() - lastSwipe < 400) { e.stopPropagation(); e.preventDefault(); } }, { capture: true });
}

/**
 * Sideways swipe to move between weeks (or months, or days) next to the arrows.
 * Hebrew reads right to left, so the next week sits on the left: finger to the right = next,
 * the same as swiping between tabs. It claims the gesture before the tab swipe (it sits deeper),
 * and a task row inside it still keeps its own swipe.
 */
export function SwipeNav({ onNext, onPrev, children, style }: { onNext: () => void; onPrev: () => void; children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const x = useRef(new Animated.Value(0)).current;
  const fns = useRef({ onNext, onPrev });
  fns.current = { onNext, onPrev };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => x.setValue(g.dx * 0.35),
      onPanResponderRelease: (_, g) => {
        lastSwipe = Date.now();
        if (Math.abs(g.dx) < 50 && Math.abs(g.vx) < 0.4) {
          Animated.spring(x, { toValue: 0, useNativeDriver: native, speed: 20, bounciness: 6 }).start();
          return;
        }
        const dir = g.dx > 0 ? 1 : -1;
        Animated.timing(x, { toValue: dir * 60, duration: 90, useNativeDriver: native }).start(() => {
          if (dir > 0) fns.current.onNext(); else fns.current.onPrev();
          x.setValue(-dir * 60);
          Animated.spring(x, { toValue: 0, useNativeDriver: native, speed: 18, bounciness: 4 }).start();
        });
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: native }).start(),
    }),
  ).current;
  const opacity = x.interpolate({ inputRange: [-60, 0, 60], outputRange: [0.35, 1, 0.35], extrapolate: 'clamp' });
  return (
    <Animated.View style={[style, { transform: [{ translateX: x }], opacity }]} {...pan.panHandlers}>
      {children}
    </Animated.View>
  );
}
