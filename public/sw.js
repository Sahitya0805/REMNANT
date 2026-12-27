// Opens Remnant without internet. Orders and logins always go to the network and are never kept here.
const KEPT = 'remnant-1';
const MOST = 90;
const FONTS = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(KEPT).then(cache => cache.add('/')).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== KEPT) await caches.delete(name);
    await self.clients.claim();
  })());
});

const keep = async (request, response) => {
  if (!response.ok) return;
  const cache = await caches.open(KEPT);
  await cache.put(request, response);
  const others = (await cache.keys()).filter(({ url }) => new URL(url).pathname !== '/');
  await Promise.all(others.slice(0, Math.max(0, others.length - MOST)).map(old => cache.delete(old)));
};

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const isOurs = url.origin === self.location.origin;

  // The page itself: the newest one when there is internet, or else the last one seen.
  if (request.mode === 'navigate') {
    if (!isOurs || url.pathname !== '/') return;
    event.respondWith(fetch(request).then(response => {
      event.waitUntil(keep('/', response.clone()));
      return response;
    }).catch(() => caches.match('/')));
    return;
  }

  // Built files have a new name whenever they change, so the kept copy is always right.
  const isKept = isOurs ? /^\/(assets|dishes|brand|icons)\//.test(url.pathname) : FONTS.includes(url.origin);
  if (!isKept) return;
  event.respondWith(caches.match(request).then(found => found ?? fetch(request).then(response => {
    event.waitUntil(keep(request, response.clone()));
    return response;
  })));
});
