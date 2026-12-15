import React from 'react';
import { View } from 'react-native';
import { T } from './ui';

/** Hourly load 07-23. Shade = planned minutes in that hour; past hours are dimmed; current hour gets a marker. */
export function HeatStrip({ slots, nowHour, color = '#E07A2E', height = 14, labels = true }: { slots: number[]; nowHour?: number; color?: string; height?: number; labels?: boolean }) {
  return (
    <View>
      <View style={{ flexDirection: 'row-reverse', gap: 2 }}>
        {slots.map((m, i) => {
          const h = i + 7;
          const a = m === 0 ? 0.08 : 0.25 + 0.75 * Math.min(1, m / 60);
          return (
            <View key={i} style={{ flex: 1, height, borderRadius: 3, backgroundColor: color, opacity: nowHour !== undefined && h < nowHour ? a * 0.4 : a, borderWidth: h === nowHour ? 1.5 : 0, borderColor: '#15151a' }} />
          );
        })}
      </View>
      {labels && (
        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', marginTop: 3 }}>
          {['07', '11', '15', '19', '23'].map((l) => (
            <T key={l} style={{ fontSize: 9, color: '#8a8790' }}>{l}</T>
          ))}
        </View>
      )}
    </View>
  );
}
