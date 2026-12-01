/* Service worker «Кухонної книги»: застосунок відкривається й без інтернету.
   - сторінка: спершу мережа, без мережі — збережена копія;
   - файли застосунку, шрифти, фото страв: із кешу (оновлюються у фоні);
   - /api/* (синхронізація, імпорт): лише мережа. */

const VERSION = 'v1';
const SHELL = `shell-${VERSION}`;
const ASSETS = `assets-${VERSION}`;
const PHOTOS = `photos-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['./', './manifest.webmanifest', './icons/icon-192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put('./', res.clone());
    return res;
  } catch {
    return (await cache.match('./')) || Response.error();
  }
}

async function staleWhileRevalidate(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  const fresh = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => hit);
  return hit || fresh;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) {
    // шрифти та бібліотеки з CDN (якщо будуть)
    if (/fonts\.(googleapis|gstatic)\.com/.test(url.host)) e.respondWith(staleWhileRevalidate(req, ASSETS));
    return;
  }
  if (url.pathname.includes('/api/')) return;
  if (req.mode === 'navigate') return e.respondWith(networkFirst(req));
  if (url.pathname.includes('/photos/')) return e.respondWith(staleWhileRevalidate(req, PHOTOS));
  e.respondWith(staleWhileRevalidate(req, ASSETS));
});
