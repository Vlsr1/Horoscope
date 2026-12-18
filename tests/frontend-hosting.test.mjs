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
      assert.match(await response.text(), /Horoscope demo/);
    }
    assert.equal(await (await fetch(base + "/assets/app.js")).text(), "export {};");
    assert.equal((await fetch(base + "/api/status")).status, 200);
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
