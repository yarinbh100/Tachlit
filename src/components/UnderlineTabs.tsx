import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { T } from './ui';

type Tab = { k: string; l: string };

/**
 * Compact text tabs with an underline on the active one.
 * Tabs size to their words, so more of them fit; extra ones scroll sideways (RTL).
 */
export function UnderlineTabs({ tabs, value, onChange, color }: { tabs: Tab[]; value: string; onChange: (k: string) => void; color: string }) {
  return (
    <View style={{ flexShrink: 0, borderBottomWidth: 1, borderBottomColor: '#E3DFD6' }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 0, transform: [{ scaleX: -1 }] }}
        contentContainerStyle={{ paddingHorizontal: 6 }}
        accessibilityRole="tablist"
      >
        {tabs.map((t) => {
          const on = t.k === value;
          return (
            <Pressable
              key={t.k}
              onPress={() => onChange(t.k)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={{ transform: [{ scaleX: -1 }], height: 40, paddingHorizontal: 10, justifyContent: 'center', borderBottomWidth: 2.5, borderBottomColor: on ? color : 'transparent', marginBottom: -1 }}
            >
              <T style={{ fontSize: 14, fontWeight: on ? '800' : '500', color: on ? color : '#55525A' }} numberOfLines={1}>{t.l}</T>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
