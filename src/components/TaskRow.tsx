import React, { useRef } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import type { Task } from '../store/types';
import { colors, worlds } from '../theme';
import { CheckCircle } from './CheckCircle';
import { Row, T } from './ui';

const SHORT = 70;
const LONG = 170;

/**
 * Gestures (approved): tap = edit, swipe left short = tomorrow, long = pick a date,
 * long press = quick menu. Done is only through the circle.
 */
export function TaskRow({ task, personName, compact, onToggle, onTomorrow, onPickDate, onEdit, onMenu }: {
  task: Task; personName?: string; compact?: boolean;
  onToggle: () => void; onTomorrow: () => void; onPickDate: () => void; onEdit: () => void; onMenu: () => void;
}) {
  const x = useRef(new Animated.Value(0)).current;
  // On web a drag ends with a click; ignore taps right after a swipe.
  const lastSwipe = useRef(0);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderMove: (_, g) => {
        lastSwipe.current = Date.now();
        x.setValue(Math.min(0, g.dx));
      },
      onPanResponderRelease: (_, g) => {
        const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
        if (g.dx < -LONG) {
          back();
          onPickDate();
        } else if (g.dx < -SHORT) {
          Animated.timing(x, { toValue: -400, duration: 160, useNativeDriver: true }).start(() => {
            onTomorrow();
            x.setValue(0);
          });
        } else back();
      },
      onPanResponderTerminate: () => Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;

  const hint = x.interpolate({ inputRange: [-LONG - 1, -LONG, -SHORT, 0], outputRange: [1, 1, 0.6, 0] });
  const label = x.interpolate({ inputRange: [-LONG - 1, -LONG], outputRange: [1, 0], extrapolate: 'clamp' });

  return (
    <View style={s.wrap}>
      <Animated.View style={[s.under, { opacity: hint }]}>
        <Animated.Text style={[s.underT, { opacity: label }]}>בחר תאריך</Animated.Text>
        <Animated.Text style={[s.underT, { position: 'absolute', left: 14, opacity: Animated.subtract(1, label) }]}>מחר</Animated.Text>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateX: x }] }} {...pan.panHandlers}>
        <Pressable onPress={() => Date.now() - lastSwipe.current > 400 && onEdit()} onLongPress={onMenu} delayLongPress={350} style={[s.row, compact && { paddingVertical: 8, paddingHorizontal: 8, backgroundColor: '#FAF9F6' }]} accessibilityHint="החלקה שמאלה: למחר. לחיצה ארוכה: תפריט">
          <Row style={{ gap: 10 }}>
            <CheckCircle done={task.done} priority={task.priority} onPress={onToggle} size={compact ? 20 : 24} />
            <View style={{ flex: 1 }}>
              <T style={[{ fontSize: compact ? 13 : 15 }, task.done && s.doneT]} numberOfLines={2}>
                {task.title}
              </T>
              {(task.hour !== undefined || personName || task.place || task.postponed > 0 || task.steps || task.hard) && (!compact || task.steps || task.postponed >= 3) ? (
                <T style={[s.meta, task.postponed >= 3 && { color: '#C2410C' }]}>
                  {[task.hard ? 'קשיח' : '', task.steps ? `${task.steps.filter((x) => x.done).length}/${task.steps.length} שלבים` : '', task.hour !== undefined && !compact ? `${String(task.hour).padStart(2, '0')}:${String(task.minute ?? 0).padStart(2, '0')}` : '', !compact ? personName ?? '' : '', !compact ? task.place ?? '' : '', task.postponed > 0 ? `נדחתה ${task.postponed}×` : '']
                    .filter(Boolean)
                    .join(' · ')}
                </T>
              ) : null}
            </View>
            {task.priority > 0 ? <T style={[s.pri, { color: task.priority === 2 ? '#c0392b' : '#E0A82E' }]}>{task.priority === 2 ? '!!' : '!'}</T> : null}
            <View style={[s.dot, { backgroundColor: worlds[task.world].color }]} />
          </Row>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'relative' },
  under: { ...StyleSheet.absoluteFill, backgroundColor: '#7A55C8', borderRadius: 12, justifyContent: 'center', paddingHorizontal: 14 },
  underT: { color: '#fff', fontWeight: '700', fontSize: 13, textAlign: 'left' },
  row: { backgroundColor: colors.card, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  doneT: { textDecorationLine: 'line-through', opacity: 0.45 },
  meta: { fontSize: 11, color: colors.muted, marginTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  pri: { fontWeight: '800', fontSize: 13 },
});
