import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { T } from './ui';
import { TabIcon } from './Icons';
import { BRAND_GREEN } from './Logo';
import { colors } from '../theme';

export const URGENT = '#FF9F0A';
export type BarTab = { key: string; label: string };
export type QuickItem = { label: string; run: () => void };

const RING = 40;
const MAX_ROW = 560;
const PAD_TOP = 6;

/**
 * Bottom bar: one green ring (the logo's) jumps between tabs with a small squash,
 * an orange ring marks only what is urgent, a long press opens quick actions,
 * and the bar folds to icons only while you scroll down.
 */
export function TabBar({ tabs, active, onSelect, urgent, compact, quick, onPlus, launch = 0, hold = false }: {
  tabs: BarTab[];
  active: string;
  onSelect: (key: string) => void;
  urgent: Partial<Record<string, boolean>>;
  compact: boolean;
  quick: (key: string) => QuickItem[];
  onPlus?: () => void;
  /** Bump to replay the opening animation (app opened or came back to the front). */
  launch?: number;
  /** Something covers the screen (morning, summary): wait with the opening animation. */
  hold?: boolean;
}) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, tabs.findIndex((t) => t.key === active));
  // On a tablet or a computer the tabs stay together in the middle instead of spreading over the whole width.
  const side = Math.max(0, (w - MAX_ROW) / 2);
  const slot = (w - side * 2) / Math.max(1, tabs.length);
  // The bar runs right to left: the first tab sits on the right.
  const center = (i: number) => w - side - slot * (i + 0.5);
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
      <Animated.View style={[s.bar, { paddingBottom: padB, paddingHorizontal: side }]} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
        {onPlus && <PlusBump show={!compact && !menu} onPress={onPlus} launch={launch} hold={hold} />}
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

const BW = 66;
const BH = 33;
const ARC = 'M3 39A36 36 0 0 1 75 39';
const ARC_LEN = 114;
const STROKE = 14;

/**
 * Black half circle with a white plus, bulging out of the middle of the bar.
 * Comes up out of the bar and the plus draws itself; on opening the app, the logo's green arc
 * stretches over it once. Sinks into the bar while scrolling down.
 */
function PlusBump({ show, onPress, launch, hold }: { show: boolean; onPress: () => void; launch: number; hold: boolean }) {
  const tl = useRef(new Animated.Value(0)).current;
  const sink = useRef(new Animated.Value(BH)).current;
  const [t, setT] = useState(0);
  const [arc, setArc] = useState(false);
  const pending = useRef(true);
  const up = useRef(false);
  useEffect(() => { const id = tl.addListener(({ value }) => setT(value)); return () => tl.removeListener(id); }, []);
  useEffect(() => { if (launch) pending.current = true; }, [launch]);
  useEffect(() => {
    if (show && !hold) {
      // The logo's arc only when the app opens; a plain rise when it comes back after scrolling.
      if (!pending.current && up.current) return;
      setArc(pending.current);
      pending.current = false;
      up.current = true;
      sink.setValue(0);
      tl.setValue(0);
      Animated.timing(tl, { toValue: 2400, duration: 2400, easing: Easing.linear, useNativeDriver: false }).start();
    } else if (!show && up.current) {
      up.current = false;
      Animated.timing(sink, { toValue: BH, duration: 300, easing: Easing.in(Easing.quad), useNativeDriver: false }).start();
    } else if (hold && pending.current) {
      up.current = false;
      sink.setValue(BH);
    }
  }, [show, hold, launch]);
  const rise = tl.interpolate({ inputRange: [0, 600], outputRange: [BH, 0], easing: Easing.out(Easing.cubic), extrapolate: 'clamp' });
  const y = Animated.add(rise, sink);
  const seg = (a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  const ease = (x: number) => 1 - (1 - x) ** 3;
  const p1 = ease(seg(400, 700)), p2 = ease(seg(650, 950));
  const draw = ease(seg(350, 1350));
  const arcOpacity = 1 - seg(1700, 2400);
  return (
    <View pointerEvents="box-none" style={s.bumpWrap}>
      <Animated.View style={{ transform: [{ translateY: y }] }}>
        <Pressable onPress={onPress} style={s.bump} accessibilityRole="button" accessibilityLabel="להוסיף משהו" hitSlop={8}>
          <Svg width={22} height={22} viewBox="0 0 24 24">
            <Path d="M12 5v14" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" fill="none" strokeDasharray={`${STROKE} ${STROKE}`} strokeDashoffset={STROKE * (1 - p1)} />
            <Path d="M5 12h14" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" fill="none" strokeDasharray={`${STROKE} ${STROKE}`} strokeDashoffset={STROKE * (1 - p2)} />
          </Svg>
        </Pressable>
        {arc && t > 300 && arcOpacity > 0 && (
          <Svg pointerEvents="none" width={78} height={39} viewBox="0 0 78 39" style={{ position: 'absolute', left: -6, top: -6, opacity: arcOpacity }}>
            <Path d={ARC} stroke={BRAND_GREEN} strokeWidth={3.5} strokeLinecap="round" fill="none" strokeDasharray={`${ARC_LEN} ${ARC_LEN}`} strokeDashoffset={ARC_LEN * (1 - draw)} />
          </Svg>
        )}
      </Animated.View>
    </View>
  );
}

/** On the web, every screen scrolls its own box: watch them all and fold the bar while going down. */
export function useScrollFold(reset: unknown) {
  const [folded, setFolded] = useState(false);
  useEffect(() => { setFolded(false); }, [reset]);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const last = new WeakMap<EventTarget, number>();
    // Screens also scroll on their own (the calendar jumps to the current hour); only a finger or a wheel folds the bar.
    let touched = 0;
    const touch = () => { touched = Date.now(); };
    const on = (e: Event) => {
      const el = e.target as any;
      const top = el === document ? (document.scrollingElement?.scrollTop ?? 0) : el?.scrollTop;
      if (typeof top !== 'number' || (el.scrollHeight ?? 0) - (el.clientHeight ?? 0) < 120) return;
      const prev = last.get(el) ?? top;
      last.set(el, top);
      if (top < 24) setFolded(false);
      else if (Date.now() - touched > 1500) return;
      else if (top - prev > 6) setFolded(true);
      else if (prev - top > 10) setFolded(false);
    };
    const kinds = ['touchmove', 'touchend', 'wheel', 'keydown'] as const;
    kinds.forEach((k) => document.addEventListener(k, touch, { capture: true, passive: true }));
    document.addEventListener('scroll', on, true);
    return () => { document.removeEventListener('scroll', on, true); kinds.forEach((k) => document.removeEventListener(k, touch, true)); };
  }, []);
  return folded;
}

const s = StyleSheet.create({
  bumpWrap: { position: 'absolute', bottom: '100%', left: '50%', marginLeft: -(BW / 2 + 8), width: BW + 16, height: BH + 8, paddingTop: 8, paddingHorizontal: 8, overflow: 'hidden', zIndex: 5, marginBottom: 1 },
  bump: { width: BW, height: BH, borderTopLeftRadius: BH, borderTopRightRadius: BH, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', paddingTop: 5 },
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
