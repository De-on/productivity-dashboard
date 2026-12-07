// Minimal service worker — installable + offline app shell. Tiny on purpose.
//   • app shell / built assets: cache-first (instant load, works offline)
//   • /api/* (Netlify functions): network-first, fall back to cache when offline
const CACHE = "spuds-v2";
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/icon.svg"];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== location.origin) return; // leave fonts/cross-origin to the browser

  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/.netlify/")) {
    e.respondWith(fetch(request).catch(() => caches.match(request)));
    return;
  }

  // HTML navigations → network-first (so a new deploy isn't pinned to a stale
  // index.html referencing missing hashed bundles); fall back to cache offline.
  const isNavigation = request.mode === "navigate" || request.destination === "document";
  if (isNavigation) {
    e.respondWith(
      fetch(request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put("/index.html", copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(request).then((c) => c || caches.match("/index.html")))
    );
    return;
  }

  // Hashed static assets → cache-first (safe to cache forever; filename changes on deploy).
  e.respondWith(
    caches.match(request).then((cached) =>
      cached ||
      fetch(request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(request, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match("/index.html"))
    )
  );
});
