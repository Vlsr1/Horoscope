import assert from "node:assert/strict";
import { once } from "node:events";
import { copyFile, mkdtempDisposable } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createBackendClient } from "../telegram/src/backend-client.mjs";
import { createApp } from "../web/backend/app.mjs";
import { loadForecast } from "../web/frontend/src/forecast-api.mjs";

const token = "test-only-backend-token";

async function listen(t, options) {
  const server = createApp(options).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  return "http://127.0.0.1:" + server.address().port;
}

test("the bot and the site read the same previous publication from Backend", async (t) => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-telegram-"));
  const options = {
    now: () => new Date("2026-12-16T09:00:00Z"),
    publishedDirectory: temp.path,
    getGenerationStatus: () => "failed",
  };
  await copyFile(
    new URL("./fixtures/forecast-example.json", import.meta.url),
    join(temp.path, "prognoz_2026-12-15.json"),
  );
  const baseUrl = await listen(t, options);
  const bot = createBackendClient({ baseUrl, token });
  const site = await loadForecast({ fetcher: (path, init) => fetch(baseUrl + path, init) });
  assert.deepEqual(await bot.getForecast("pisces"), {
    kind: "ready", forecastDate: site.forecastDate, isFallback: true, horoscope: site.horoscopes.pisces,
  });
  assert.equal(site.forecastDate, "2026-12-15");
});

test("bot preferences persist for fresh bot and Backend instances", async (t) => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-telegram-"));
  const options = { preferencesFile: join(temp.path, "users.json"), botToken: token };
  const baseUrl = await listen(t, options);
  const client = createBackendClient({ baseUrl, token });
  assert.equal(await client.getPreferences("12345"), null);
  const preferences = { sign: "pisces", lang: "en" };
  await client.setPreferences("12345", preferences);
  const restarted = createBackendClient({ baseUrl: await listen(t, options), token });
  assert.deepEqual(await restarted.getPreferences("12345"), preferences);
  await assert.rejects(createBackendClient({ baseUrl, token: "wrong" }).getPreferences("12345"),
    /Backend request failed/);
});

test("the bot distinguishes generation, no publication and a Backend error", async () => {
  for (const [generationStatus, kind] of [["generating", "generating"], ["failed", "empty"]]) {
    const fetcher = async (url, init) => {
      assert.equal(new Headers(init.headers).has("authorization"), false);
      return url.pathname === "/api/status"
        ? Response.json({ generationStatus, forecastDate: null })
        : Response.json({}, { status: 404 });
    };
    const client = createBackendClient({ baseUrl: "http://127.0.0.1:3000", token, fetcher });
    assert.deepEqual(await client.getForecast("pisces"), { kind });
  }
  const client = createBackendClient({
    baseUrl: "http://127.0.0.1:3000", token, fetcher: async () => Response.json({}, { status: 503 }),
  });
  await assert.rejects(client.getForecast("pisces"), /Backend request failed/);
});

test("the bot retries the forecast when publication completes between requests", async () => {
  const paths = [];
  const horoscope = {
    name: { ru: "Рыбы", en: "Pisces" },
    prognoz: { ru: "Текст", en: "Forecast" },
  };
  const client = createBackendClient({
    baseUrl: "http://127.0.0.1:3000", token,
    fetcher: async (url, init) => {
      paths.push(url.pathname);
      assert.equal(init.redirect, "error");
      if (paths.length === 1) {
        return Response.json({}, { status: 404 });
      }
      if (paths.length === 2) {
        return Response.json({ generationStatus: "idle", forecastDate: "2026-12-16" });
      }
      return Response.json({ forecastDate: "2026-12-16", isFallback: false, horoscopes: { pisces: horoscope } });
    },
  });
  assert.deepEqual(await client.getForecast("pisces"), {
    kind: "ready", forecastDate: "2026-12-16", isFallback: false, horoscope,
  });
  assert.deepEqual(paths, ["/api/horoscopes/pisces", "/api/status", "/api/horoscopes/pisces"]);
});
