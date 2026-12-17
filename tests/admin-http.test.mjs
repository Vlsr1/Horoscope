import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createApp } from "../web/backend/app.mjs";

const password = "test-only-admin-password";

async function setup(t, overrides = {}) {
  const draft = { id: "draft-1", forecastDate: "2026-12-17", horoscopes: {} };
  let prompt = "Первоначальный промпт.";
  let published = null;
  const admin = {
    password,
    publication: {
      getDraft: async () => draft,
      getStatistics: () => ({ lastGeneration: null }),
      generateDraft: async () => ({ kind: "draft", draft }),
      publishDraft: async (id) => {
        if (id !== draft.id) return { kind: "not_found" };
        published = id;
        return { kind: "published", id, forecastDate: draft.forecastDate };
      },
    },
    settings: {
      getConnection: async () => ({ model: "fixture-model", keyConfigured: true }),
      updateConnection: async ({ model }) => ({ model, keyConfigured: true }),
      getPrompt: async () => ({ prompt }),
      updatePrompt: async (text) => { prompt = text; return { prompt }; },
    },
    ...overrides,
  };
  const server = createApp({ admin }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = "http://127.0.0.1:" + server.address().port;
  const request = async (path, { method = "GET", headers = {}, body } = {}) => {
    const response = await fetch(origin + "/api/admin" + path, {
      method,
      headers: body === undefined ? headers : { "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, headers: response.headers, body: await response.json() };
  };
  return { origin, request, published: () => published };
}

async function login({ request, origin }) {
  const response = await request("/login", { method: "POST", headers: { origin }, body: { password } });
  assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /Path=\/api\/admin/i);
  const csrf = response.headers.get("x-csrf-token");
  assert.ok(csrf);
  return { cookie: cookie.split(";")[0], "x-csrf-token": csrf, origin };
}

test("admin login, CSRF, settings allowlist, confirmation by identifier and logout", async (t) => {
  const app = await setup(t);
  const { request } = app;
  assert.equal((await request("/prompt")).status, 401);
  assert.equal((await request("/login", {
    method: "POST", headers: { origin: "http://example.test" }, body: { password },
  })).status, 403);
  const headers = await login(app);
  const settings = await request("/deepseek/settings", { headers });
  assert.deepEqual(settings.body, { model: "fixture-model", keyConfigured: true });
  assert.ok(settings.headers.get("x-csrf-token"));
  assert.equal((await request("/deepseek/settings", {
    method: "PUT", headers, body: { model: "fixture-model", endpoint: "https://example.test" },
  })).status, 400);
  assert.equal((await request("/prompt", {
    method: "PUT", headers: { cookie: headers.cookie, origin: app.origin }, body: { prompt: "Текст" },
  })).status, 403);
  assert.equal((await request("/prompt", {
    method: "PUT", headers: { ...headers, origin: "http://example.test" }, body: { prompt: "Текст" },
  })).status, 403);
  assert.deepEqual((await request("/prompt", {
    method: "PUT", headers, body: { prompt: "Новый текст." },
  })).body, { prompt: "Новый текст." });
  assert.deepEqual((await request("/prompt", { headers })).body, { prompt: "Новый текст." });
  assert.equal((await request("/generate", { method: "POST", headers })).body.draft.id, "draft-1");
  assert.equal(app.published(), null);
  assert.equal((await request("/publish", { method: "POST", headers, body: { id: "other-id" } })).status, 404);
  assert.equal((await request("/draft", { headers })).body.draft.id, "draft-1");
  assert.equal((await request("/publish", { method: "POST", headers, body: { id: "draft-1" } })).status, 200);
  assert.equal(app.published(), "draft-1");
  assert.deepEqual((await request("/logout", { method: "POST", headers })).body, { authenticated: false });
  assert.equal((await request("/draft", { headers })).status, 401);
});

test("admin session expires after eight hours and password failures are limited", async (t) => {
  let time = 0;
  const app = await setup(t, { clock: () => time });
  const headers = await login(app);
  time += 8 * 60 * 60 * 1000;
  assert.equal((await app.request("/stats", { headers })).status, 401);
  for (let count = 0; count < 5; count += 1) {
    assert.equal((await app.request("/login", {
      method: "POST", headers, body: { password: "wrong" },
    })).status, 401);
  }
  assert.equal((await app.request("/login", {
    method: "POST", headers, body: { password },
  })).status, 429);
});
