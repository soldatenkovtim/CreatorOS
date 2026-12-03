const shell = "backstage-offline-042-v2";
const fallback = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell);
    await cache.addAll([fallback, "/brand.svg"]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("backstage-offline-") && key !== shell) {
        await caches.delete(key);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /^\/(api|source|overlay)(\/|$)/.test(url.pathname)) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(shell);
    return await cache.match(fallback) || Response.error();
  }));
});

self.addEventListener("push", (event) => {
  if (!event.data) return;
  const data = event.data.json();
  const href = typeof data.href === "string" && /^\/(?:viewer\/inventory|a\/[a-zA-Z0-9_-]+)$/.test(data.href)
    ? data.href : "/viewer/home";
  event.waitUntil(self.registration.showNotification("Backstage", {
    body: data.body, tag: data.tag, icon: "/pwa-192.png", data: { href },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL(event.notification.data.href, self.location.origin).href));
});
