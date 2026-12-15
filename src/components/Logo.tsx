import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { T } from './ui';

/** Brand green of the Tachlit logo (opening sketch 2). */
export const BRAND_GREEN = '#4FD18B';

/** The Tachlit mark: a green ring closed by a green check. */
export function LogoMark({ size = 80 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 80 80" accessibilityLabel="לוגו Tachlit">
      <Circle cx={40} cy={40} r={34} stroke={BRAND_GREEN} strokeWidth={5} fill="none" />
      <Path d="M25 41l10 10 20-22" stroke={BRAND_GREEN} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** Mark with the black "Tachlit" wordmark under it. */
export function Logo({ size = 80 }: { size?: number }) {
  return (
    <View style={{ alignItems: 'center', gap: size * 0.18 }}>
      <LogoMark size={size} />
      <T style={{ fontSize: size * 0.33, fontWeight: '800', color: '#141418', textAlign: 'center' }}>Tachlit</T>
    </View>
  );
}
