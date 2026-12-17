// Tachlit service worker: fast start from cache, offline shell, push notifications, and tap-to-open.
const CACHE = 'tachlit-v4';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest', './icons/icon-192.png']).catch(() => {})));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const put = (req, res) => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); } return res; };

/** After a new page is saved, drop app code files the new page no longer uses. */
async function prune(html) {
  const keep = new Set([...html.matchAll(/_expo\/static\/[^"']+/g)].map((m) => m[0]));
  const c = await caches.open(CACHE);
  for (const r of await c.keys()) {
    const p = new URL(r.url).pathname;
    const i = p.indexOf('_expo/static/');
    if (i >= 0 && !keep.has(p.slice(i))) await c.delete(r);
  }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/gcal') || url.pathname.startsWith('/voice/')) return;
  // /voice/: the recorded voice lines go straight to the network, so iPhone gets the partial (range) answers audio needs.

  // App code files have a fingerprint in their name and never change: straight from the cache.
  if (url.pathname.includes('/_expo/static/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))));
    return;
  }

  // The page itself: the newest from the network, so an update is live on the next open.
  // On a slow or missing connection (2.5 s), the saved copy opens instead.
  if (req.mode === 'navigate') {
    const key = new Request(new URL('./', self.registration.scope).href);
    const fresh = fetch(req).then(async (res) => {
      if (res && res.ok && url.pathname.replace(/index\.html$/, '') === new URL(key.url).pathname) {
        put(key, res.clone());
        res.clone().text().then(prune).catch(() => {});
      }
      return res;
    });
    e.waitUntil(fresh.catch(() => {}));
    const slow = new Promise((ok) => setTimeout(ok, 2500));
    e.respondWith(caches.match(key).then((hit) => {
      if (!hit || !(url.pathname === new URL(key.url).pathname || url.pathname.endsWith('/index.html'))) return fresh.catch(() => hit || caches.match(key));
      return Promise.race([fresh.then((res) => (res && res.ok ? res : hit)).catch(() => hit), slow.then(() => hit)]);
    }));
    return;
  }

  // Everything else: network first, so updates arrive; the cache covers offline.
  e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(req)));
});

// Reminder text arrives encrypted ("enc:" + base64(iv|ciphertext)); the key was put in IndexedDB by the app.
function pushKey() {
  return new Promise((resolve) => {
    const r = indexedDB.open('tachlit', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onerror = () => resolve(null);
    r.onsuccess = () => {
      const q = r.result.transaction('kv').objectStore('kv').get('pushKey');
      q.onsuccess = () => resolve(q.result || null);
      q.onerror = () => resolve(null);
    };
  });
}
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function open(text, key) {
  if (typeof text !== 'string' || !text.startsWith('enc:')) return text;
  if (!key) return '';
  try {
    const all = b64(text.slice(4));
    const k = await crypto.subtle.importKey('raw', b64(key), 'AES-GCM', false, ['decrypt']);
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(0, 12) }, k, all.subarray(12)));
  } catch { return ''; }
}

self.addEventListener('push', (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = { title: 'Tachlit', body: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    const key = await pushKey();
    data.title = (await open(data.title, key)) || 'תזכורת';
    data.body = await open(data.body, key);
  })().then(() => self.registration.showNotification(data.title || 'Tachlit', {
    body: data.body || '',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    dir: 'rtl',
    lang: 'he',
    tag: data.tag,
    data: { url: data.url || './' },
  })));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow(e.notification.data && e.notification.data.url || './');
  }));
});
