/* global BUILD_ID, ASSETS */
const prefix = "crux-shell-";
const cacheName = prefix + BUILD_ID;
const allowed = new Set(ASSETS);

async function installShell() {
  const request = { credentials: "omit", cache: "reload", redirect: "error" };
  const page = await fetch("/", { ...request, headers: { Accept: "text/html" } });
  if (!page.ok || !page.headers.get("Content-Type")?.startsWith("text/html") ||
      /private|no-store/i.test(page.headers.get("Cache-Control") || "")) {
    throw new Error("The Crux shell must be public HTML.");
  }
  const cache = await caches.open(cacheName);
  await cache.addAll(ASSETS.map(path => new Request(path, request)));
  await cache.put("/", page);
}

self.addEventListener("install", event => {
  // The previous version keeps serving open sessions until their windows close.
  event.waitUntil(installShell());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data !== "crux:check-shell" || !event.ports[0]) return;
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const stored = new Set((await cache.keys()).map(request => new URL(request.url).pathname));
    event.ports[0].postMessage(stored.has("/") && ASSETS.every(path => stored.has(path)));
  })().catch(() => event.ports[0].postMessage(false)));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("Authorization")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (path === "/") {
    // Leave auth callbacks, RSC and other parameterized requests to the network.
    if (request.mode !== "navigate" || url.search) return;
  } else if (!allowed.has(path)) {
    return;
  }
  // Use the public copy. Network fallbacks never enter the cache.
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(path)) ?? fetch(request);
  })());
});
