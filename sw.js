/* FlotteBF Pro v4 — shell cache. Alleen eigen bestanden. Netwerk eerst, cache als terugval. */
const VERSION='6.0.13';
const CACHE = 'flottebf-v4-'+VERSION;
const V = '?v='+VERSION;
const SHELL = ['./', './index.html', './manifest.webmanifest', './version.json', './changelog.json', './icons/icon-192.png', './icons/icon-512.png', './assets/apple-touch-icon.png', './i18n/mos.json', './i18n/dyu.json',
  ...['app', 'map', 'modules'].map(id => `./css/${id}.css${V}`),
  ...['seed', 'i18n', 'gps-adapters', 'store', 'build', 'map', 'auth', 'sync', 'updater', 'app', 'v5', 'v6'].map(id => `./js/${id}.js${V}`),
  ...['i18n-ui', 'i18n-map', 'i18n-modules', 'i18n-en', 'icons', 'core', 'views-roadlog', 'views-fleet', 'views-settings', 'views-modules', 'views-map'].map(id => `./js/ui/${id}.js${V}`)];
const files = new Set(SHELL.map(file => new URL(file, self.registration.scope).href));
self.addEventListener('install', event => event.waitUntil(
  caches.open(CACHE).then(cache => Promise.all(SHELL.map(file => cache.add(file).catch(() => null)))).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  if (/version\.json$/.test(url.pathname)) return;
  if (!files.has(event.request.url.split('?')[0]) && !files.has(event.request.url)) return;
  event.respondWith(fetch(event.request).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(event.request, cp)); }
    return res;
  }).catch(async () => await caches.match(event.request, { ignoreSearch: true }) || Response.error()));
});
