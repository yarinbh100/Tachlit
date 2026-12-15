import React from 'react';
import { StyleSheet, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { T } from '../components/ui';
import { colors, shadow } from '../theme';

export const M = '#0e7c66';
export const RED = '#c0392b';
export const YEL = '#E0A82E';
export const GRN = '#27ae60';

export function Card({ children, accent, style }: { children: React.ReactNode; accent?: string; style?: ViewStyle }) {
  return <View style={[st.card, accent ? { borderRightWidth: 4, borderRightColor: accent } : null, style]}>{children}</View>;
}

export function Bar({ p, color = M, h = 6 }: { p: number; color?: string; h?: number }) {
  return (
    <View style={{ height: h, borderRadius: h / 2, backgroundColor: '#eee', overflow: 'hidden', flexDirection: 'row-reverse' }}>
      <View style={{ width: `${Math.max(0, Math.min(100, p))}%`, backgroundColor: color, borderRadius: h / 2 }} />
    </View>
  );
}

export function Gauge({ p, color, size = 110, children }: { p: number; color: string; size?: number; children?: React.ReactNode }) {
  const sw = size * 0.11, r = (size - sw) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, p));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="#ece8df" strokeWidth={sw} fill="none" />
        {v > 0 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={sw} fill="none" strokeDasharray={`${c * v} ${c}`} strokeLinecap="round" />}
      </Svg>
      {children}
    </View>
  );
}

export function Field(p: TextInputProps) {
  return <TextInput placeholderTextColor={colors.muted} {...p} style={[st.input, p.style]} />;
}

export function Line({ a, b, bold, color }: { a: string; b: string; bold?: boolean; color?: string }) {
  return (
    <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', paddingVertical: 2 }}>
      <T style={{ fontSize: 13, fontWeight: bold ? '700' : '400' }}>{a}</T>
      <T style={{ fontSize: 13, fontWeight: bold ? '700' : '400', color: color ?? colors.ink }}>{b}</T>
    </View>
  );
}

export const st = StyleSheet.create({
  page: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 24, fontWeight: '800' },
  h2: { fontSize: 15, fontWeight: '800' },
  big: { fontSize: 28, fontWeight: '800' },
  muted: { fontSize: 12, color: colors.muted },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 14, gap: 4, ...shadow },
  input: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 16, textAlign: 'right', writingDirection: 'rtl', borderWidth: 1, borderColor: colors.line },
  label: { fontSize: 12, fontWeight: '700', color: '#55525a', marginTop: 4 },
});
