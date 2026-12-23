import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir, mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createBackendRuntime } from "../web/backend/runtime.mjs";

test("Backend hosts the website and admin page with public assets while keeping API routes separate", async () => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-frontend-hosting-"));
  const dataDirectory = join(temp.path, "data");
  const frontendDirectory = join(temp.path, "site");
  await mkdir(join(frontendDirectory, "assets"), { recursive: true });
  await mkdir(join(frontendDirectory, "api"));
  await writeFile(join(frontendDirectory, "index.html"), '<!doctype html><title>Horoscope demo</title>');
  await writeFile(join(frontendDirectory, "assets", "app.js"), "export {};");
  await mkdir(join(frontendDirectory, "fonts"));
  await writeFile(join(frontendDirectory, "fonts", "demo.woff2"), "font-placeholder");
  await writeFile(join(frontendDirectory, "sw.js"), "self.addEventListener('fetch', () => {});");
  await writeFile(join(frontendDirectory, "api", "reserved"), "must not be served");
  await writeFile(join(frontendDirectory, ".env"), "local-only-placeholder");
  await mkdir(dataDirectory);
  await writeFile(join(dataDirectory, "users.json"), '{"test":"private placeholder"}');

  const { app } = createBackendRuntime({ env: {}, dataDirectory, frontendDirectory });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  try {
    for (const path of ["/", "/admin"]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /text\/html/);
      // The page shell must be revalidated so a new build is picked up.
      assert.equal(response.headers.get("cache-control"), "no-cache");
      assert.match(await response.text(), /Horoscope demo/);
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
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
