import React, { useEffect, useRef } from 'react';
import { Animated, Linking, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { formatDM } from '../store/dates';
import type { Person } from '../store/types';
import { useStore } from '../store/store';
import type { Task } from '../store/types';
import { colors, Priority, worlds } from '../theme';
import { T } from './ui';

type Item = { key: string; label: string; icon: IconName; red?: boolean; onPress: () => void };
type IconName = 'tom' | 'cal' | 'edit' | 'flag' | 'done' | 'wait' | 'split' | 'wa' | 'del';

/** Thin line icons for the menu (no emoji). */
function MenuIcon({ name, color }: { name: IconName; color: string }) {
  const p = { stroke: color, strokeWidth: 1.9, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      {name === 'tom' && <Path d="M4 17h16M7 13a5 5 0 0 1 10 0M12 4v3M5.6 6.6l1.4 1.4M18.4 6.6 17 8" {...p} />}
      {name === 'cal' && (<><Rect x={4} y={5} width={16} height={15} rx={3} {...p} /><Path d="M4 10h16M9 3v4M15 3v4" {...p} /></>)}
      {name === 'edit' && <Path d="M5 19h4L19 9l-4-4L5 15zM13.5 6.5l4 4" {...p} />}
      {name === 'flag' && <Path d="M6 21V4M6 4h11l-2 4 2 4H6" {...p} />}
      {name === 'done' && (<><Circle cx={12} cy={12} r={9} {...p} /><Path d="m8 12 3 3 5-6" {...p} /></>)}
      {name === 'wait' && <Path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9s8 4 8 9" {...p} />}
      {name === 'split' && (<><Path d="M9 6h11M9 12h11M9 18h11" {...p} /><Circle cx={4.5} cy={6} r={1} {...p} /><Circle cx={4.5} cy={12} r={1} {...p} /><Circle cx={4.5} cy={18} r={1} {...p} /></>)}
      {name === 'wa' && <Path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" {...p} />}
      {name === 'del' && <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" {...p} />}
    </Svg>
  );
}

/**
 * Long-press menu, round glass (approved 17/12, sketch 2): the task sits in a glass circle in the middle
 * and the actions open around it, each a glass bubble with a thin icon and its name under it.
 */
export function RoundMenu({ task, onClose, onEdit, onPickDate, onBreakdown, onWaiting }: {
  task?: Task; onClose: () => void; onEdit: () => void; onPickDate: () => void; onBreakdown?: () => void; onWaiting?: () => void;
}) {
  const { state, today, tomorrow, dispatch } = useStore();
  const open = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (task) {
      open.setValue(0);
      Animated.spring(open, { toValue: 1, friction: 7, tension: 80, useNativeDriver: true }).start();
    }
  }, [task?.id]);
  if (!task) return null;
  const nextPri = (((task.priority + 1) % 3) as Priority);
  const person = state.people.find((p) => p.id === task.personId);
  const items: Item[] = [
    { key: 'tomorrow', label: 'למחר', icon: 'tom', onPress: () => { dispatch({ type: 'moveTask', id: task.id, date: tomorrow }); onClose(); } },
    { key: 'date', label: 'תאריך', icon: 'cal', onPress: onPickDate },
    { key: 'edit', label: 'עריכה', icon: 'edit', onPress: onEdit },
    { key: 'pri', label: nextPri === 0 ? 'עדיפות רגילה' : nextPri === 1 ? 'עדיפות גבוהה' : 'דחוף', icon: 'flag', onPress: () => { dispatch({ type: 'updateTask', id: task.id, patch: { priority: nextPri } }); onClose(); } },
    { key: 'done', label: task.done ? 'להחזיר' : 'סיימתי', icon: 'done', onPress: () => { dispatch({ type: 'toggleTask', id: task.id }); onClose(); } },
    ...(waFor(person) ? [{ key: 'wa', label: 'וואטסאפ', icon: 'wa' as IconName, onPress: () => {
      Linking.openURL(waFor(person, `היי ${person!.name}, לגבי "${task.title}"`)!);
      dispatch({ type: 'touchPerson', id: person!.id, date: today });
      onClose();
    } }] : []),
    ...(onWaiting ? [{ key: 'wait', label: 'ממתין ל...', icon: 'wait' as IconName, onPress: onWaiting }] : []),
    ...(onBreakdown ? [{ key: 'split', label: 'לפרק לשלבים', icon: 'split' as IconName, onPress: onBreakdown }] : []),
    { key: 'del', label: 'מחיקה', icon: 'del', red: true, onPress: () => { dispatch({ type: 'deleteTask', id: task.id }); onClose(); } },
  ];
  const R = 124;
  const when = `${task.date === today ? 'היום' : task.date === tomorrow ? 'מחר' : formatDM(task.date)}${task.hour !== undefined ? ` · ${String(task.hour).padStart(2, '0')}:${String(task.minute ?? 0).padStart(2, '0')}` : ''}`;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[s.backdrop, BACK]} onPress={onClose} accessibilityLabel="סגור תפריט">
        <View style={s.stage}>
          <Animated.View style={[s.center, GLASS, { transform: [{ scale: open.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}>
            <View style={[s.dot, { backgroundColor: worlds[task.world].color }]} />
            <T style={s.title} numberOfLines={3}>{task.title}</T>
            <T style={s.when}>{when}</T>
          </Animated.View>
          {items.map((it, i) => {
            const a = (-Math.PI / 2) + (i * 2 * Math.PI) / items.length;
            const x = Math.cos(a) * R;
            const y = Math.sin(a) * R;
            const color = it.red ? '#E5484D' : colors.ink;
            return (
              <Animated.View key={it.key} style={[s.item, { opacity: open, transform: [{ translateX: Animated.multiply(open, -x) }, { translateY: Animated.multiply(open, y) }, { scale: open.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}>
                <Pressable onPress={it.onPress} style={[s.btn, GLASS]} accessibilityRole="button" accessibilityLabel={it.label}>
                  <MenuIcon name={it.icon} color={color} />
                </Pressable>
                <T style={[s.label, it.red && { color }]} numberOfLines={2}>{it.label}</T>
              </Animated.View>
            );
          })}
        </View>
      </Pressable>
    </Modal>
  );
}

const web = Platform.OS === 'web';
const GLASS: any = web
  ? { backgroundColor: 'rgba(255,255,255,0.55)', backdropFilter: 'blur(22px) saturate(1.9)', WebkitBackdropFilter: 'blur(22px) saturate(1.9)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.9)', boxShadow: 'inset 0 1px 0 #fff, 0 18px 40px -18px rgba(11,61,37,0.35)' }
  : { backgroundColor: 'rgba(255,255,255,0.94)', shadowColor: '#0B3D25', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 };
const BACK: any = web
  ? { backgroundColor: 'rgba(255,255,255,0.28)', backdropFilter: 'blur(10px) saturate(1.2)', WebkitBackdropFilter: 'blur(10px) saturate(1.2)' }
  : { backgroundColor: 'rgba(245,245,243,0.9)' };

const s = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stage: { width: 340, height: 340, alignItems: 'center', justifyContent: 'center' },
  center: { width: 148, height: 148, borderRadius: 74, alignItems: 'center', justifyContent: 'center', padding: 16, gap: 3 },
  dot: { width: 8, height: 8, borderRadius: 4, marginBottom: 2 },
  title: { fontWeight: '800', fontSize: 15, textAlign: 'center', lineHeight: 19 },
  when: { fontSize: 12, color: colors.muted, textAlign: 'center' },
  item: { position: 'absolute', alignItems: 'center', width: 84 },
  btn: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  label: { color: colors.ink, fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 4 },
});

/** wa.me link for an Israeli or international number, with an optional ready text. */
export function waFor(p?: Person, text?: string): string | undefined {
  const phone = p?.phone?.replace(/[^\d+]/g, '');
  if (!phone) return undefined;
  const n = phone.startsWith('0') ? '972' + phone.slice(1) : phone.replace('+', '');
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
