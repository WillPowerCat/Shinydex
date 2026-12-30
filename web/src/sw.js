const SHELL = __SHELL__, shell = 'shell-__SHELL_V__', engine = 'engine-__ENGINE_V__', art = 'art-1', keep = [shell, engine, art];
addEventListener('install', e => e.waitUntil(caches.open(shell).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !keep.includes(k)).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url), root = new URL('./', location).pathname;
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(root)) return;
  const p = u.pathname.slice(root.length), name = p.startsWith('art/') ? art : p.startsWith('engine/') ? engine : p.startsWith('samples/') ? null : shell;
  if (!name) return;
  e.respondWith((async () => {
    const c = await caches.open(name), hit = await c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true });
    if (hit) return hit;
    const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r;
  })());
});
