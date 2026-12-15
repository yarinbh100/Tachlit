import React from 'react';
import { View } from 'react-native';
import { T } from '../components/ui';
import { Card, st } from '../money/ui';
import { formatDM } from '../store/dates';
import { academicNow } from './academic';
import type { StudyState } from './types';

const KIND = { off: 'אין לימודים', short: 'יום מקוצר', makeup: 'השלמה', exams: 'בחינות', mark: '' } as const;

/** Where I am in the academic year, and the next special day for my track. */
export function AcademicStrip({ s, today }: { s: StudyState; today: string }) {
  const a = s.academic;
  const now = academicNow(a, today);
  if (!a || !now) return null;
  const next = a.days.find((d) => (d.track === 'all' || d.track === a.track) && d.kind !== 'exams' && (d.to ?? d.date) >= today);
  return (
    <Card>
      {'week' in now ? (
        <>
          <T style={{ fontWeight: '800', fontSize: 15 }}>סמסטר {now.semester}׳{now.week ? ` · שבוע ${now.week} מתוך ${now.teachWeeks}` : ''}</T>
          {now.inExams ? <T style={st.muted}>תקופת בחינות</T>
            : now.daysToExams !== undefined && <T style={st.muted}>הבחינות מתחילות בעוד {now.daysToExams} ימים ({'\u2066'}{formatDM(now.examsStart!)}{'\u2069'}){now.end ? ` · סיום לימודים ${formatDM(now.end)}` : ''}</T>}
        </>
      ) : (
        <T style={{ fontWeight: '800', fontSize: 15 }}>סמסטר {now.semester}׳ נפתח בעוד {now.startsIn} ימים</T>
      )}
      {next && (
        <View style={{ marginTop: 6, flexDirection: 'row-reverse', gap: 6, alignItems: 'center' }}>
          <T style={{ fontSize: 12.5, color: '#55525a' }}>הבא: {formatDM(next.date)} · {KIND[next.kind]}{next.until ? ` עד ${next.until}` : ''} · {next.label}</T>
        </View>
      )}
    </Card>
  );
}
