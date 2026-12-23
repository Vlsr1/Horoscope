import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createApp } from "../web/backend/app.mjs";

const fixture = await readFile(new URL("./fixtures/forecast-example.json", import.meta.url), "utf8");
const token = "test-only-bot-token";
const now = () => new Date("2026-12-16T09:00:00Z");

async function start(t, options) {
  const server = createApp({ now, ...options }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  return async (path, init) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, init);
    return { status: response.status, body: await response.json() };
  };
}

test("serves the same publication through both forecast endpoints while generation fails", async (t) => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-http-"));
  let generationStatus = "generating";
  const request = await start(t, {
    publishedDirectory: temp.path,
    getGenerationStatus: () => generationStatus,
  });
  assert.equal((await request("/api/horoscopes")).status, 404);
  assert.deepEqual((await request("/api/status")).body, {
    requestedDate: "2026-12-16", forecastDate: null, isFallback: false, generationStatus, botUsername: null,
  });
  await writeFile(join(temp.path, "prognoz_2026-12-15.json"), fixture);
  const all = await request("/api/horoscopes");
  assert.equal(all.status, 200);
  assert.equal(all.body.forecastDate, "2026-12-15");
  assert.equal(all.body.isFallback, true);
  assert.deepEqual(all.body.horoscopes, JSON.parse(fixture));
  assert.equal((await request("/api/horoscopes/unknown")).status, 400);
  generationStatus = "failed";
  assert.equal((await request("/api/status")).body.generationStatus, "failed");
  assert.deepEqual((await request("/api/horoscopes/pisces")).body, {
    ...all.body, horoscopes: { pisces: all.body.horoscopes.pisces },
  });
  await writeFile(join(temp.path, "prognoz_2026-12-16.json"), fixture);
  assert.equal((await request("/api/horoscopes")).body.isFallback, false);
});

test("names the Telegram bot in the status only when it is configured", async (t) => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-bot-link-"));
  const request = await start(t, { publishedDirectory: temp.path, botUsername: "horoscope_demo_bot" });
  assert.equal((await request("/api/status")).body.botUsername, "horoscope_demo_bot");
});

test("lists archive dates and serves an archived day while hiding future, missing and damaged files", async (t) => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-archive-"));
  const request = await start(t, { publishedDirectory: temp.path });
  assert.deepEqual((await request("/api/archive")).body, { dates: [] });
  await writeFile(join(temp.path, "prognoz_2026-12-14.json"), fixture);
  await writeFile(join(temp.path, "prognoz_2026-12-15.json"), fixture);
  await writeFile(join(temp.path, "prognoz_2026-12-17.json"), fixture);
  await writeFile(join(temp.path, "prognoz_2026-12-13.json"), "{ damaged");
  await writeFile(join(temp.path, "prognoz_not-a-date.json"), fixture);
  const list = await request("/api/archive");
  assert.equal(list.status, 200);
  assert.deepEqual(list.body, { dates: ["2026-12-15", "2026-12-14"] });
  assert.deepEqual(await request("/api/archive/2026-12-14"), {
    status: 200,
    body: { forecastDate: "2026-12-14", horoscopes: JSON.parse(fixture) },
  });
  assert.equal((await request("/api/archive/2026-12-17")).status, 404);
  assert.equal((await request("/api/archive/2026-12-13")).status, 404);
  assert.equal((await request("/api/archive/2026-12-01")).status, 404);
  assert.equal((await request("/api/archive/not-a-date")).status, 400);
});

test("writes only valid preferences, retains concurrent updates and reloads them", async (t) => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-prefs-"));
  const preferencesFile = join(temp.path, "data", "users.json");
  const options = { publishedDirectory: temp.path, preferencesFile, botToken: token };
  const request = await start(t, options);
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  const put = (id, value) => request(`/api/bot/preferences/${id}`, {
    method: "PUT", headers, body: JSON.stringify(value),
  });
  const path = "/api/bot/preferences/123";
  assert.equal((await request(path)).status, 401);
  assert.equal((await request(path, { headers: { authorization: "Bearer wrong" } })).status, 401);
  assert.equal((await request(path, { headers })).status, 404);
  assert.equal((await put("123", { sign: "aries", lang: "fr" })).status, 400);
  assert.equal((await put("000", { sign: "aries", lang: "en" })).status, 400);
  const values = [{ sign: "aries", lang: "en" }, { sign: "pisces", lang: "ru" }];
  const writes = await Promise.all([put("123", values[0]), put("456", values[1])]);
  assert.deepEqual(writes, values.map((body) => ({ status: 200, body })));
  const freshRequest = await start(t, options);
  assert.deepEqual((await freshRequest(path, { headers })).body, values[0]);
  assert.deepEqual((await freshRequest("/api/bot/preferences/456", { headers })).body, values[1]);
});

test("keeps a damaged users file intact and accepts writes after the file is repaired", async (t) => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-prefs-"));
  const preferencesFile = join(temp.path, "users.json");
  await writeFile(preferencesFile, "{");
  const request = await start(t, { preferencesFile, botToken: token });
  const path = "/api/bot/preferences/123";
  const options = {
    method: "PUT",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ sign: "aries", lang: "ru" }),
  };
  assert.equal((await request(path, options)).status, 500);
  assert.equal(await readFile(preferencesFile, "utf8"), "{");
  await writeFile(preferencesFile, "{}");
  assert.equal((await request(path, options)).status, 200);
});

test("fails closed without a bot token and hides filesystem errors", async (t) => {
  await using temp = await mkdtempDisposable(join(tmpdir(), "horoscope-errors-"));
  const invalidDirectory = join(temp.path, "not-a-directory");
  await writeFile(invalidDirectory, "test");
  const request = await start(t, { publishedDirectory: invalidDirectory });
  assert.equal((await request("/api/bot/preferences/123")).status, 503);
  const response = await request("/api/horoscopes");
  assert.equal(response.status, 500);
  assert.equal(JSON.stringify(response.body).includes(temp.path), false);
});
