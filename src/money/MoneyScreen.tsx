import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Chip } from '../components/ui';
import { Analysis } from './Analysis';
import { MoneyHome } from './Home';
import { Invest } from './Invest';
import { FixedList, TxList } from './Lists';
import { Challenge, Gifts, JuiceLab, MoneySettings, WhatIf } from './More';
import { st } from './ui';

const TABS = [
  { k: 'home', l: 'בית' }, { k: 'tx', l: 'תנועות' }, { k: 'fixed', l: 'קבועות' }, { k: 'analysis', l: 'ניתוח' }, { k: 'invest', l: 'השקעות' },
  { k: 'gifts', l: 'אירועים' }, { k: 'juice', l: 'Juice Lab' }, { k: 'whatif', l: 'מה אם' }, { k: 'challenge', l: 'אתגר' }, { k: 'settings', l: 'הגדרות' },
];

export function MoneyScreen() {
  const [tab, setTab] = useState('home');
  return (
    <View style={{ flex: 1 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0, transform: [{ scaleX: -1 }] }} contentContainerStyle={{ gap: 6, paddingHorizontal: 10, paddingVertical: 8, alignItems: 'center' }}>
        {TABS.map((t) => <View key={t.k} style={{ transform: [{ scaleX: -1 }] }}><Chip label={t.l} active={tab === t.k} color="#0e7c66" onPress={() => setTab(t.k)} /></View>)}
      </ScrollView>
      <ScrollView contentContainerStyle={st.page} keyboardShouldPersistTaps="handled">
        {tab === 'home' && <MoneyHome go={setTab} />}
        {tab === 'tx' && <TxList />}
        {tab === 'fixed' && <FixedList />}
        {tab === 'analysis' && <Analysis />}
        {tab === 'invest' && <Invest />}
        {tab === 'gifts' && <Gifts />}
        {tab === 'juice' && <JuiceLab />}
        {tab === 'whatif' && <WhatIf />}
        {tab === 'challenge' && <Challenge />}
        {tab === 'settings' && <MoneySettings />}
        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}
