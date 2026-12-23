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

test("remembers the archive list for a minute and then asks again", async () => {
  let clock = 1_000_000;
  let requests = 0;
  let status = 200;
  const options = {
    now: () => clock,
    fetcher: async () => {
      requests += 1;
      return Response.json(status === 200 ? { dates: ["2026-12-21"] } : {}, { status });
    },
  };

  const first = await loadArchiveList(options);
  clock += 59_999;
  assert.deepEqual(await loadArchiveList(options), first);
  assert.equal(requests, 1);

  clock += 1;
  assert.deepEqual(await loadArchiveList(options), first);
  assert.equal(requests, 2);

  status = 503;
  clock += 60_000;
  await assert.rejects(loadArchiveList(options), /HTTP 503/);
  assert.equal(requests, 3);

  // A failure is not worth remembering: the next caller asks again right away.
  status = 200;
  assert.deepEqual(await loadArchiveList(options), first);
  assert.equal(requests, 4);
});

test("shares one in-flight archive request between concurrent callers", async () => {
  let requests = 0;
  let release;
  const fetcher = () => {
    requests += 1;
    return new Promise((resolve) => {
      release = () => resolve(Response.json({ dates: ["2026-12-21"] }));
    });
  };

  const callers = [loadArchiveList({ fetcher }), loadArchiveList({ fetcher }), loadArchiveList({ fetcher })];
  release();
  for (const list of await Promise.all(callers)) {
    assert.deepEqual(list, { kind: "ready", dates: ["2026-12-21"] });
  }
  assert.equal(requests, 1);
});

test("keeps the archive list memory separate for each fetcher", async () => {
  const list = () => Response.json({ dates: ["2026-12-21"] });
  await loadArchiveList({ fetcher: list });
  await loadArchiveList({ fetcher: list });
  const fetcher = async () => {
    assert.fail("a fresh fetcher must not reuse another fetcher's list");
  };
  await assert.rejects(loadArchiveList({ fetcher }), /must not/);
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
