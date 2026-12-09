/* =========================================================
   Codea PWA service worker — network-first for fresh data
   IMPORTANT: Supabase (and old Firebase) calls are NEVER cached.
   ========================================================= */
const CACHE = 'codea-v28-app-icon';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './i18n.js',
  './i18n-ar.js',
  './app.js',
  './customers.js',
  './invoice.js',
  './invoice-assets.js',
  './shop.js',
  './ui.js',
  './loaders.js',
  './config.js',
  './fonts/plus-jakarta-sans-latin-wght-normal.woff2',
  './fonts/plus-jakarta-sans-latin-ext-wght-normal.woff2',
  './fonts/jetbrains-mono-latin-wght-normal.woff2',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.png',
  './icons/logo.png',
  './icons/logo-dark.png',
  './icons/loop-mark.png',
  './icons/receipt-logo.png',
  './icons/logo-wide.png',
  './icons/invoice-logo.png',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      // Add one by one so a single failure doesn't stop the rest from being cached
      .then(cache => Promise.all(ASSETS.map(a => cache.add(a).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // CRITICAL: Never cache Firebase database or Firebase Storage.
  // Caching these requests causes devices to show old/empty customer lists.
  if (
    url.hostname.endsWith('supabase.co') ||
    url.hostname.endsWith('supabase.in') ||
    url.hostname.endsWith('firebaseio.com') ||
    url.hostname.endsWith('firebasedatabase.app') ||
    url.hostname === 'firebasestorage.googleapis.com'
  ) {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  // For all app-shell pages/assets, prefer the newest network version.
  // Fall back to cache only when the device is truly offline.
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => {});
          }
          return response;
        })
        .catch(() => caches.match(req).then(cached => cached || caches.match('./index.html')))
    );
    return;
  }

  // External libraries (jsPDF, supabase-js): network first, keep a copy for offline use.
  event.respondWith(
    fetch(req)
      .then(response => {
        if (response && response.ok && (url.hostname === 'cdnjs.cloudflare.com' || url.hostname === 'cdn.jsdelivr.net')){
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(req))
  );
});
