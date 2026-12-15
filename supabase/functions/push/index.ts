// Web Push for Tachlit: devices register, schedule their own reminders, and a cron call sends the due ones.
// Auth: each device holds a random token it created; the cron call carries a secret from Vault.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, x-cron-secret, authorization, apikey',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const secret = async (n: string) => (await db.rpc('push_secret', { n })).data as string;

let vapidReady = false;
async function vapid() {
  if (vapidReady) return;
  webpush.setVapidDetails('https://tachlit.pages.dev', await secret('vapid_public'), await secret('vapid_private'));
  vapidReady = true;
}

async function sha256(t: string) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

// Device tokens are kept only as a hash ("h:" + sha256), so a copy of the table can't act for a phone.
const hashed = async (token: string) => 'h:' + (await sha256(token));
async function tokenMatches(stored: string | null, token: string) {
  if (typeof token !== 'string' || !stored) return false;
  return stored === (await hashed(token)) || stored === token; // plain = registered before hashing
}

async function device(endpoint: string, token: string) {
  const { data } = await db.from('push_devices').select('*').eq('endpoint', endpoint).maybeSingle();
  if (!data || !(await tokenMatches(data.token, token))) return null;
  if (!data.token.startsWith('h:')) await db.from('push_devices').update({ token: await hashed(token) }).eq('id', data.id);
  return data;
}

type SendResult = { ok: boolean; status?: number; reason?: string };
async function send(d: { endpoint: string; p256dh: string; auth: string; id: string }, payload: unknown): Promise<SendResult> {
  try {
    // urgency high: iOS delays normal-urgency pushes while the phone is idle.
    const r = await webpush.sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(payload), { TTL: 3600, urgency: 'high' });
    return { ok: true, status: r.statusCode };
  } catch (e) {
    const err = e as { statusCode?: number; body?: string; message?: string };
    const reason = String(err.body || err.message || e).slice(0, 300);
    console.error('push send failed', new URL(d.endpoint).host, err.statusCode, reason);
    if (err.statusCode === 404 || err.statusCode === 410) await db.from('push_devices').delete().eq('id', d.id);
    return { ok: false, status: err.statusCode, reason };
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let body: Record<string, any> = {};
  const q = new URL(req.url).searchParams;
  const type = req.headers.get('content-type') ?? '';
  try {
    if (type.includes('application/x-www-form-urlencoded') || type.includes('multipart/form-data')) body = Object.fromEntries((await req.formData()).entries());
    else if (req.method === 'POST') body = await req.json();
  } catch { /* empty */ }
  // Shortcuts-friendly: ?a=capture&t=<token> in the link, text in the form or the link.
  if (q.get('a')) { body.action ??= q.get('a'); body.token ??= q.get('t'); body.text ??= q.get('text'); }
  const action = body.action;

  if (action === 'key') return json({ key: await secret('vapid_public') });

  // Siri / Shortcuts capture: a shortcut posts text with the device's capture token; the app pulls and deletes.
  if (action === 'capture' || action === 'pull') {
    if (typeof body.token !== 'string' || body.token.length < 24) return json({ error: 'bad token' }, 400);
    const h = await sha256(body.token);
    if (action === 'capture') {
      const text = String(body.text ?? '').trim().slice(0, 1000);
      if (!text) return json({ error: 'empty' }, 400);
      const { count } = await db.from('capture_inbox').select('id', { count: 'exact', head: true }).eq('token_hash', h);
      if ((count ?? 0) >= 200) return json({ error: 'full' }, 429);
      await db.from('capture_inbox').insert({ token_hash: h, text });
      return json({ ok: true, message: 'נוסף לתכלית ✓' });
    }
    const { data } = await db.from('capture_inbox').select('id, text, created_at').eq('token_hash', h).order('created_at').limit(200);
    const ids = (data ?? []).map((r) => r.id);
    if (ids.length) await db.from('capture_inbox').delete().in('id', ids);
    return json({ items: (data ?? []).map((r) => ({ text: r.text, at: r.created_at })) });
  }

  if (action === 'register') {
    const sub = body.subscription;
    if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth || typeof body.token !== 'string' || body.token.length < 20) return json({ error: 'bad request' }, 400);
    const existing = await db.from('push_devices').select('id, token').eq('endpoint', sub.endpoint).maybeSingle();
    if (existing.data && !(await tokenMatches(existing.data.token, body.token))) return json({ error: 'forbidden' }, 403);
    const { error } = await db.from('push_devices').upsert({ endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, token: await hashed(body.token), last_seen: new Date().toISOString() }, { onConflict: 'endpoint' });
    return error ? json({ error: error.message }, 500) : json({ ok: true });
  }

  if (action === 'schedule' || action === 'test') {
    const d = await device(body.endpoint, body.token);
    if (!d) return json({ error: 'forbidden' }, 403);
    if (action === 'test') {
      await vapid();
      return json(await send(d, { title: 'Tachlit', body: 'ההתראות עובדות ✓', tag: 'test' }));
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
      if (d && (await send(d, { title: r.title, body: r.body, tag: r.tag ?? undefined })).ok) sent++;
      await db.from('push_queue').update({ sent_at: now.toISOString() }).eq('id', r.id);
    }
    // housekeeping: old rows (and captures nobody pulled for 30 days)
    await db.from('capture_inbox').delete().lt('created_at', new Date(now.getTime() - 30 * 864e5).toISOString());
    await db.from('push_queue').delete().lt('at', new Date(now.getTime() - 2 * 864e5).toISOString());
    return json({ ok: true, sent });
  }

  return json({ error: 'unknown action' }, 400);
});
