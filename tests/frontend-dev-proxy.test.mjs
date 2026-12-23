import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import viteConfig from "../web/frontend/vite.config.mjs";

const frontendSources = new URL("../web/frontend/src/", import.meta.url);

function apiPrefixesUsedByFrontend() {
  const prefixes = new Set();
  for (const name of readdirSync(frontendSources)) {
    if (!/\.m?jsx?$/.test(name)) {
      continue;
    }
    const source = readFileSync(new URL(name, frontendSources), "utf8");
    for (const [, path] of source.matchAll(/["'`](\/api\/[a-z]+)/g)) {
      prefixes.add(path);
    }
  }
  return [...prefixes].sort();
}

// Vite proxies a request when a string key is its prefix or a "^" key matches as a regexp.
function proxyRulesCovering(path) {
  return Object.keys(viteConfig.server.proxy).filter((key) => (
    key.startsWith("^") ? new RegExp(key).test(path) : path.startsWith(key)
  )).length;
}

test("dev server proxy forwards every API prefix the frontend calls", () => {
  const prefixes = apiPrefixesUsedByFrontend();
  assert.deepEqual(prefixes, ["/api/admin", "/api/archive", "/api/horoscopes", "/api/status"]);
  for (const prefix of prefixes) {
    assert.equal(proxyRulesCovering(`${prefix}/probe`), 1, `${prefix}/… must reach the backend through the dev proxy`);
  }
});

test("public API rules do not swallow unrelated /api paths", () => {
  for (const path of ["/api/archivex", "/api/status-page", "/api/horoscopes-old", "/api/unknown"]) {
    assert.equal(proxyRulesCovering(path), 0, `${path} must not be proxied`);
  }
});
