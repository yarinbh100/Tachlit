import React, { useState } from 'react';
import { useQuick } from '../components/quick';
import { ScrollView, View } from 'react-native';
import { Chip } from '../components/ui';
import { Analysis } from './Analysis';
import { MoneyHome, QuickEntry } from './Home';
import { Invest } from './Invest';
import { FixedList, TxList } from './Lists';
import { Challenge, Gifts, JuiceLab, MoneySettings, WhatIf } from './More';
import { st } from './ui';
import { UnderlineTabs } from '../components/UnderlineTabs';

const TABS = [
  { k: 'home', l: 'בית' }, { k: 'tx', l: 'תנועות' }, { k: 'fixed', l: 'קבועות' }, { k: 'analysis', l: 'ניתוח' }, { k: 'invest', l: 'השקעות' },
  { k: 'gifts', l: 'אירועים' }, { k: 'juice', l: 'Juice Lab' }, { k: 'whatif', l: 'מה אם' }, { k: 'challenge', l: 'אתגר' }, { k: 'settings', l: 'הגדרות' },
];

export function MoneyScreen() {
  const [tab, setTab] = useState('home');
  const [add, setAdd] = useState(false);
  useQuick('money:add', () => setAdd(true));
  useQuick('money:tx', () => setTab('tx'));
  return (
    <View style={{ flex: 1 }}>
      <UnderlineTabs tabs={TABS} value={tab} onChange={setTab} color="#0e7c66" />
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
      <QuickEntry visible={add} onClose={() => setAdd(false)} />
    </View>
  );
}
