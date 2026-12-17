const scope = self.registration.scope;
const prefix = "memosync-ui-" + scope;
const cacheName = prefix + "7";
const files = ["icon-192.png", "icon-512.png", "manifest.webmanifest"].map(name => scope + name);

self.addEventListener("install", event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  const html = await fetch(scope, { cache: "no-store", credentials: "omit" });
  if (!html.ok || html.redirected) throw Error("App shell unavailable");
  const assets = [...(await html.clone().text()).matchAll(/(?:src|href)="\.\/(assets\/[\w.-]+\.(?:js|css))"/g)];
  if (!assets.some(m => m[1].endsWith(".js"))) throw Error("Missing app script");
  await cache.addAll([...assets.map(m => scope + m[1]), ...files]);
  await cache.put(scope, html);
})()));

self.addEventListener("activate", event => event.waitUntil((async () => {
  for (const name of await caches.keys())
    if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(scope)) return;
  const url = new URL(request.url);
  const page = request.mode === "navigate" && url.pathname === new URL(scope).pathname;
  const asset = /^assets\/[\w.-]+\.(js|css)$/.test(request.url.slice(scope.length));
  if (!page && !asset && !files.includes(request.url)) return;
  event.respondWith((async () => {
    // Only the public shell and static files installed as a set can be read here.
    const cache = await caches.open(cacheName);
    const cached = await cache.match(page ? scope : request.url, { ignoreVary: true });
    if (!page && cached) return cached;
    try {
      const res = await fetch(request);
      return res.status >= 500 && cached ? cached : res;
    } catch {
      return cached || Response.error();
    }
  })());
});
