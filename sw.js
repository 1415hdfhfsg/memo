const scope = self.registration.scope;
const prefix = "memosync-ui-" + scope;
const cacheName = prefix + "1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const html = await fetch(scope, { cache: "no-store" });
      if (!html.ok) throw Error("App shell unavailable");
      const assets = [
        ...(await html.clone().text()).matchAll(
          /(?:src|href)="(\.\/assets\/[^"]+)"/g,
        ),
      ];
      await cache.addAll([
        ...assets.map((m) => m[1]),
        "./icon-192.png",
        "./icon-512.png",
        "./manifest.webmanifest",
      ]);
      await cache.put(scope, html);
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheName)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(scope)) return;
  const page =
    request.mode === "navigate" &&
    new URL(request.url).pathname === new URL(scope).pathname;
  if (
    !page &&
    !request.url.startsWith(scope + "assets/") &&
    !["image", "manifest"].includes(request.destination)
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const key = page ? scope : request;
      try {
        const response = await fetch(request);
        if (response.ok && !response.redirected && !new URL(request.url).search)
          await cache.put(key, response.clone());
        return response;
      } catch {
        return (await cache.match(key)) || Response.error();
      }
    })(),
  );
});
