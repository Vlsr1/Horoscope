import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { loadForecast, watchForecast } from "../web/frontend/src/forecast-api.mjs";

const horoscopes = JSON.parse(await readFile(
  new URL("./fixtures/forecast-example.json", import.meta.url),
  "utf8",
));
const previous = {
  requestedDate: "2026-12-16", forecastDate: "2026-12-15", isFallback: true, horoscopes,
};

function mockFetch(responses, signal) {
  return async (url, options) => {
    assert.equal(options.signal, signal);
    const [path, status, value] = responses.shift();
    assert.equal(url, path);
    return Response.json(value, { status });
  };
}

test("uses a published forecast with its actual date without querying generation status", async () => {
  const signal = new AbortController().signal;
  const fetcher = mockFetch([["/api/horoscopes", 200, previous]], signal);
  assert.deepEqual(await loadForecast({ signal, fetcher }), {
    kind: "ready", forecastDate: previous.forecastDate, isFallback: true, horoscopes,
  });
});

test("distinguishes generation from a missing forecast", async () => {
  for (const [generationStatus, kind] of [
    ["generating", "generating"], ["failed", "empty"], ["idle", "empty"],
  ]) {
    const fetcher = mockFetch([
      ["/api/horoscopes", 404, {}],
      ["/api/status", 200, { generationStatus, forecastDate: null }],
    ]);
    assert.deepEqual(await loadForecast({ fetcher }), { kind });
  }
});

test("retries once when a publication appears between forecast and status requests", async () => {
  const fetcher = mockFetch([
    ["/api/horoscopes", 404, {}],
    ["/api/status", 200, { generationStatus: "idle", forecastDate: previous.forecastDate }],
    ["/api/horoscopes", 200, previous],
  ]);
  assert.equal((await loadForecast({ fetcher })).forecastDate, previous.forecastDate);
});

test("reports a server or network interruption instead of an empty forecast", async () => {
  await assert.rejects(loadForecast({
    fetcher: mockFetch([["/api/horoscopes", 503, {}]]),
  }));
  await assert.rejects(loadForecast({
    fetcher: mockFetch([["/api/horoscopes", 404, {}], ["/api/status", 500, {}]]),
  }));
  await assert.rejects(loadForecast({
    fetcher: async () => { throw new TypeError("Network unavailable"); },
  }));
});

test("rejects a successful response with an invalid date or missing sign text", async () => {
  for (const payload of [
    { ...previous, forecastDate: "2026-02-31" },
    { ...previous, horoscopes: { ...horoscopes, pisces: { prognoz: { ru: "Текст" } } } },
  ]) {
    await assert.rejects(loadForecast({
      fetcher: mockFetch([["/api/horoscopes", 200, payload]]),
    }), /Invalid forecast response/);
  }
});

test("refreshes the forecast when the tab becomes visible and stops after cleanup", async () => {
  const page = new EventTarget();
  page.visibilityState = "visible";
  const received = [];
  const today = { ...previous, forecastDate: "2026-12-16", isFallback: false };
  let requests = 0;
  const stop = watchForecast({
    page,
    fetcher: async () => Response.json(requests++ === 0 ? previous : today),
    onUpdate: (forecast) => received.push(forecast.forecastDate),
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  try {
    await settle();
    assert.deepEqual(received, ["2026-12-15"]);
    page.visibilityState = "hidden";
    page.dispatchEvent(new Event("visibilitychange"));
    await settle();
    assert.equal(requests, 1);
    page.visibilityState = "visible";
    page.dispatchEvent(new Event("visibilitychange"));
    page.dispatchEvent(new Event("visibilitychange"));
    await settle();
    assert.deepEqual(received, ["2026-12-15", "2026-12-16"]);
  } finally {
    stop();
  }
  page.dispatchEvent(new Event("visibilitychange"));
  await settle();
  assert.equal(requests, 2);
});

test("cancels the in-flight request when the forecast view is detached", async () => {
  const page = new EventTarget();
  page.visibilityState = "visible";
  let signal;
  let finish;
  const received = [];
  const stop = watchForecast({
    page,
    fetcher: (_path, options) => {
      signal = options.signal;
      return new Promise((resolve) => { finish = resolve; });
    },
    onUpdate: (forecast) => received.push(forecast),
  });
  stop();
  assert.equal(signal.aborted, true);
  finish(Response.json(previous));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(received, []);
});

test("refreshes the visible tab every minute without restarting the watcher", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const page = new EventTarget();
  page.visibilityState = "visible";
  const received = [];
  const today = { ...previous, forecastDate: "2026-12-16", isFallback: false };
  let requests = 0;
  const stop = watchForecast({
    page,
    fetcher: async () => Response.json(requests++ === 0 ? previous : today),
    onUpdate: (forecast) => received.push(forecast.forecastDate),
  });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  try {
    await settle();
    t.mock.timers.tick(59_999);
    assert.equal(requests, 1);
    t.mock.timers.tick(1);
    await settle();
    assert.deepEqual(received, ["2026-12-15", "2026-12-16"]);
  } finally {
    stop();
  }
  t.mock.timers.tick(60_000);
  assert.equal(requests, 2);
});
