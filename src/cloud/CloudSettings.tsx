import React, { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { Btn, Row, T } from '../components/ui';
import { colors } from '../theme';
import { useCloud } from './cloud';

const input = { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 15, borderWidth: 1, borderColor: colors.line, textAlign: 'left' as const };

const STATUS: Record<string, string> = { off: 'לא מחובר', 'signed-out': 'צריך להתחבר', syncing: 'מסנכרן...', synced: 'מסונכרן', error: 'שגיאה' };

export function CloudSettings() {
  const cloud = useCloud();
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState<string>();
  useEffect(() => { setUrl(cloud.config?.url ?? ''); setKey(cloud.config?.anonKey ?? ''); }, [cloud.config]);

  return (
    <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 12, gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T style={{ fontWeight: '700' }}>גיבוי וסנכרון</T>
        <T style={{ fontSize: 12, color: cloud.status === 'error' ? '#c0392b' : colors.muted }}>{STATUS[cloud.status]}</T>
      </Row>
      {!cloud.config && (
        <>
          <T style={{ fontSize: 12, color: colors.muted }}>כתובת הפרויקט ומפתח anon מ-Supabase (Project Settings → API).</T>
          <TextInput value={url} onChangeText={setUrl} placeholder="https://xxxx.supabase.co" autoCapitalize="none" style={input} placeholderTextColor={colors.muted} />
          <TextInput value={key} onChangeText={setKey} placeholder="anon public key" autoCapitalize="none" style={input} placeholderTextColor={colors.muted} />
          <Btn label="שמור" onPress={() => { if (/^https:\/\/.+/.test(url.trim()) && key.trim()) cloud.setConfig({ url: url.trim().replace(/\/$/, ''), anonKey: key.trim() }); }} />
        </>
      )}
      {cloud.config && !cloud.session && (
        <>
          <TextInput value={email} onChangeText={setEmail} placeholder="אימייל" autoCapitalize="none" keyboardType="email-address" style={input} placeholderTextColor={colors.muted} />
          <TextInput value={pw} onChangeText={setPw} placeholder="סיסמה" secureTextEntry style={input} placeholderTextColor={colors.muted} />
          <Row style={{ gap: 8 }}>
            <Btn label="התחבר" style={{ flex: 1 }} onPress={async () => setMsg(await cloud.signIn(email.trim(), pw))} />
            <Btn dark={false} label="הרשמה" style={{ flex: 1 }} onPress={async () => setMsg(await cloud.signUp(email.trim(), pw))} />
          </Row>
          <Btn dark={false} label="החלף פרויקט" onPress={() => cloud.setConfig(undefined)} />
        </>
      )}
      {cloud.session && (
        <>
          <T style={{ fontSize: 13 }}>{cloud.session.user.email}</T>
          <T style={{ fontSize: 12, color: colors.muted }}>
            {cloud.lastSync ? `סנכרון אחרון ${new Date(cloud.lastSync).toLocaleString('he-IL', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}` : ''}
          </T>
          {cloud.needsKey ? (
            <>
              <T style={{ fontSize: 13, fontWeight: '700' }}>{cloud.oauth ? (cloud.hasBackup ? 'הגיבוי הקודם נעול. הזן פעם אחת את סיסמת ההצפנה שבחרת' : 'בחר סיסמת הצפנה לגיבוי (10 תווים לפחות, אותיות ומספרים)') : 'צריך את הסיסמה פעם אחת כדי לפתוח את הגיבוי במכשיר הזה'}</T>
              <TextInput value={pw} onChangeText={setPw} placeholder="סיסמה" secureTextEntry style={input} placeholderTextColor={colors.muted} />
              <Btn label="פתח" onPress={async () => { setMsg(await (cloud.oauth ? cloud.setPassphrase(pw) : cloud.unlock(pw))); setPw(''); }} />
            </>
          ) : (
            <T style={{ fontSize: 12, color: colors.muted }}>הכול מוצפן לפני שהוא עולה. השרת רואה רק ג׳יבריש, והמפתח נשאר אצלך. הערות על אנשים ונתוני בריאות לא עולים בכלל.</T>
          )}
          <Row style={{ gap: 8 }}>
            <Btn label="סנכרן עכשיו" style={{ flex: 1 }} onPress={cloud.syncNow} />
            <Btn dark={false} label="התנתק" style={{ flex: 1 }} onPress={cloud.signOut} />
          </Row>
        </>
      )}
      {(msg || cloud.error) && <T style={{ fontSize: 12, color: '#c0392b' }}>{msg ?? cloud.error}</T>}
    </View>
  );
}
