import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { T } from './ui';

export function Ring({ value, target, color, size = 46, label, text, onPress, onLongPress }: {
  value: number; target: number; color: string; size?: number; label?: string; text?: string; onPress?: () => void; onLongPress?: () => void;
}) {
  const sw = size * 0.13;
  const r = (size - sw) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(1, target ? value / target : 0);
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={{ alignItems: 'center', gap: 3 }}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
          <Circle cx={size / 2} cy={size / 2} r={r} stroke="#ece8df" strokeWidth={sw} fill="none" />
          {p > 0 && <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={sw} fill="none" strokeDasharray={`${c * p} ${c}`} strokeLinecap="round" />}
        </Svg>
        <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' } as any}>
          <T style={{ fontSize: size * 0.24, fontWeight: '700', textAlign: 'center' }}>{text ?? (target > 1 ? `${value}/${target}` : p >= 1 ? '✓' : '')}</T>
        </View>
      </View>
      {label ? <T style={{ fontSize: 10, textAlign: 'center' }} numberOfLines={1}>{label}</T> : null}
    </Pressable>
  );
}
