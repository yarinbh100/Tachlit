// Tachlit voice: the questions of the voice conversation, said in a clear male Hebrew voice (Google Text-to-Speech).
// The app sends { text } and gets back MP3. The Google key stays here; short lines only, from the app's own pages.
//
// Secrets (Supabase → Edge Functions → Secrets): GOOGLE_TTS_KEY (an API key limited to the Text-to-Speech API).
// Optional: TTS_VOICE (default he-IL-Wavenet-B, a male voice), TTS_RATE (default 0.95).

const ALLOWED = /^https:\/\/([a-z0-9-]+\.)?tachlit\.pages\.dev$|^http:\/\/localhost(:\d+)?$/;
const cors = (origin: string) => ({
  'Access-Control-Allow-Origin': ALLOWED.test(origin) ? origin : 'https://tachlit.pages.dev',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});

const VOICES = [Deno.env.get('TTS_VOICE') || 'he-IL-Wavenet-B', 'he-IL-Wavenet-D', 'he-IL-Standard-B'];
const RATE = Number(Deno.env.get('TTS_RATE') || '0.95');
const cache = new Map<string, Uint8Array>();

async function synth(text: string, key: string): Promise<Uint8Array | null> {
  for (const name of VOICES) {
    const r = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize?key=${key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ input: { text }, voice: { languageCode: 'he-IL', name }, audioConfig: { audioEncoding: 'MP3', speakingRate: RATE } }),
    });
    if (r.ok) {
      const { audioContent } = await r.json();
      return Uint8Array.from(atob(audioContent), (c) => c.charCodeAt(0));
    }
    console.log('tts', name, r.status, (await r.text()).slice(0, 200));
    if (r.status === 403 || r.status === 401) return null; // key or billing: another voice won't help
  }
  return null;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') ?? '';
  const h = cors(origin);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (req.method !== 'POST' || (origin && !ALLOWED.test(origin))) return new Response('no', { status: 403, headers: h });
  const key = Deno.env.get('GOOGLE_TTS_KEY');
  if (!key) return new Response('no key', { status: 503, headers: h });
  let text = '';
  try { text = String((await req.json()).text ?? '').trim(); } catch { /* empty */ }
  if (!text || text.length > 140) return new Response('bad text', { status: 400, headers: h });
  let mp3 = cache.get(text);
  if (!mp3) {
    mp3 = (await synth(text, key)) ?? undefined;
    if (!mp3) return new Response('tts failed', { status: 502, headers: h });
    if (cache.size > 300) cache.clear();
    cache.set(text, mp3);
  }
  return new Response(mp3, { headers: { ...h, 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=2592000' } });
});
