import assert from "node:assert/strict";
import { test } from "node:test";
import { requestPlan } from "../web/frontend/src/sw-strategy.mjs";

const page = (pathname) => requestPlan({ pathname, destination: "document", accept: "text/html,*/*;q=0.8" });
const data = (pathname) => requestPlan({ pathname, destination: "", accept: "application/json" });
const file = (pathname, destination) => requestPlan({ pathname, destination, accept: "*/*" });

test("pages and API answers prefer the network and fall back to the cache offline", () => {
  for (const path of ["/", "/signs", "/history", "/history/2026-12-21", "/about"]) {
    assert.equal(page(path), "network-first", path);
  }
  for (const path of ["/api/horoscopes", "/api/horoscopes/leo", "/api/status", "/api/archive", "/api/archive/2026-12-21"]) {
    assert.equal(data(path), "network-first", path);
  }
});

test("scripts, fonts and images are served from the cache first", () => {
  assert.equal(file("/assets/index-D4L4pcM.js", "script"), "cache-first");
  assert.equal(file("/assets/index-BvcbvKWa.css", "style"), "cache-first");
  assert.equal(file("/fonts/playfair-cyrillic.woff2", "font"), "cache-first");
  assert.equal(file("/zodiac/leo.webp", "image"), "cache-first");
  assert.equal(file("/favicon.svg", "image"), "cache-first");
  assert.equal(file("/icons/icon-192.png", "image"), "cache-first");
  assert.equal(file("/og-image.png", "image"), "cache-first");
});

test("the admin panel, its API, the worker and the manifest are never touched", () => {
  assert.equal(page("/admin"), "never");
  assert.equal(page("/admin/"), "never");
  assert.equal(data("/api/admin/draft"), "never");
  assert.equal(data("/api/admin/login"), "never");
  assert.equal(file("/sw.js", "script"), "never");
  assert.equal(file("/manifest.webmanifest", "manifest"), "never");
});

test("unknown addresses are left to the browser", () => {
  assert.equal(page("/nowhere"), "never");
  assert.equal(page("/history/not-a-date"), "never");
  assert.equal(page("/api/unknown"), "network-first");
});
