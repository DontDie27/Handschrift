// Service Worker: hält die App offline verfügbar.
// Bei jeder Änderung an den Dateien VERSION erhöhen, dann bekommen alle Nutzer das Update.
const VERSION = 'v28';
const CACHE = `handschrift-${VERSION}`;
const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css', 'css/designs.css',
  'js/main.js', 'js/store.js', 'js/settings.js', 'js/ui-settings.js', 'js/alphabet.js',
  'js/ui-letters.js', 'js/ui-toast.js', 'js/drawing.js', 'js/glyph.js', 'js/random.js',
  'js/renderer.js', 'js/naturalize.js', 'js/export.js', 'js/pdf-writer.js', 'js/sdocx.js', 'js/pwa.js', 'js/notability.js', 'js/notability-template.js', 'js/scan.js', 'js/scan-template.js', 'js/ui-scan.js', 'js/text-scan.js', 'js/vectorize.js', 'js/i18n.js', 'js/nav.js', 'js/ui-app-settings.js', 'js/version.js', 'js/cursive.js', 'js/glyph-prep.js', 'js/ligature.js', 'js/ui-profiles.js', 'js/updates.js', 'js/spacing.js',
  'vendor/pdfjs/pdf.min.js', 'vendor/pdfjs/pdf.worker.min.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
];

self.addEventListener('install', (e) => {
  // Neue Version sofort aktivieren, ohne Rückfrage
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('handschrift-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

// Netz zuerst (immer die neueste Version), bei fehlender Verbindung aus dem Cache.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await Promise.race([
        fetch(req, { cache: 'no-cache' }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 4000)),
      ]);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      return (await cache.match(req, { ignoreSearch: true })) || (await cache.match('index.html')) || Response.error();
    }
  })());
});
