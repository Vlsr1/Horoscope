// What the service worker should do with a request. Pure, so the routing table is testable.
const cacheFirst = ["/assets/", "/fonts/", "/zodiac/", "/icons/", "/favicon.svg", "/og-image.png"];
const pages = /^\/(?:signs|about|history(?:\/\d{4}-\d{2}-\d{2})?)?\/?$/;

export function requestPlan({ pathname, destination }) {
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
  if (cacheFirst.some((prefix) => pathname.startsWith(prefix))) {
    return "cache-first";
  }
  return "never";
}
