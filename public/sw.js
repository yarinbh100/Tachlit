// Tachlit service worker: offline shell, push notifications, and tap-to-open.
const CACHE = 'tachlit-v2';

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icons/icon-192.png']).catch(() => {})));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Network first, so updates arrive; the cache covers offline.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin || new URL(req.url).pathname.startsWith('/gcal')) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))),
  );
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
