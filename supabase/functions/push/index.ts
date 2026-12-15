// Web Push for Tachlit: devices register, schedule their own reminders, and a cron call sends the due ones.
// Auth: each device holds a random token it created; the cron call carries a secret from Vault.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-cron-secret, authorization, apikey',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const secret = async (n: string) => (await db.rpc('push_secret', { n })).data as string;

let vapidReady = false;
async function vapid() {
  if (vapidReady) return;
  webpush.setVapidDetails('mailto:push@tachlit.app', await secret('vapid_public'), await secret('vapid_private'));
  vapidReady = true;
}

async function device(endpoint: string, token: string) {
  const { data } = await db.from('push_devices').select('*').eq('endpoint', endpoint).maybeSingle();
  return data && data.token === token ? data : null;
}

async function send(d: { endpoint: string; p256dh: string; auth: string; id: string }, payload: unknown) {
  try {
    await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(payload), { TTL: 3600 });
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await db.from('push_devices').delete().eq('id', d.id);
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let body: Record<string, any> = {};
  try { body = await req.json(); } catch { /* empty */ }
  const action = body.action;

  if (action === 'key') return json({ key: await secret('vapid_public') });

  if (action === 'register') {
    const sub = body.subscription;
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth || typeof body.token !== 'string' || body.token.length < 20) return json({ error: 'bad request' }, 400);
    const existing = await db.from('push_devices').select('id, token').eq('endpoint', sub.endpoint).maybeSingle();
    if (existing.data && existing.data.token !== body.token) return json({ error: 'forbidden' }, 403);
    const { error } = await db.from('push_devices').upsert({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, token: body.token, last_seen: new Date().toISOString() }, { onConflict: 'endpoint' });
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }

  if (action === 'schedule' || action === 'test') {
    const d = await device(body.endpoint, body.token);
    if (!d) return json({ error: 'forbidden' }, 403);
    if (action === 'test') {
      await vapid();
      return json({ ok: await send(d, { title: 'Tachlit', body: 'ההתראות עובדות ✓', tag: 'test' }) });
    }
    const items = (Array.isArray(body.items) ? body.items : []).slice(0, 300)
      .filter((x: any) => x && typeof x.at === 'string' && typeof x.title === 'string')
      .map((x: any) => ({ device_id: d.id, at: x.at, title: String(x.title).slice(0, 1200), body: String(x.body ?? '').slice(0, 1600), tag: x.tag ? String(x.tag).slice(0, 80) : null }));
    await db.from('push_queue').delete().eq('device_id', d.id).is('sent_at', null);
    if (items.length) await db.from('push_queue').insert(items);
    await db.from('push_devices').update({ last_seen: new Date().toISOString() }).eq('id', d.id);
    return json({ ok: true, count: items.length });
  }

  if (action === 'send') {
    if (req.headers.get('x-cron-secret') !== (await secret('push_cron'))) return json({ error: 'forbidden' }, 403);
    await vapid();
    const now = new Date();
    const { data: due } = await db.from('push_queue').select('id, title, body, tag, at, push_devices(id, endpoint, p256dh, auth)')
      .is('sent_at', null).lte('at', now.toISOString()).gte('at', new Date(now.getTime() - 30 * 60e3).toISOString()).limit(200);
    let sent = 0;
    for (const r of due ?? []) {
      const d = (r as any).push_devices;
      if (d && (await send(d, { title: r.title, body: r.body, tag: r.tag ?? undefined }))) sent++;
      await db.from('push_queue').update({ sent_at: now.toISOString() }).eq('id', r.id);
    }
    // housekeeping: old rows
    await db.from('push_queue').delete().lt('at', new Date(now.getTime() - 2 * 864e5).toISOString());
    return json({ ok: true, sent });
  }

  return json({ error: 'unknown action' }, 400);
});
