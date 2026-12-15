import React from 'react';
import { Pressable, StyleSheet, Text, TextProps, View, ViewStyle } from 'react-native';
import { colors } from '../theme';

/** Hebrew text: right aligned, RTL. */
export function T({ style, ...p }: TextProps) {
  return <Text {...p} style={[s.t, style]} />;
}

export function Row({ style, children }: { style?: ViewStyle | ViewStyle[]; children: React.ReactNode }) {
  return <View style={[s.row, style as ViewStyle]}>{children}</View>;
}

export function Chip({ label, active, color, onPress }: { label: string; active?: boolean; color?: string; onPress?: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={[s.chip, active && { backgroundColor: color ?? colors.ink, borderColor: color ?? colors.ink }]}
    >
      <T style={[s.chipT, active && { color: '#fff' }]}>{label}</T>
    </Pressable>
  );
}

export function Btn({ label, onPress, dark = true, style }: { label: string; onPress: () => void; dark?: boolean; style?: ViewStyle }) {
  return (
    <Pressable onPress={onPress} style={[s.btn, !dark && s.btnLight, style]}>
      <T style={[s.btnT, !dark && { color: colors.ink }]}>{label}</T>
    </Pressable>
  );
}

const s = StyleSheet.create({
  t: { textAlign: 'right', writingDirection: 'rtl', color: colors.ink, fontSize: 14 },
  row: { flexDirection: 'row-reverse', alignItems: 'center' },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: '#fff' },
  chipT: { fontSize: 13 },
  btn: { backgroundColor: colors.ink, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
  btnLight: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line },
  btnT: { color: '#fff', fontWeight: '700', fontSize: 15, textAlign: 'center' },
});
