// 오프라인에서도 열리게 파일을 저장해 둔다. 파일을 고치면 CACHE 이름의 숫자를 올린다.
const CACHE = 'goals-v2';
const ASSETS = [
  './',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './index.html',
  './js/aggregate.js',
  './js/app.js',
  './js/backup.js',
  './js/dates.js',
  './js/defaults.js',
  './js/guide.js',
  './js/ics.js',
  './js/status.js',
  './js/store.js',
  './js/ui/dom.js',
  './js/ui/goal.js',
  './js/ui/home.js',
  './js/ui/record.js',
  './js/ui/retro.js',
  './js/ui/settings.js',
  './manifest.webmanifest',
  './styles.css',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('goals-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 네트워크를 먼저 써서 수정이 바로 반영되게 한다.
// 끊겼거나 2.5초 안에 답이 없으면 저장해 둔 것을 주고, 한동안은 저장해 둔 것부터 준다.
const WAIT_MS = 2500;
let slowUntil = 0;

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = async () => (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? cache.match('./index.html') : undefined);
    const net = fetch(req).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    });
    net.catch(() => {});
    if (Date.now() < slowUntil) {
      const hit = await cached();
      if (hit) return hit;
    }
    try {
      return await Promise.race([net, new Promise((_, reject) => setTimeout(() => reject(new Error('slow')), WAIT_MS))]);
    } catch {
      slowUntil = Date.now() + 30000;
      return (await cached()) || net;
    }
  })());
});
