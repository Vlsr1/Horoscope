import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createApp } from "../web/backend/app.mjs";

const password = "test-only-admin-password";
const horoscopes = JSON.parse(await readFile(
  new URL("./fixtures/forecast-example.json", import.meta.url),
  "utf8",
));

async function setup(t, overrides = {}) {
  let draft = { id: "draft-1", forecastDate: "2026-12-17", horoscopes: {} };
  let draftCounter = 1;
  let prompt = "Первоначальный промпт.";
  let published = null;
  const admin = {
    password,
    publication: {
      getDraft: async () => draft,
      getStatistics: () => ({ lastGeneration: null }),
      generateDraft: async () => ({ kind: "draft", draft }),
      editDraft: async (id, edited) => {
        if (id !== draft.id) return { kind: "not_found" };
        draft = { id: "draft-" + ++draftCounter, forecastDate: draft.forecastDate, horoscopes: edited };
        return { kind: "draft", draft };
      },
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

test("a draft can be edited before confirmation and then carries a new identifier", async (t) => {
  const app = await setup(t);
  const headers = await login(app);
  assert.equal((await app.request("/draft", {
    method: "PUT", headers: { origin: app.origin }, body: { id: "draft-1", horoscopes },
  })).status, 401);
  assert.equal((await app.request("/draft", {
    method: "PUT", headers: { cookie: headers.cookie, origin: app.origin }, body: { id: "draft-1", horoscopes },
  })).status, 403);
  const edited = await app.request("/draft", { method: "PUT", headers, body: { id: "draft-1", horoscopes } });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.draft.id, "draft-2");
  assert.deepEqual(edited.body.draft.horoscopes, horoscopes);
  assert.equal((await app.request("/draft", { headers })).body.draft.id, "draft-2");
  // The text that was confirmed before the edit can no longer be published under its old identifier.
  assert.equal((await app.request("/publish", { method: "POST", headers, body: { id: "draft-1" } })).status, 404);
});

test("an edit that breaks the forecast is refused with the list of problems", async (t) => {
  const app = await setup(t);
  const headers = await login(app);
  const broken = {
    ...horoscopes,
    leo: { ...horoscopes.leo, prognoz: { ...horoscopes.leo.prognoz, ru: "Один абзац" } },
  };
  const response = await app.request("/draft", { method: "PUT", headers, body: { id: "draft-1", horoscopes: broken } });
  assert.equal(response.status, 400);
  assert.equal(response.body.error, "invalid_draft");
  assert.deepEqual(response.body.issues, [{ sign: "leo", field: "prognoz.ru", reason: "paragraphs" }]);
  for (const body of [{ id: "draft-1" }, { id: "draft-1", horoscopes, extra: true }, { horoscopes }, { id: "", horoscopes }]) {
    const refused = await app.request("/draft", { method: "PUT", headers, body });
    assert.equal(refused.status, 400, JSON.stringify(body));
    assert.equal(refused.body.error, "invalid_request", JSON.stringify(body));
  }
  assert.equal((await app.request("/draft", {
    method: "PUT", headers, body: { id: "unknown", horoscopes },
  })).status, 404);
});

test("an edit waits while another publication operation is running", async (t) => {
  const app = await setup(t, {
    publication: {
      editDraft: async () => ({ kind: "busy" }),
      getDraft: async () => null,
      getStatistics: () => ({ lastGeneration: null }),
    },
  });
  const headers = await login(app);
  const response = await app.request("/draft", { method: "PUT", headers, body: { id: "draft-1", horoscopes } });
  assert.equal(response.status, 409);
  assert.equal(response.body.error, "generation_busy");
});
