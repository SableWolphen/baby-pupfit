const C = 'pupfit-v65';
const A = ['./', './index.html', './workout.css?v=65', './running-schedule.js', './plan.js', './beginner.js',
  './adaptive-coach.js', './week-coach.js', './personal-coach.js', './check-in.js', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
self.addEventListener('install', e => {
  // The old shell may still be fresh in the HTTP cache during an upgrade.
  // Always install matching HTML, JS and CSS before taking over offline pages.
  const assets = A.map(url => new Request(url, {cache: 'reload'}));
  e.waitUntil(caches.open(C).then(c => c.addAll(assets)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k.startsWith('pupfit-') && k !== C).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, copy))); }
      return res;
    }).catch(async () => (await caches.match(e.request)) || caches.match('./index.html')));
    return;
  }
  if (['style','script'].includes(e.request.destination)) { e.respondWith(fetch(e.request,{cache:'no-cache'}).then(res=>{if(!res.ok)throw Error('asset unavailable');const copy=res.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,copy)));return res;}).catch(()=>caches.match(e.request)));return; }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, copy))); }
    return res;
  })));
});
