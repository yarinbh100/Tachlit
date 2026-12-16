import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import * as XLSX from 'xlsx';
import { Sheet } from '../components/Sheet';
import { Btn, Row, T } from '../components/ui';
import { ils } from '../money/logic';
import { useMoney } from '../money/store';
import { categories, incomeCategories } from '../money/types';
import { addDays } from '../store/dates';
import { useStore } from '../store/store';
import type { Task } from '../store/types';
import { colors, Priority, World, worlds } from '../theme';
import { useCloud } from './cloud';

type AiTask = { title: string; world: World; priority: Priority; minutes: number; when: 'today' | 'tomorrow' | 'this_week' | 'later'; person?: string };
type AiTx = { date: string; amount: number; kind: 'expense' | 'income'; merchant: string; category: string; installments?: number };

function Check({ on, onPress, children }: { on: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: '#fff', borderRadius: 12, padding: 10, opacity: on ? 1 : 0.45 }}>
      <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: on ? '#4fd18b' : '#c9c4ba', backgroundColor: on ? '#4fd18b' : 'transparent' }} />
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

function useRun() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>();
  const run = async <T,>(fn: () => Promise<T>) => {
    setBusy(true); setErr(undefined);
    try { return await fn(); } catch (e: any) { setErr(e?.message ?? 'שגיאה'); } finally { setBusy(false); }
  };
  return { busy, err, run };
}

const whenToDate = (w: AiTask['when'], today: string) => (w === 'today' ? today : w === 'tomorrow' ? addDays(today, 1) : w === 'this_week' ? addDays(today, 3) : addDays(today, 7));

/** Tasks proposed by AI (brain dump or breakdown): pick, then add. */
function TaskPicker({ tasks, onAdd, projectId }: { tasks: AiTask[]; onAdd: () => void; projectId?: string }) {
  const { today, dispatch } = useStore();
  const [on, setOn] = useState(tasks.map(() => true));
  return (
    <>
      {tasks.map((t, i) => (
        <Check key={i} on={on[i]} onPress={() => setOn(on.map((x, j) => (j === i ? !x : x)))}>
          <T style={{ fontWeight: '600' }}>{t.title}</T>
          <T style={{ fontSize: 11, color: worlds[t.world]?.color ?? colors.muted }}>
            {worlds[t.world]?.label} · {t.minutes} דק׳ · {{ today: 'היום', tomorrow: 'מחר', this_week: 'השבוע', later: 'בהמשך' }[t.when]}{t.priority ? ` · ${t.priority === 2 ? '!!' : '!'}` : ''}{t.person ? ` · ${t.person}` : ''}
          </T>
        </Check>
      ))}
      <Btn label={`הוסף ${on.filter(Boolean).length} משימות`} onPress={() => {
        tasks.forEach((t, i) => on[i] && dispatch({ type: 'addTask', task: { title: t.title, world: t.world, priority: t.priority, minutes: t.minutes, date: whenToDate(t.when, today), personName: t.person, projectId } }));
        onAdd();
      }} />
    </>
  );
}

