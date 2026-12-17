import React from 'react';
import { StyleProp, Text, TextStyle, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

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
      <Wordmark size={size * 0.33} />
    </View>
  );
}

/**
 * The name as a wordmark (17/12): "Tachlit" where the dot of the i is the small green ring with its check,
 * and a green full stop at the end. Letters are split so animated places (the add window) can fade each one.
 */
export const WORD_LETTERS = ['T', 'a', 'c', 'h', 'l', 'ı', 't'] as const;
const LH = 1.2; // line height, in font sizes
const BASE = 0.245; // baseline above the bottom of the line, in font sizes

/** One letter of the wordmark. The dotless i carries the small mark above it. */
export function WordLetter({ c, fs, style, markOpacity = 1 }: { c: string; fs: number; style?: StyleProp<TextStyle>; markOpacity?: number }) {
  const t = <Text style={[{ fontSize: fs, lineHeight: fs * LH }, style]}>{c}</Text>;
  if (c !== 'ı') return t;
  const ms = Math.round(fs * 0.5);
  return (
    <View>
      {t}
      <View pointerEvents="none" style={{ position: 'absolute', left: -ms, right: -ms, bottom: fs * (BASE + 0.6), alignItems: 'center', opacity: markOpacity }}>
        <Svg width={ms} height={ms} viewBox="0 0 80 80">
          <Circle cx={40} cy={40} r={34} stroke={BRAND_GREEN} strokeWidth={8} fill="none" />
          <Path d="M25 41l10 10 20-22" stroke={BRAND_GREEN} strokeWidth={10} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      </View>
    </View>
  );
}

/** The green full stop after the name. */
export function WordDot({ fs, opacity = 1 }: { fs: number; opacity?: number }) {
  const d = fs * 0.17;
  return <View style={{ width: d, height: d, borderRadius: d / 2, backgroundColor: BRAND_GREEN, marginLeft: fs * 0.05, marginBottom: fs * BASE, opacity }} />;
}

/** The whole wordmark, still. */
export function Wordmark({ size = 34, color = '#141418', weight = '800', letterSpacing = -0.3 }: { size?: number; color?: string; weight?: TextStyle['fontWeight']; letterSpacing?: number }) {
  return (
    <View style={{ flexDirection: 'row', direction: 'ltr', alignItems: 'flex-end', alignSelf: 'center' } as any} accessibilityLabel="Tachlit">
      {WORD_LETTERS.map((c, i) => <WordLetter key={i} c={c} fs={size} style={{ fontWeight: weight, color, letterSpacing }} />)}
      <WordDot fs={size} />
    </View>
  );
}
