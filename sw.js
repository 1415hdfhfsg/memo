const scope = self.registration.scope;
const prefix = "memosync-ui-" + scope;
const cacheName = prefix + "11";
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


self.addEventListener("push", event => event.waitUntil((async()=>{
  const notice=event.data?.json();
  const cache=await caches.open("memosync-alert-device");
  const id=await (await cache.match(scope+"active-device"))?.text();
  if(!id||id!==notice?.device||!Number.isFinite(notice.start)||notice.start<=Date.now())return;
  const minutes=Math.ceil((notice.start-Date.now())/60000);
  await self.registration.showNotification(notice.title,{
    body:(notice.sport?"경기":"일정")+" 시작 "+minutes+"분 전",
    tag:notice.tag,icon:scope+"icon-192.png",data:{start:notice.start}
  });
})()));
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const start=event.notification.data?.start;
  if(!Number.isFinite(start))return;
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:"window"});
    const page=windows.find(w=>w.url.startsWith(scope));
    if(page){
      await page.focus();
      page.postMessage({action:"show-calendar",start});
    }else await self.clients.openWindow(scope+"?calendar="+start);
  })());
});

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