export function BrainDump({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const cloud = useCloud();
  const { today } = useStore();
  const [text, setText] = useState('');
  const [tasks, setTasks] = useState<AiTask[]>();
  const { busy, err, run } = useRun();
  const close = () => { setTasks(undefined); setText(''); onClose(); };
  return (
    <Sheet visible={visible} onClose={close} title="שפיכת מוח" mark>
      {!tasks && (
        <>
          <T style={{ fontSize: 12, color: colors.muted }}>לכתוב הכול, בלי סדר. אני אפרק את זה למשימות ואשים כל אחת במקום שלה. אפשר גם להכתיב.</T>
          <TextInput value={text} onChangeText={setText} multiline autoFocus placeholder="צריך להזמין תפוזים, לדבר עם אבי על המשמרות, לסיים את העבודה בסטטיסטיקה..." placeholderTextColor={colors.muted}
            style={{ backgroundColor: '#fff', borderRadius: 12, padding: 12, minHeight: 140, textAlign: 'right', writingDirection: 'rtl', fontSize: 15, borderWidth: 1, borderColor: colors.line }} />
          {busy ? <ActivityIndicator /> : <Btn label="פרק למשימות" onPress={() => text.trim() && run(async () => setTasks((await cloud.ai<{ tasks: AiTask[] }>('dump', { text, today })).tasks))} />}
        </>
      )}
      {tasks && <TaskPicker tasks={tasks} onAdd={close} />}
      {err && <T style={{ color: '#c0392b', fontSize: 12 }}>{err}</T>}
    </Sheet>
  );
}

export function Breakdown({ task, onClose }: { task?: Task; onClose: () => void }) {
  const cloud = useCloud();
  const [tasks, setTasks] = useState<AiTask[]>();
  const { busy, err, run } = useRun();
  React.useEffect(() => {
    if (task) { setTasks(undefined); run(async () => setTasks((await cloud.ai<{ tasks: AiTask[] }>('breakdown', { title: task.title, world: task.world })).tasks)); }
  }, [task?.id]);
  if (!task) return null;
  return (
    <Sheet visible onClose={onClose} title={`פירוק: ${task.title}`}>
      {busy && <ActivityIndicator />}
      {tasks && <TaskPicker tasks={tasks} projectId={task.projectId} onAdd={onClose} />}
      {err && <T style={{ color: '#c0392b', fontSize: 12 }}>{err}</T>}
    </Sheet>
  );
}

/** Receipt photo or monthly statement file → transactions to confirm. */
export function MoneyImport({ mode, onClose }: { mode?: 'receipt' | 'statement'; onClose: () => void }) {
  const cloud = useCloud();
  const { today } = useStore();
  const { md } = useMoney();
  const [txs, setTxs] = useState<AiTx[]>();
  const [on, setOn] = useState<boolean[]>([]);
  const { busy, err, run } = useRun();
  const cats = [...categories, ...incomeCategories];
  const close = () => { setTxs(undefined); onClose(); };
  const got = (r: { transactions: AiTx[] }) => { setTxs(r.transactions); setOn(r.transactions.map(() => true)); };

  const pickReceipt = async (camera: boolean) => run(async () => {
    const opts: ImagePicker.ImagePickerOptions = { base64: true, quality: 0.6, mediaTypes: ['images'] };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets[0]?.base64) return;
    const a = res.assets[0];
    got(await cloud.ai('receipt', { image: a.base64, mediaType: a.mimeType ?? 'image/jpeg', today }, cats));
  });

  const pickStatement = async () => run(async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '*/*'], copyToCacheDirectory: true });
    if (res.canceled) return;
    const buf = await (await fetch(res.assets[0].uri)).arrayBuffer();
    // Excel or CSV → CSV text on the device; only the rows go to the AI.
    const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
    const csv = wb.SheetNames.map((n) => XLSX.utils.sheet_to_csv(wb.Sheets[n])).join('\n').slice(0, 150_000);
    got(await cloud.ai('statement', { csv, today }, cats));
  });

  if (!mode) return null;
  const total = (txs ?? []).filter((_, i) => on[i]).reduce((s, t) => s + (t.kind === 'expense' ? t.amount : -t.amount), 0);
  return (
    <Sheet visible onClose={close} title={mode === 'receipt' ? 'צילום קבלה' : 'קובץ חודשי'}>
      {!txs && !busy && (mode === 'receipt' ? (
        <Row style={{ gap: 8 }}>
          <Btn label="מצלמה" style={{ flex: 1 }} onPress={() => pickReceipt(true)} />
          <Btn dark={false} label="מהגלריה" style={{ flex: 1 }} onPress={() => pickReceipt(false)} />
        </Row>
      ) : (
        <>
          <T style={{ fontSize: 12, color: colors.muted }}>מורידים את פירוט החיובים מאתר חברת האשראי או הבנק (אקסל או CSV) ובוחרים אותו כאן.</T>
          <Btn label="בחר קובץ" onPress={pickStatement} />
        </>
      ))}
      {busy && <><ActivityIndicator /><T style={{ textAlign: 'center', color: colors.muted, fontSize: 12 }}>קורא...</T></>}
      {txs && (
        <>
          {txs.map((t, i) => (
            <Check key={i} on={on[i]} onPress={() => setOn(on.map((x, j) => (j === i ? !x : x)))}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T style={{ fontWeight: '600' }}>{t.merchant}</T>
                <T style={{ fontWeight: '700', color: t.kind === 'income' ? '#0e7c66' : colors.ink }}>{t.kind === 'income' ? '+' : ''}{ils(t.amount)}</T>
              </Row>
              <T style={{ fontSize: 11, color: colors.muted }}>{t.date.slice(8)}/{t.date.slice(5, 7)} · {t.category}{t.installments && t.installments > 1 ? ` · ${t.installments} תשלומים` : ''}</T>
            </Check>
          ))}
          <Btn label={`ייבא ${on.filter(Boolean).length} תנועות · ${ils(total)}`} onPress={() => {
            txs.forEach((t, i) => on[i] && md({ type: 'addTx', tx: { kind: t.kind, amount: t.amount, category: cats.includes(t.category as any) ? t.category : 'אחר', wallet: 'personal', merchant: t.merchant, date: /^\d{4}-\d{2}-\d{2}$/.test(t.date) ? t.date : today, hour: 12, installments: t.installments && t.installments > 1 ? t.installments : undefined } }));
            close();
          }} />
        </>
      )}
      {err && <T style={{ color: '#c0392b', fontSize: 12 }}>{err}</T>}
    </Sheet>
  );
}

/** Weekly AI money analysis → insight cards that can become tasks. */
export function AiInsights({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const cloud = useCloud();
  const { today, dispatch } = useStore();
  const { m } = useMoney();
  const [list, setList] = useState<{ level: string; text: string; task?: string }[]>();
  const { busy, err, run } = useRun();
  React.useEffect(() => {
    if (!visible) return;
    setList(undefined);
    const since = addDays(today, -60);
    run(async () => setList((await cloud.ai<{ insights: any[] }>('money_insights', {
      today,
      fixed: m.fixed.map(({ name, amount, day, wallet }) => ({ name, amount, day, wallet })),
      txs: m.txs.filter((t) => t.date >= since).map(({ date, hour, amount, kind, category, merchant, wallet }) => ({ date, hour, amount, kind, category, merchant, wallet })),
    })).insights));
  }, [visible]);
  const color: Record<string, string> = { red: '#c0392b', yellow: '#E0A82E', green: '#27ae60' };
  return (
    <Sheet visible={visible} onClose={onClose} title="מבט על החודש">
      {busy && <ActivityIndicator />}
      {list?.map((x, i) => (
        <View key={i} style={{ backgroundColor: '#fff', borderRadius: 12, padding: 10, borderRightWidth: 4, borderRightColor: color[x.level] ?? colors.muted, gap: 6 }}>
          <T style={{ fontSize: 13 }}>{x.text}</T>
          {x.task && <Btn dark={false} label={`להוסיף למשימות: ${x.task}`} onPress={() => dispatch({ type: 'addTask', task: { title: x.task!, world: 'personal', priority: 1, date: today } })} />}
        </View>
      ))}
      {err && <T style={{ color: '#c0392b', fontSize: 12 }}>{err}</T>}
    </Sheet>
  );
}
