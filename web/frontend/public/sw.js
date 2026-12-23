// Cache strategy for the installed site: pages and API answers are read from the network
// and kept for offline, hashed assets live in the cache, the admin panel is never stored.
const version = "horoscope-v1";
const cacheFirstPaths = ["/assets/", "/fonts/", "/zodiac/", "/icons/", "/favicon.svg", "/og-image.png"];
const pages = /^\/(?:signs|about|history(?:\/\d{4}-\d{2}-\d{2})?)?\/?$/;

function plan(url, destination) {
  const pathname = url.pathname;
  if (pathname === "/sw.js" || pathname === "/manifest.webmanifest" || destination === "manifest" ||
      pathname === "/admin" || pathname === "/admin/" || pathname.startsWith("/api/admin/")) {
    return "never";
  }
  if (pathname.startsWith("/api/")) {
    return "network-first";
  }
  if (destination === "document") {
    return pages.test(pathname) ? "network-first" : "never";
  }
  return cacheFirstPaths.some((prefix) => pathname.startsWith(prefix)) ? "cache-first" : "never";
}

async function networkFirst(request, cache) {
  let response;
  try {
    response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const stored = await cache.match(request);
    if (stored) {
      return stored;
    }
    throw new Error("offline and not cached");
  }
}

async function cacheFirst(request, cache) {
  const stored = await cache.match(request);
  if (stored) {
    return stored;
  }
  cache.put(request, (await fetch(request)).clone());
  return cache.match(request);
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(version).then((cache) => cache.add("/")).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name !== version) {
        await caches.delete(name);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET") {
    return;
  }
  const strategy = plan(url, event.request.destination);
  if (strategy === "never") {
    return;
  }
  const cache = caches.open(version);
  event.respondWith(strategy === "cache-first"
    ? cacheFirst(event.request, cache)
    : networkFirst(event.request, cache));
});
