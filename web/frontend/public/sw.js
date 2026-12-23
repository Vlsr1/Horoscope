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

async function networkFirst(request, { fallback } = {}) {
  const cache = await caches.open(version);
  try {
    const response = await fetch(request);
    if (response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const stored = await cache.match(request);
    if (stored) {
      return stored;
    }
    if (fallback) {
      // A graceful page instead of a browser error when even the shell is missing.
      return new Response(fallback, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
    throw new Error("offline and not cached");
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(version);
  const stored = await cache.match(request);
  if (stored) {
    return stored;
  }
  const response = await fetch(request);
  cache.put(request, response.clone());
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    const shell = await fetch("/", { cache: "no-cache" }).catch(() => null);
    if (shell?.ok) {
      await cache.put("/", shell);
    }
  })());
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

const offlinePage = "<!doctype html><html lang=\"ru\"><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><title>Horoscope</title><p style=\"font: 16px system-ui; padding: 2rem\">Нет соединения. Откройте страницу ещё раз, когда сеть появится — последний загруженный прогноз вернётся сам.</p>";

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET") {
    return;
  }
  const strategy = plan(url, event.request.destination);
  if (strategy === "never") {
    return;
  }
  event.respondWith(strategy === "cache-first"
    ? cacheFirst(event.request)
    : networkFirst(event.request, event.request.destination === "document" ? { fallback: offlinePage } : {}));
});
