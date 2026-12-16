import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { T } from './ui';
import { TabIcon } from './Icons';
import { BRAND_GREEN } from './Logo';
import { colors } from '../theme';

export const URGENT = '#FF9F0A';
export type BarTab = { key: string; label: string };
export type QuickItem = { label: string; run: () => void };

const RING = 40;
const PAD_TOP = 6;

/**
 * Bottom bar: one green ring (the logo's) jumps between tabs with a small squash,
 * an orange ring marks only what is urgent, a long press opens quick actions,
 * and the bar folds to icons only while you scroll down.
 */
export function TabBar({ tabs, active, onSelect, urgent, compact, quick }: {
  tabs: BarTab[];
  active: string;
  onSelect: (key: string) => void;
  urgent: Partial<Record<string, boolean>>;
  compact: boolean;
  quick: (key: string) => QuickItem[];
}) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, tabs.findIndex((t) => t.key === active));
  const slot = w / Math.max(1, tabs.length);
  // The bar runs right to left: the first tab sits on the right.
  const center = (i: number) => w - slot * (i + 0.5);
  const x = useRef(new Animated.Value(0)).current;
  const squash = useRef(new Animated.Value(0)).current;
  const small = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const pops = useRef<Record<string, Animated.Value>>({}).current;
  const pop = (k: string) => (pops[k] ??= new Animated.Value(1));
  const placed = useRef(false);
  const [menu, setMenu] = useState<{ key: string; items: QuickItem[] }>();
  const menuIn = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!w) return;
    const to = center(idx) - RING / 2;
    if (!placed.current) { x.setValue(to); placed.current = true; return; }
    Animated.spring(x, { toValue: to, friction: 7, tension: 110, useNativeDriver: false }).start();
    squash.setValue(0);
    Animated.sequence([
      Animated.timing(squash, { toValue: 1, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: false }),
      Animated.spring(squash, { toValue: 0, friction: 4, tension: 140, useNativeDriver: false }),
    ]).start();
    const p = pop(active);
    p.setValue(0.8);
    Animated.spring(p, { toValue: 1, friction: 4, tension: 160, useNativeDriver: false }).start();
  }, [idx, w]);

  useEffect(() => {
    Animated.spring(small, { toValue: compact ? 1 : 0, friction: 9, tension: 90, useNativeDriver: false }).start();
  }, [compact]);

  const anyUrgent = tabs.some((t) => urgent[t.key] && t.key !== active);
  useEffect(() => {
    if (!anyUrgent) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(breathe, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
      Animated.timing(breathe, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [anyUrgent]);

  const openMenu = (key: string) => {
    const items = quick(key);
    if (!items.length) return;
    try { (navigator as any)?.vibrate?.(10); } catch {}
    setMenu({ key, items });
    menuIn.setValue(0);
    Animated.spring(menuIn, { toValue: 1, friction: 6, tension: 120, useNativeDriver: false }).start();
  };
  const closeMenu = (then?: () => void) => {
    Animated.timing(menuIn, { toValue: 0, duration: 140, useNativeDriver: false }).start(() => { setMenu(undefined); then?.(); });
  };

  const iconScale = small.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] });
  const labelH = small.interpolate({ inputRange: [0, 1], outputRange: [15, 0] });
  const labelO = small.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' });
  const padB = small.interpolate({ inputRange: [0, 1], outputRange: [8, 2] });
  const ringTop = small.interpolate({ inputRange: [0, 1], outputRange: [PAD_TOP, PAD_TOP - 3] });
  const MENU_W = 220;
  const menuIdx = menu ? tabs.findIndex((t) => t.key === menu.key) : -1;
  const menuLeft = Math.max(10, Math.min(w - MENU_W - 10, center(menuIdx) - MENU_W / 2));

  return (
    <>
      {menu && (
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(20,20,24,0.18)', opacity: menuIn.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => closeMenu()} accessibilityLabel="סגירה" />
        </Animated.View>
      )}
      <Animated.View style={[s.bar, { paddingBottom: padB }]} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
        {menu && (
          <Animated.View style={[s.menu, { width: MENU_W, left: menuLeft, opacity: menuIn.interpolate({ inputRange: [0, 0.4], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: menuIn.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }], transformOrigin: 'bottom' } as any]}>
            <T style={s.menuHead}>{tabs[menuIdx]?.label}</T>
            {menu.items.map((it, i) => (
              <Pressable key={it.label} onPress={() => closeMenu(it.run)} style={({ pressed }) => [s.menuRow, i > 0 && s.menuLine, pressed && { backgroundColor: colors.soft }]} accessibilityRole="button">
                <T style={s.menuT}>{it.label}</T>
              </Pressable>
            ))}
          </Animated.View>
        )}
        {w > 0 && (
          <Animated.View pointerEvents="none" style={[s.ring, {
            top: ringTop,
            transform: [
              { translateX: x },
              { scaleX: squash.interpolate({ inputRange: [0, 1], outputRange: [1, 1.28] }) },
              { scaleY: squash.interpolate({ inputRange: [0, 1], outputRange: [1, 0.84] }) },
              { scale: iconScale },
            ],
          }]} />
        )}
        {tabs.map((t) => {
          const on = t.key === active;
          const hot = !!urgent[t.key] && !on;
          return (
            <Pressable key={t.key} onPress={() => onSelect(t.key)} onLongPress={() => openMenu(t.key)} delayLongPress={380}
              style={s.item} accessibilityRole="tab" accessibilityLabel={hot ? `${t.label}, יש משהו דחוף` : t.label} accessibilityState={{ selected: on }}
              accessibilityHint="לחיצה ארוכה לפעולות מהירות">
              <Animated.View style={[s.icon, { transform: [{ scale: Animated.multiply(iconScale, pop(t.key)) }] }]}>
                {hot && (
                  <Animated.View style={[StyleSheet.absoluteFill, { opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }) }]}>
                    <Svg width={RING} height={RING} viewBox="0 0 40 40" style={{ transform: [{ rotate: '-90deg' }] }}>
                      <Circle cx={20} cy={20} r={18.2} stroke={URGENT} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeDasharray="78 200" />
                    </Svg>
                    <View style={s.dot} />
                  </Animated.View>
                )}
                <TabIcon name={t.key} color={on ? colors.ink : hot ? '#B86A00' : colors.muted} />
              </Animated.View>
              <Animated.View style={{ height: labelH, opacity: labelO, overflow: 'hidden' }}>
                <T style={[s.label, on && { color: colors.ink, fontWeight: '700' }]} numberOfLines={1}>{t.label}</T>
              </Animated.View>
            </Pressable>
          );
        })}
      </Animated.View>
    </>
  );
}

