// Service worker za Smene (PWA).
// Bump-uj verziju pri svakoj promeni keš-logike; stari keševi se brišu na "activate".
const CACHE_VERSION = "smene-v1";
const OFFLINE_URL = "/offline.html";

// Resursi koji čine offline "ljusku" — moraju biti dostupni bez mreže.
const PRECACHE_URLS = [OFFLINE_URL, "/icon.svg", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(PRECACHE_URLS)),
  );
  // Nova verzija odmah preuzima kontrolu (bez čekanja da se zatvore svi tabovi).
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Bezbednost: diramo SAMO GET. Sve ostalo (POST/Server Actions, izmene)
  // prolazi direktno na mrežu — ništa se ne kešira.
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Drugi origin-i (npr. Supabase) — nikad ne diramo, ide direktno na mrežu.
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    // Network-first: uvek pokušaj svežu stranicu; offline padni na fallback.
    // Sveže (autentifikovane) HTML stranice se NIKAD ne keširaju.
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_URL, { cacheName: CACHE_VERSION }),
      ),
    );
    return;
  }

  // Statički bundlovi (/_next/static/*) su heširani i nepromenljivi →
  // cache-first: prvi put sa mreže pa u keš, posle uvek iz keša (brzo + offline).
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      }),
    );
  }
});
