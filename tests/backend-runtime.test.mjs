import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempDisposable, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import cron from "node-cron";
import { createBackendRuntime, readBotUsername, readListenOptions } from "../web/backend/runtime.mjs";
import { readAvailableForecast } from "../web/backend/services/forecast-store.mjs";

const fixture = await readFile(new URL("./fixtures/forecast-example.json", import.meta.url), "utf8");
const now = () => new Date("2026-12-17T09:00:00Z");

test("local startup uses loopback while Compose can set the internal listening address", () => {
  assert.deepEqual(readListenOptions({}), { host: "127.0.0.1", port: 3000 });
  assert.deepEqual(readListenOptions({ HOST: "0.0.0.0", PORT: "3000" }), {
    host: "0.0.0.0", port: 3000,
  });
});

test("the bot username comes from the environment and must look like a Telegram username", () => {
  assert.equal(readBotUsername({ TELEGRAM_BOT_USERNAME: "horoscope_demo_bot" }), "horoscope_demo_bot");
  assert.equal(readBotUsername({ TELEGRAM_BOT_USERNAME: " @horoscope_demo_bot " }), "horoscope_demo_bot");
  assert.equal(readBotUsername({}), undefined);
  for (const value of ["t.me/bot", "has space", "ab", "x".repeat(33), "@"]) {
    assert.equal(readBotUsername({ TELEGRAM_BOT_USERNAME: value }), undefined, value);
  }
});

test("the runtime uses node-cron for Moscow noon and publishes the startup result through the real store", async () => {
  await using data = await mkdtempDisposable(join(tmpdir(), "horoscope-runtime-"));
  const publishedDirectory = join(data.path, "forecasts");
  let task;
  let calls = 0;
  const runtime = createBackendRuntime({
    env: { DEEPSEEK_API_KEY: "test-key-not-real", DEEPSEEK_MODEL: "fixture-model" },
    dataDirectory: data.path, now,
    fetcher: async () => {
      calls += 1;
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: fixture } }] });
    },
    schedule: (...args) => { task = cron.schedule(...args); return task; },
  });
  const schedule = runtime.startScheduling();
  try {
    const time = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Moscow", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    assert.equal(time.format(task.getNextRun()), "12:00");
    await schedule.startup;
    assert.equal(calls, 1);
    assert.equal((await readAvailableForecast(publishedDirectory, now())).publication.date, "2026-12-17");
  } finally {
    await schedule.stop();
    await task.destroy();
  }
});

test("a local Backend startup without credentials never calls DeepSeek", async () => {
  await using data = await mkdtempDisposable(join(tmpdir(), "horoscope-runtime-"));
  let calls = 0;
  const runtime = createBackendRuntime({
    env: {}, now, dataDirectory: data.path,
    schedule: () => ({ stop() {} }),
    fetcher: async () => { calls += 1; throw new Error("Unexpected request"); },
  });
  const server = runtime.app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const schedule = runtime.startScheduling();
  try {
    await schedule.startup;
    assert.equal(calls, 0);
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/status");
    assert.deepEqual(await response.json(), {
      requestedDate: "2026-12-17", forecastDate: null, isFallback: false, generationStatus: "failed",
      botUsername: null,
    });
  } finally {
    await schedule.stop();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("a configured bot username reaches the public status", async () => {
  await using data = await mkdtempDisposable(join(tmpdir(), "horoscope-bot-username-"));
  const runtime = createBackendRuntime({
    env: { TELEGRAM_BOT_USERNAME: "demo_bot" },
    dataDirectory: data.path,
    now,
    schedule: () => ({ stop() {} }),
    fetcher: async () => { throw new Error("Unexpected request"); },
  });
  const server = runtime.app.listen(0, "127.0.0.1");
  await once(server, "listening");
  let schedule;
  try {
    schedule = runtime.startScheduling();
    await schedule.startup;
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/status");
    assert.equal((await response.json()).botUsername, "demo_bot");
  } finally {
    await schedule.stop();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("the saved prompt is used on demand and a draft becomes public only after confirmation", async () => {
  await using data = await mkdtempDisposable(join(tmpdir(), "horoscope-admin-runtime-"));
  const prompt = "Используйте более короткие предложения.";
  const env = {
    ADMIN_PASSWORD: "test-password",
    DEEPSEEK_SETTINGS_MASTER_KEY: Buffer.alloc(32, 54).toString("base64"),
  };
  let generationRequests = 0;
  const runtime = createBackendRuntime({
    env, dataDirectory: data.path, now,
    fetcher: async (_url, init) => {
      generationRequests += 1;
      assert.equal(init.headers.Authorization, "Bearer test-key-from-settings");
      const request = JSON.parse(init.body);
      assert.equal(request.model, "model-from-settings");
      assert.ok(request.messages[1].content.includes(prompt));
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: fixture } }] });
    },
  });
  const server = runtime.app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const headers = { origin, "Content-Type": "application/json" };
  const admin = (path, method, body) => fetch(origin + "/api/admin" + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
  });
  try {
    const login = await admin("/login", "POST", { password: env.ADMIN_PASSWORD });
    assert.equal(login.status, 200);
    headers.cookie = login.headers.get("set-cookie").split(";")[0];
    headers["x-csrf-token"] = login.headers.get("x-csrf-token");

    const connection = await admin("/deepseek/settings", "PUT", {
      model: "model-from-settings", apiKey: "test-key-from-settings",
    });
    assert.deepEqual(await connection.json(), { model: "model-from-settings", keyConfigured: true });
    assert.deepEqual(await (await admin("/prompt", "PUT", { prompt })).json(), { prompt });
    assert.equal(generationRequests, 0);

    const generated = await admin("/generate", "POST");
    assert.equal(generated.status, 200);
    const { draft } = await generated.json();
    assert.equal((await admin("/draft", "GET").then((response) => response.json())).draft.id, draft.id);
    assert.equal((await fetch(origin + "/api/horoscopes")).status, 404);
    assert.equal((await admin("/publish", "POST", { id: draft.id })).status, 200);
    const publicResponse = await fetch(origin + "/api/horoscopes");
    assert.equal((await publicResponse.json()).forecastDate, "2026-12-17");
    assert.equal(generationRequests, 1);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