/** On the web, every screen scrolls its own box: watch them all and fold the bar while going down. */
export function useScrollFold(reset: unknown) {
  const [folded, setFolded] = useState(false);
  useEffect(() => { setFolded(false); }, [reset]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const last = new WeakMap<EventTarget, number>();
    const on = (e: Event) => {
      const el = e.target as any;
      const top = el === document ? (document.scrollingElement?.scrollTop ?? 0) : el?.scrollTop;
      if (typeof top !== 'number' || (el.scrollHeight ?? 0) - (el.clientHeight ?? 0) < 120) return;
      const prev = last.get(el) ?? top;
      last.set(el, top);
      if (top < 24) setFolded(false);
      else if (top - prev > 6) setFolded(true);
      else if (prev - top > 10) setFolded(false);
    };
    document.addEventListener('scroll', on, true);
    return () => document.removeEventListener('scroll', on, true);
  }, []);
  return folded;
}

const s = StyleSheet.create({
  bar: { flexDirection: 'row-reverse', borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: '#fff', paddingTop: PAD_TOP },
  item: { flex: 1, alignItems: 'center', minHeight: 44 },
  icon: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', left: 0, width: RING, height: RING, borderRadius: RING / 2, borderWidth: 2.6, borderColor: BRAND_GREEN },
  dot: { position: 'absolute', top: 3, left: 4, width: 9, height: 9, borderRadius: 5, backgroundColor: URGENT, borderWidth: 2, borderColor: '#fff' },
  label: { fontSize: 11, color: colors.muted, textAlign: 'center' },
  menu: { position: 'absolute', bottom: '100%', marginBottom: 8, backgroundColor: '#fff', borderRadius: 18, paddingVertical: 4, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12, zIndex: 10 },
  menuHead: { fontSize: 12, color: colors.muted, textAlign: 'right', paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  menuRow: { paddingHorizontal: 16, paddingVertical: 13, minHeight: 44 },
  menuLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  menuT: { fontSize: 16, fontWeight: '600', textAlign: 'right' },
});
