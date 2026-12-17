import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFonts } from 'expo-font';
import { FrankRuhlLibre_900Black } from '@expo-google-fonts/frank-ruhl-libre/900Black';
import { colors } from '../theme';
import { AddMark, useMarkListening } from './AddMark';
import { T } from './ui';

/**
 * `mark`: an "add" window. White, with the Tachlit mark drawing itself at the top and breathing while you type.
 * `glass` (17/12): a floating see-through window for editing. The mark draws itself, "Tachlit" is written beside it
 * with a green pen, the title is set in the serif of the day header, and what is under the window shows through.
 */
export function Sheet({ visible, onClose, title, children, mark, glass }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode; mark?: boolean; glass?: boolean }) {
  if (glass) return <GlassSheet visible={visible} onClose={onClose} title={title}>{children}</GlassSheet>;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={s.backdrop} onPress={onClose} />
        <View style={[s.sheet, mark && s.white]}>
          <View style={s.grip} />
          {mark ? <View style={{ alignItems: 'center', marginBottom: 8 }}><AddMark size={44} /></View> : null}
          {title ? <T style={[s.title, mark && s.markTitle]}>{title}</T> : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10, paddingBottom: 24 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function GlassSheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  useFonts({ FrankRuhlLibre_900Black });
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={[s.backdrop, s.clear]} onPress={onClose} accessibilityLabel="סגירה" />
        <View style={[s.glass, GLASS]}>
          {Platform.OS === 'web' && <View pointerEvents="none" style={[StyleSheet.absoluteFill, SHEEN]} />}
          <View style={s.gTop}>
            {visible && <AddMark size={32} inline />}
            <Pressable onPress={onClose} style={s.x} accessibilityRole="button" accessibilityLabel="סגירה" hitSlop={10}>
              <Text style={{ fontSize: 13, color: colors.ink }}>✕</Text>
            </Pressable>
          </View>
          {title ? <GlassTitle title={title} /> : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 10, paddingBottom: 4 }} showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function GlassTitle({ title }: { title: string }) {
  const on = useMarkListening();
  return (
    <View style={s.gTitle}>
      <T style={s.serif}>{title}</T>
      {on && <T style={s.listen} accessibilityLiveRegion="polite">מקשיב</T>}
    </View>
  );
}

const web = Platform.OS === 'web';
/** See-through glass: the screen behind shows blurred, with a light edge on top. */
export const GLASS: any = web
  ? { backgroundColor: 'rgba(255,255,255,0.34)', backdropFilter: 'blur(14px) saturate(2)', WebkitBackdropFilter: 'blur(14px) saturate(2)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.75)', boxShadow: 'inset 0 1.5px 0 rgba(255,255,255,0.95), inset 0 -1px 0 rgba(255,255,255,0.4), 0 30px 60px -20px rgba(11,61,37,0.35)' }
  : { backgroundColor: 'rgba(255,255,255,0.95)', shadowColor: '#0B3D25', shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 8 };
/** A diagonal shine across the glass, like a reflection. */
const SHEEN: any = { borderRadius: 36, backgroundImage: 'linear-gradient(115deg, rgba(255,255,255,.55) 0%, rgba(255,255,255,0) 28%, rgba(255,255,255,0) 62%, rgba(255,255,255,.28) 78%, rgba(255,255,255,0) 92%)' };
/** Inner fields on glass: half see-through. */
export const ON_GLASS = { backgroundColor: web ? 'rgba(255,255,255,0.55)' : '#fff' };

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,.3)' },
  clear: { backgroundColor: 'rgba(20,20,24,.08)' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: '85%', width: '100%', maxWidth: 520, alignSelf: 'center' },
  grip: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#d6d1c6', alignSelf: 'center', marginBottom: 12 },
  title: { fontSize: 19, fontWeight: '700', marginBottom: 6 },
  white: { backgroundColor: '#fff' },
  markTitle: { fontSize: 22, fontWeight: '800', marginBottom: 10 },
  glass: { position: 'absolute', left: 8, right: 8, bottom: web ? ('calc(8px + env(safe-area-inset-bottom))' as any) : 12, maxHeight: '90%', maxWidth: 520, alignSelf: 'center', marginHorizontal: 'auto', borderRadius: 36, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, overflow: 'hidden' } as any,
  gTop: { alignItems: 'center', justifyContent: 'center', minHeight: 40, marginBottom: 2 },
  x: { position: 'absolute', left: 0, top: 4, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center' },
  gTitle: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, marginBottom: 8 },
  serif: { fontSize: 22, lineHeight: 28, fontFamily: 'FrankRuhlLibre_900Black', fontWeight: web ? '900' : undefined },
  listen: { fontSize: 12.5, color: '#16794A', fontWeight: '700' },
});
