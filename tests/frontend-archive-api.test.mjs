import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { loadArchiveDay, loadArchiveList } from "../web/frontend/src/forecast-api.mjs";

const horoscopes = JSON.parse(await readFile(
  new URL("./fixtures/forecast-example.json", import.meta.url),
  "utf8",
));

function mockFetch(responses) {
  const queue = [...responses];
  return async (url) => {
    const [path, status, value] = queue.shift();
    assert.equal(url, path);
    return Response.json(value, { status });
  };
}

test("loads the archive date list", async () => {
  const fetcher = mockFetch([["/api/archive", 200, { dates: ["2026-12-21", "2026-12-20"] }]]);
  assert.deepEqual(await loadArchiveList({ fetcher }), { kind: "ready", dates: ["2026-12-21", "2026-12-20"] });
});

test("rejects a malformed archive date list", async () => {
  for (const payload of [{}, { dates: "2026-12-21" }, { dates: ["21.12.2026"] }, { dates: ["2026-13-40"] }]) {
    await assert.rejects(loadArchiveList({
      fetcher: mockFetch([["/api/archive", 200, payload]]),
    }), /Invalid archive response/);
  }
});

test("reports a server or network failure for the archive list", async () => {
  await assert.rejects(loadArchiveList({
    fetcher: mockFetch([["/api/archive", 503, {}]]),
  }));
  await assert.rejects(loadArchiveList({
    fetcher: async () => { throw new TypeError("Network unavailable"); },
  }));
});

test("loads an archived day and keeps only the requested date", async () => {
  const fetcher = mockFetch([["/api/archive/2026-12-21", 200, { forecastDate: "2026-12-21", horoscopes }]]);
  assert.deepEqual(await loadArchiveDay("2026-12-21", { fetcher }), {
    kind: "ready", forecastDate: "2026-12-21", horoscopes,
  });
});

test("treats a missing day as a normal outcome", async () => {
  const fetcher = mockFetch([["/api/archive/2026-12-20", 404, { error: "archive_not_found", message: "No archived forecast for this date" }]]);
  assert.deepEqual(await loadArchiveDay("2026-12-20", { fetcher }), { kind: "missing" });
  assert.deepEqual(await loadArchiveDay("not-a-date", {
    fetcher: async () => { throw new Error("must not be called"); },
  }), { kind: "missing" });
});

test("rejects a damaged or mismatched archive day response", async () => {
  for (const payload of [
    { forecastDate: "2026-12-20", horoscopes },
    { forecastDate: "2026-12-21", horoscopes: { ...horoscopes, pisces: { prognoz: { ru: "Текст" } } } },
  ]) {
    await assert.rejects(loadArchiveDay("2026-12-21", {
      fetcher: mockFetch([["/api/archive/2026-12-21", 200, payload]]),
    }), /Invalid archive response/);
  }
});
