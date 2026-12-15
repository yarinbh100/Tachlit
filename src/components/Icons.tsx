import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

/** Line icons for the bottom bar. */
export function TabIcon({ name, color, size = 22 }: { name: string; color: string; size?: number }) {
  const p = { stroke: color, strokeWidth: 1.9, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'today' && (<><Circle cx={12} cy={12} r={8.5} {...p} /><Path d="M8.2 12.3l2.6 2.6 5-5.2" {...p} /></>)}
      {name === 'calendar' && (<><Rect x={3.5} y={5} width={17} height={15} rx={3} {...p} /><Path d="M3.5 10h17M8 3v4M16 3v4" {...p} /></>)}
      {name === 'study' && (<><Path d="M2.5 9L12 4.5 21.5 9 12 13.5z" {...p} /><Path d="M6.5 11v4.5c1.5 1.6 3.4 2.4 5.5 2.4s4-.8 5.5-2.4V11" {...p} /></>)}
      {name === 'habits' && (<><Circle cx={12} cy={12} r={8.5} {...p} /><Path d="M12 3.5a8.5 8.5 0 018.5 8.5" {...p} strokeWidth={3} /></>)}
      {name === 'money' && (<><Rect x={3} y={6} width={18} height={13} rx={3} {...p} /><Path d="M3 10h18M16 14.5h2" {...p} /></>)}
      {name === 'health' && <Path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0112 7.4 4.3 4.3 0 0119.5 10c0 5.6-7.5 10-7.5 10z" {...p} />}
      {name === 'more' && (<><Circle cx={6} cy={12} r={1.4} fill={color} /><Circle cx={12} cy={12} r={1.4} fill={color} /><Circle cx={18} cy={12} r={1.4} fill={color} /></>)}
    </Svg>
  );
}
