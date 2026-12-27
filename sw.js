const CACHE_NAME = "devriye-v11";
const FILES = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.png.PNG",
  "./harita.png",
  "./harita2.PNG",
  "./harita3.PNG",
  "./İçkuşak.png",
  "./Dışkuşak.png",
];
const APP_URLS = new Set(FILES.map(file => new URL(file, self.location.href).href));

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async cache => {
      await Promise.allSettled(FILES.map(file => cache.add(file)));
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys.filter(key => key !== CACHE_NAME)
            .map(key => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const requestUrl = new URL(event.request.url);
  if (requestUrl.origin !== self.location.origin || !APP_URLS.has(requestUrl.href)) return;

  const isDocument = event.request.mode === "navigate" ||
    requestUrl.pathname.endsWith("/index.html") ||
    requestUrl.pathname.endsWith("/devriye/");

  event.respondWith((async () => {
    if (isDocument) {
      try {
        const response = await fetch(event.request, { cache: "no-store" });
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)));
        }
        return response;
      } catch (error) {
        return (await caches.match(event.request)) ||
          (await caches.match("./index.html"));
      }
    }

    const cached = await caches.match(event.request);
    if (cached) return cached;

    const response = await fetch(event.request);
    if (response.ok) {
      const copy = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy)));
    }
    return response;
  })());
});