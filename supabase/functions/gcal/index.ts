// Google Calendar for Tachlit: trades the sign-in code for tokens and renews them.
// It needs the OAuth client secret, so this step runs here. Nothing is stored: the refresh token
// goes back to the phone (kept there encrypted) and every renewal sends it again.
import { createClient } from 'npm:@supabase/supabase-js@2';

const ORIGINS = ['https://tachlit.pages.dev', 'http://localhost:8081', 'http://localhost:8082'];
const okOrigin = (o: string | null) => !!o && (ORIGINS.includes(o) || /^https:\/\/[a-z0-9-]+\.tachlit\.pages\.dev$/.test(o));
const headers = (o: string | null) => ({
  'Access-Control-Allow-Origin': okOrigin(o) ? o! : ORIGINS[0],
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
  'Content-Type': 'application/json',
});

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const secret = async (n: string) => Deno.env.get(n.toUpperCase()) || ((await db.rpc('push_secret', { n })).data as string);

async function google(params: Record<string, string>) {
  const body = new URLSearchParams({ ...params, client_id: await secret('gcal_client_id'), client_secret: await secret('gcal_client_secret') });
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const j = await r.json();
  return { status: r.status, j };
}

Deno.serve(async (req) => {
  const o = req.headers.get('origin');
  const h = headers(o);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (!okOrigin(o)) return new Response(JSON.stringify({ error: 'origin' }), { status: 403, headers: h });
  let b: Record<string, string> = {};
  try { b = await req.json(); } catch { /* empty */ }
  const out = (x: unknown, s = 200) => new Response(JSON.stringify(x), { status: s, headers: h });

  if (b.action === 'client') return out({ client_id: await secret('gcal_client_id') });

  if (b.action === 'exchange') {
    const ru = String(b.redirect_uri ?? '');
    if (!okOrigin(new URL(ru).origin) || typeof b.code !== 'string') return out({ error: 'bad request' }, 400);
    const { status, j } = await google({ grant_type: 'authorization_code', code: b.code, redirect_uri: ru });
    if (status !== 200) return out({ error: j.error ?? 'exchange failed', detail: j.error_description }, 400);
    return out({ access_token: j.access_token, expires_in: j.expires_in, refresh_token: j.refresh_token, scope: j.scope });
  }

  if (b.action === 'refresh') {
    if (typeof b.refresh_token !== 'string') return out({ error: 'bad request' }, 400);
    const { status, j } = await google({ grant_type: 'refresh_token', refresh_token: b.refresh_token });
    if (status !== 200) return out({ error: j.error ?? 'refresh failed' }, status === 400 ? 401 : 502);
    return out({ access_token: j.access_token, expires_in: j.expires_in });
  }

  if (b.action === 'revoke') {
    if (typeof b.token === 'string') await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: b.token }) });
    return out({ ok: true });
  }
  return out({ error: 'unknown action' }, 400);
});
