import React from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { colors } from '../theme';
import { AddMark } from './AddMark';
import { T } from './ui';

/** `mark`: an "add" window. White, with the Tachlit mark drawing itself at the top and breathing while you type. */
export function Sheet({ visible, onClose, title, children, mark }: { visible: boolean; onClose: () => void; title?: string; children: React.ReactNode; mark?: boolean }) {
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

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,.3)' },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: '85%', width: '100%', maxWidth: 520, alignSelf: 'center' },
  grip: { width: 40, height: 4, borderRadius: 2, backgroundColor: '#d6d1c6', alignSelf: 'center', marginBottom: 12 },
  title: { fontSize: 19, fontWeight: '700', marginBottom: 6 },
  white: { backgroundColor: '#fff' },
  markTitle: { fontSize: 22, fontWeight: '800', marginBottom: 10 },
});
