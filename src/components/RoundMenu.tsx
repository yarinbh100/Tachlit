import React, { useEffect, useRef } from 'react';
import { Animated, Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import type { Person } from '../store/types';
import { useStore } from '../store/store';
import type { Task } from '../store/types';
import { colors, Priority, worlds } from '../theme';
import { T } from './ui';

type Item = { key: string; label: string; icon: string; color?: string; onPress: () => void };

/**
 * Long-press menu, round (approved): the task sits in the middle and the actions ring around it,
 * opening with a short spring.
 */
export function RoundMenu({ task, onClose, onEdit, onPickDate, onBreakdown, onWaiting }: {
  task?: Task; onClose: () => void; onEdit: () => void; onPickDate: () => void; onBreakdown?: () => void; onWaiting?: () => void;
}) {
  const { state, today, tomorrow, dispatch } = useStore();
  const open = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (task) {
      open.setValue(0);
      Animated.spring(open, { toValue: 1, friction: 6, tension: 90, useNativeDriver: true }).start();
    }
  }, [task?.id]);
  if (!task) return null;
  const nextPri = (((task.priority + 1) % 3) as Priority);
  const items: Item[] = [
    { key: 'tomorrow', label: 'עשה מחר', icon: '→', color: '#7A55C8', onPress: () => { dispatch({ type: 'moveTask', id: task.id, date: tomorrow }); onClose(); } },
    { key: 'date', label: 'תאריך', icon: '📅', onPress: onPickDate },
    { key: 'edit', label: 'עריכה', icon: '✎', onPress: onEdit },
    { key: 'pri', label: ['נמוך', 'גבוה', 'גבוה מאוד'][nextPri], icon: ['·', '!', '!!'][nextPri], color: nextPri === 2 ? '#E5484D' : nextPri === 1 ? '#E8A33B' : undefined, onPress: () => { dispatch({ type: 'updateTask', id: task.id, patch: { priority: nextPri } }); onClose(); } },
    ...(waFor(state.people.find((p) => p.id === task.personId)) ? [{ key: 'wa', label: 'וואטסאפ', icon: '💬', color: '#25A35A', onPress: () => {
      const p = state.people.find((x) => x.id === task.personId)!;
      Linking.openURL(waFor(p, `היי ${p.name}, לגבי "${task.title}"`)!);
      dispatch({ type: 'touchPerson', id: p.id, date: today });
      onClose();
    } }] : []),
    ...(onWaiting ? [{ key: 'wait', label: 'ממתין ל...', icon: '⏳', onPress: onWaiting }] : []),
    ...(onBreakdown ? [{ key: 'ai', label: 'פרק (AI)', icon: '✦', onPress: onBreakdown }] : []),
    { key: 'del', label: 'מחק', icon: '✕', color: '#E5484D', onPress: () => { dispatch({ type: 'deleteTask', id: task.id }); onClose(); } },
  ];
  const R = 118;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="סגור תפריט">
        <View style={s.stage}>
          <Animated.View style={[s.center, { transform: [{ scale: open.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }], borderColor: worlds[task.world].color }]}>
            <T style={{ fontWeight: '800', fontSize: 14, textAlign: 'center' }} numberOfLines={3}>{task.title}</T>
            <T style={{ fontSize: 11, color: colors.muted, textAlign: 'center', marginTop: 4 }}>{worlds[task.world].label}</T>
          </Animated.View>
          {items.map((it, i) => {
            const a = (-Math.PI / 2) + (i * 2 * Math.PI) / items.length;
            const x = Math.cos(a) * R;
            const y = Math.sin(a) * R;
            return (
              <Animated.View key={it.key} style={[s.item, { opacity: open, transform: [{ translateX: Animated.multiply(open, -x) }, { translateY: Animated.multiply(open, y) }] }]}>
                <Pressable onPress={it.onPress} style={[s.btn, it.color ? { backgroundColor: it.color } : null]} accessibilityRole="button" accessibilityLabel={it.label}>
                  <T style={{ fontSize: 18, textAlign: 'center', color: it.color ? '#fff' : colors.ink, fontWeight: '800' }}>{it.icon}</T>
                </Pressable>
                <T style={s.label}>{it.label}</T>
              </Animated.View>
            );
          })}
        </View>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,20,24,.55)', alignItems: 'center', justifyContent: 'center' },
  stage: { width: 320, height: 320, alignItems: 'center', justifyContent: 'center' },
  center: { width: 132, height: 132, borderRadius: 66, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', padding: 14, borderWidth: 4 },
  item: { position: 'absolute', alignItems: 'center', width: 80 },
  btn: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  label: { color: '#fff', fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 4 },
});

/** wa.me link for an Israeli or international number, with an optional ready text. */
export function waFor(p?: Person, text?: string): string | undefined {
  const phone = p?.phone?.replace(/[^\d+]/g, '');
  if (!phone) return undefined;
  const n = phone.startsWith('0') ? '972' + phone.slice(1) : phone.replace('+', '');
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
