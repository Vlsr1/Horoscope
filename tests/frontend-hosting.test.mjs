import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import http from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createBackendRuntime } from "../web/backend/runtime.mjs";

const shell = [
  '<!doctype html><html lang="ru"><head><meta charset="UTF-8" />',
  '<meta name="description" content="demo description" />',
  '<meta property="og:title" content="Horoscope demo" />',
  '<meta property="og:image" content="/og-image.png" />',
  "<title>Horoscope demo</title></head><body><div id=\"root\">Horoscope demo</div></body></html>",
].join("");

// A raw request: the fetch implementation in Node answers from its own cache after a 304.
function requestPage(port, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const request = http.request({ host: "127.0.0.1", port, path, headers }, (response) => {
      let text = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => { text += chunk; });
      response.on("end", () => resolve({ status: response.statusCode, text }));
    });
    request.on("error", reject);
    request.end();
  });
}

test("Backend hosts the website and admin page with public assets while keeping API routes separate", async () => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-frontend-hosting-"));
  const dataDirectory = join(temp.path, "data");
  const frontendDirectory = join(temp.path, "site");
  await mkdir(join(frontendDirectory, "assets"), { recursive: true });
  await mkdir(join(frontendDirectory, "fonts"));
  await writeFile(join(frontendDirectory, "index.html"), shell);
  await writeFile(join(frontendDirectory, "assets", "app.js"), "export {};");
  await writeFile(join(frontendDirectory, "fonts", "demo.woff2"), "font-placeholder");
  await writeFile(join(frontendDirectory, "sw.js"), "self.addEventListener('fetch', () => {});");
  await mkdir(join(frontendDirectory, "api"));
  await writeFile(join(frontendDirectory, "api", "reserved"), "must not be served");
  await writeFile(join(frontendDirectory, ".env"), "local-only-placeholder");
  await mkdir(dataDirectory);
  await writeFile(join(dataDirectory, "users.json"), '{"test":"private placeholder"}');

  const { app } = createBackendRuntime({ env: {}, dataDirectory, frontendDirectory });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  const base = "http://127.0.0.1:" + port;
  try {
    const titles = { "/": "Horoscope demo", "/admin": "Администрирование · Horoscope", "/signs": "Все знаки на сегодня · Зодиак" };
    for (const [path, title] of Object.entries(titles)) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /text\/html/);
      // The page shell must be revalidated so a new build is picked up.
      assert.equal(response.headers.get("cache-control"), "no-cache");
      const html = await response.text();
      assert.ok(html.includes(`<title>${title}</title>`), `${path}: ${title}`);
      // Crawlers need an absolute image address; the loopback host is safe to reflect.
      assert.match(html, new RegExp('property="og:image" content="' + base + '/og-image\\.png"'));
    }
    const asset = await fetch(base + "/assets/app.js");
    assert.equal(await asset.text(), "export {};");
    // Files with a content hash in the name never change under the same URL.
    assert.equal(asset.headers.get("cache-control"), "public, max-age=31536000, immutable");
    assert.equal((await fetch(base + "/fonts/demo.woff2")).headers.get("cache-control"), "public, max-age=86400");
    assert.equal((await fetch(base + "/sw.js")).headers.get("cache-control"), "no-cache");
    const status = await fetch(base + "/api/status");
    assert.equal(status.status, 200);
    assert.equal(status.headers.get("cache-control"), "no-store");
    assert.equal((await fetch(base + "/api/admin/draft")).status, 401);
    for (const path of ["/api/reserved", "/.env", "/data/users.json", "/assets/missing.js"]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 404, path);
      assert.equal((await response.json()).error, "route_not_found");
    }

    // A host that is not a plain name is never reflected into the page.
    const { text: unsafe } = await requestPage(port, "/", { host: 'evil"><script' });
    assert.match(unsafe, /property="og:image" content="\/og-image\.png"/);
    assert.equal(unsafe.includes("evil"), false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("page titles follow the address for crawlers and messengers", async () => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-page-meta-"));
  const dataDirectory = join(temp.path, "data");
  const frontendDirectory = join(temp.path, "site");
  await mkdir(frontendDirectory, { recursive: true });
  await mkdir(dataDirectory);
  await writeFile(join(frontendDirectory, "index.html"), shell);

  const { app } = createBackendRuntime({ env: {}, dataDirectory, frontendDirectory });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  try {
    const titles = {};
    for (const path of ["/history/2026-12-21", "/?sign=leo", "/signs", "/about", "/history"]) {
      const response = await fetch("http://127.0.0.1:" + port + path);
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get("cache-control"), "no-cache", path);
      titles[path] = /<title>([^<]*)<\/title>/.exec(await response.text())[1];
    }
    assert.deepEqual(titles, {
      "/history/2026-12-21": "Гороскоп за 21 декабря 2026 · Зодиак",
      "/?sign=leo": "Лев: ежедневный гороскоп · Зодиак",
      "/signs": "Все знаки на сегодня · Зодиак",
      "/about": "О проекте · Зодиак",
      "/history": "История публикаций · Зодиак",
    });
    // Revalidation keeps an unchanged page cheap.
    const first = await fetch("http://127.0.0.1:" + port + "/signs");
    await first.text();
    const { status, text } = await requestPage(port, "/signs", { "If-None-Match": first.headers.get("etag") });
    assert.equal(status, 304);
    assert.equal(text, "");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
