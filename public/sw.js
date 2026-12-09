const CACHE = "wasl-v1";
const BUILD_ASSETS = [];
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const response = await fetch("/");
      if (!response.ok) throw new Error("shell");
      const html = await response.text();
      const assets = [
        ...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g),
      ].map((m) => m[1]);
      const fontResponse = await fetch("/fonts/manifest.json");
      if (!fontResponse.ok) throw new Error("fonts");
      const fonts = await fontResponse.json();
      await cache.addAll([
        ...new Set([
          "/",
          "/index.html",
          "/icon.svg",
          "/icon-192.png",
          "/icon-512.png",
          "/manifest.webmanifest",
          "/fonts/manifest.json",
          ...fonts.map((name) => `/fonts/${name}`),
          ...assets,
          ...BUILD_ASSETS,
        ]),
      ]);
    })(),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("wasl-") && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});
// Only public, same-origin app files are cached. Ignore Vary: Origin from static preview servers.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin)
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE).catch(() => null);
      const cached = await cache
        ?.match(event.request, { ignoreVary: true })
        .catch(() => undefined);
      if (cached) return cached;
      try {
        const response = await fetch(event.request);
        if (response.ok) {
          await cache?.put(event.request, response.clone()).catch(() => {});
        }
        return response;
      } catch {
        if (event.request.mode === "navigate")
          return (
            (await cache?.match("/").catch(() => undefined)) || Response.error()
          );
        return Response.error();
      }
    })(),
  );
});
