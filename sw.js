// SPDX-License-Identifier: GPL-3.0-or-later
// Serves the app shell from cache so the page opens offline; the bridge's /rx, /tx and /baud are never touched.
const CACHE = 'c5-rf-scope-v11';
const SHELL = ['./', 'index.html', 'style.css', 'c5.css', 'pixel.ttf', 'c5-shim.js', 'app.js', 'fpv-bands.js', 'hover-sync.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const path = url.pathname.slice(new URL(self.registration.scope).pathname.length) || './';
  if (e.request.method !== 'GET' || url.origin !== location.origin || !SHELL.includes(path === '' ? './' : path)) return;
  // Show the cached copy immediately and refresh it in the background.
  e.respondWith(caches.open(CACHE).then(async c => {
    const cached = await c.match(e.request, {ignoreSearch: true});
    const fresh = fetch(e.request).then(r => {if (r.ok) c.put(e.request, r.clone()); return r;}).catch(() => cached);
    return cached || fresh;
  }));
});
