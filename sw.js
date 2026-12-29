const V = 'games-hub-v3', SHELL = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/hub-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
// Network-first for everything same-origin so new games/versions show up; cache is the offline fallback.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});

// Background check for new games / versions (Periodic Background Sync, installed Chromium PWAs).
async function check() {
  const st = await caches.open('hub-state');
  const read = async k => { const r = await st.match(k); return r ? r.json() : {}; };
  const { seen = {} } = await read('state.json'), notified = await read('notified.json');
  const cfg = await (await fetch('games.json', { cache: 'no-store' })).json();
  const fresh = cfg.games.filter(g => (!seen[g.id] || seen[g.id].split('|')[0] !== (g.version || '')) && notified[g.id] !== (g.version || ''));
  if (!fresh.length) return;
  fresh.forEach(g => notified[g.id] = g.version || '');
  await st.put('notified.json', new Response(JSON.stringify(notified)));
  const body = fresh.map(g => (seen[g.id] ? 'Updated: ' : 'New game: ') + g.title).join(' · ');
  try { await self.navigator.setAppBadge(fresh.length); } catch {}
  await self.registration.showNotification('Games Hub', { body, icon: 'icons/hub-192.png', badge: 'icons/hub-192.png', tag: 'games-hub' });
}
self.addEventListener('periodicsync', e => { if (e.tag === 'check-games') e.waitUntil(check()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(l => l.length ? l[0].focus() : clients.openWindow('./')));
});
