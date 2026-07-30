const CACHE_NAME = 'box-closet-pwa-v43';
const APP_SHELL = [
  '/app.html?v=resident-flow-12-20260729',
  '/app.html?v=resident-flow-11-20260729',
  '/app.html?v=resident-flow-10-20260728',
  '/app.html?v=resident-flow-9-20260728',
  '/app.html?v=resident-flow-8-20260728',
  '/app.html?v=resident-flow-7-20260724',
  '/app.html?v=resident-flow-6-20260721',
  '/app.html?v=resident-flow-5-20260721',
  '/app.html?v=resident-flow-4-20260721',
  '/app.html?v=resident-flow-3-20260721',
  '/app.html?v=resident-flow-2-20260721',
  '/app.html?v=resident-flow-1-20260721',
  '/app.html?v=action-idempotency-1-20260721',
  '/app.html?v=short-action-sheets-1-20260721',
  '/app.html?v=appearance-toggle-1-20260721',
  '/app.html?v=logo-clean-2-20260720',
  '/app.html',
  '/mac.html',
  '/styles/app-prototype.css?v=resident-flow-12-20260729',
  '/styles/app-prototype.css?v=resident-flow-10-20260728',
  '/styles/app-prototype.css?v=resident-flow-9-20260728',
  '/styles/app-prototype.css?v=resident-flow-8-20260728',
  '/styles/app-prototype.css?v=resident-flow-7-20260724',
  '/styles/app-prototype.css?v=resident-flow-6-20260721',
  '/styles/app-prototype.css?v=resident-flow-5-20260721',
  '/styles/app-prototype.css?v=resident-flow-4-20260721',
  '/styles/app-prototype.css?v=resident-flow-3-20260721',
  '/styles/app-prototype.css?v=resident-flow-2-20260721',
  '/styles/app-prototype.css?v=resident-flow-1-20260721',
  '/styles/app-prototype.css?v=action-idempotency-1-20260721',
  '/styles/app-prototype.css?v=short-action-sheets-1-20260721',
  '/styles/app-prototype.css?v=appearance-toggle-1-20260721',
  '/styles/app-prototype.css',
  '/scripts/app-prototype.js?v=resident-flow-12-20260729',
  '/scripts/app-prototype.js?v=resident-flow-10-20260728',
  '/scripts/app-prototype.js?v=resident-flow-9-20260728',
  '/scripts/app-prototype.js?v=resident-flow-8-20260728',
  '/scripts/app-prototype.js?v=resident-flow-7-20260724',
  '/scripts/app-prototype.js?v=resident-flow-6-20260721',
  '/scripts/app-prototype.js?v=resident-flow-5-20260721',
  '/scripts/app-prototype.js?v=resident-flow-4-20260721',
  '/scripts/app-prototype.js?v=resident-flow-3-20260721',
  '/scripts/app-prototype.js?v=resident-flow-2-20260721',
  '/scripts/app-prototype.js?v=resident-flow-1-20260721',
  '/scripts/app-prototype.js?v=action-idempotency-1-20260721',
  '/scripts/app-prototype.js?v=short-action-sheets-1-20260721',
  '/scripts/app-prototype.js?v=appearance-toggle-1-20260721',
  '/scripts/app-prototype.js',
  '/scripts/resident-state.mjs?v=resident-flow-12-20260729',
  '/scripts/resident-state.mjs?v=resident-flow-10-20260728',
  '/scripts/resident-state.mjs?v=resident-flow-9-20260728',
  '/scripts/resident-state.mjs?v=resident-flow-8-20260728',
  '/scripts/resident-state.mjs?v=resident-flow-7-20260724',
  '/scripts/resident-state.mjs?v=resident-flow-6-20260721',
  '/scripts/synthetic-fixture-registry.mjs?v=resident-flow-12-20260729',
  '/scripts/synthetic-fixture-registry.mjs?v=resident-flow-10-20260728',
  '/scripts/synthetic-fixture-registry.mjs?v=resident-flow-9-20260728',
  '/scripts/synthetic-fixture-registry.mjs?v=resident-flow-8-20260728',
  '/scripts/synthetic-fixture-registry.mjs?v=resident-flow-7-20260724',
  '/scripts/swipe-geometry.mjs?v=resident-flow-12-20260729',
  '/scripts/swipe-geometry.mjs?v=resident-flow-10-20260728',
  '/scripts/swipe-geometry.mjs?v=resident-flow-9-20260728',
  '/scripts/swipe-geometry.mjs?v=resident-flow-8-20260728',
  '/scripts/swipe-geometry.mjs?v=resident-flow-7-20260724',
  '/scripts/private-image-processing.mjs?v=resident-flow-12-20260729',
  '/scripts/private-image-processing.mjs?v=resident-flow-10-20260728',
  '/scripts/private-image-processing.mjs?v=resident-flow-9-20260728',
  '/scripts/private-image-processing.mjs?v=resident-flow-8-20260728',
  '/scripts/private-image-processing.mjs?v=resident-flow-7-20260724',
  '/scripts/inventory-checkin.mjs?v=resident-flow-12-20260729',
  '/scripts/inventory-checkin.mjs?v=resident-flow-10-20260728',
  '/scripts/inventory-checkin.mjs?v=resident-flow-9-20260728',
  '/scripts/inventory-checkin.mjs?v=resident-flow-8-20260728',
  '/styles/mac-prototype.css',
  '/manifest.webmanifest',
  '/assets/provided/box-closet-logo-cube.png',
  '/assets/provided/box-closet-tote-wordmark.svg',
  '/assets/provided/box-closet-high-res-tote-logo.svg',
  '/assets/provided/box-closet-app-header-logo.svg',
  '/assets/provided/box-closet-app-header-logo-dark.svg',
  '/assets/provided/box-closet-tote-stack.png',
  '/assets/provided/box-closet-vault-unlock-demo.mp4',
  '/assets/provided/box-closet-vault-unlock-poster.jpg',
  '/assets/provided/box-closet-tote-rotation-demo.mp4',
  '/assets/provided/box-closet-tote-rotation-poster.jpg',
  '/assets/provided/box-closet-tote-stack-demo.mp4',
  '/assets/provided/box-closet-tote-stack-poster.jpg',
  '/assets/provided/box-closet-access-granted-demo.mp4',
  '/assets/provided/box-closet-access-granted-poster.jpg',
  '/assets/provided/box-closet-vault-stow-demo.mp4',
  '/assets/provided/box-closet-vault-stow-poster.jpg',
  '/assets/provided/box-closet-vault-sequence-collage.jpg',
  '/assets/provided/box-closet-lpn-tote-top.jpg',
  '/assets/provided/box-closet-facility-exterior.jpg',
  '/assets/app-icons/box-closet-icon-180.png',
  '/assets/app-icons/box-closet-icon-192.png',
  '/assets/app-icons/box-closet-icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('box-closet-pwa-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const cache = await caches.open(CACHE_NAME);
    await cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (request.destination === 'document') return (await caches.match('/app.html')) || Response.error();
    return cached || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.pathname.endsWith('.html') || url.pathname.endsWith('.css') || url.pathname.endsWith('.js') || url.pathname.endsWith('.webmanifest')) {
    event.respondWith(networkFirst(event.request));
    return;
  }
  event.respondWith(caches.match(event.request).then((cached) => cached || networkFirst(event.request)));
});
