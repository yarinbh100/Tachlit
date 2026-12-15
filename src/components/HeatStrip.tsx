import React from 'react';
import { Pressable, View } from 'react-native';
import { Row, T } from './ui';

const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

/**
 * Hourly load 07-23 (sketch 2): shade = planned minutes in that hour, past hours dimmed, a marker on
 * the current hour. Free windows show as chips under the strip; a tap adds a task in that window.
 */
export function HeatStrip({ slots, nowHour, color = '#E8743B', height = 16, labels = true, windows, onWindow }: {
  slots: number[]; nowHour?: number; color?: string; height?: number; labels?: boolean;
  windows?: { start: number; end: number }[]; onWindow?: (h: number) => void;
}) {
  return (
    <View accessibilityLabel="פס עומס לפי שעות">
      <View style={{ flexDirection: 'row-reverse', gap: 2 }}>
        {slots.map((m, i) => {
          const h = i + 7;
          const a = m === 0 ? 0.1 : 0.3 + 0.7 * Math.min(1, m / 60);
          const past = nowHour !== undefined && h < nowHour;
          return (
            <View key={i} style={{ flex: 1, height, borderRadius: 4, backgroundColor: m === 0 ? '#D9D4C9' : color, opacity: past ? a * 0.4 : a }}>
              {h === nowHour && <View style={{ position: 'absolute', top: -4, bottom: -4, right: '45%', width: 2, borderRadius: 1, backgroundColor: '#141418' }} />}
            </View>
          );
        })}
      </View>
      {labels && (
        <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between', marginTop: 4 }}>
          {['07', '11', '15', '19', '23'].map((l) => (
            <T key={l} style={{ fontSize: 10, color: '#86838C' }}>{l}</T>
          ))}
        </View>
      )}
      {windows && windows.length > 0 && (
        <Row style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
          <T style={{ fontSize: 11, color: '#86838C' }}>פנוי:</T>
          {windows.slice(0, 4).map((w) => (
            <Pressable key={w.start} onPress={() => onWindow?.(w.start)} accessibilityRole="button" accessibilityLabel={`חלון פנוי ${hh(w.start)} עד ${hh(w.end)}, הוסף משימה`}
              style={{ borderRadius: 999, borderWidth: 1, borderStyle: 'dashed', borderColor: '#34C77B', paddingHorizontal: 9, paddingVertical: 3, backgroundColor: '#EEF9F2' }}>
              <T style={{ fontSize: 11, fontWeight: '700', color: '#1F8A53', writingDirection: 'ltr', textAlign: 'center' }}>+ {hh(w.start)}–{hh(w.end)}</T>
            </Pressable>
          ))}
        </Row>
      )}
    </View>
  );
}
