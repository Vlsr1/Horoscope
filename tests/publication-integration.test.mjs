import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempDisposable, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createApp } from "../web/backend/app.mjs";
import { startPublicationScheduler } from "../web/backend/services/publication-scheduler.mjs";
import { createPublicationService } from "../web/backend/services/publication-service.mjs";
import { createPublicationStore } from "../web/backend/services/publication-store.mjs";

const fixture = JSON.parse(await readFile(new URL("./fixtures/forecast-example.json", import.meta.url), "utf8"));
const revised = structuredClone(fixture);
revised.aries.prognoz.ru = "Текст новой публикации.";

test("the public API preserves the previous date during a failed generation and switches after publication", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "horoscope-publication-api-"));
  const publishedDirectory = join(directory.path, "forecasts");
  const store = createPublicationStore({ publishedDirectory, draftFile: join(directory.path, "drafts", "latest.json") });
  await store.writePublication("2026-12-16", fixture);

  let date = new Date("2026-12-16T21:00:00Z");
  const now = () => date;
  const entered = Promise.withResolvers();
  const finish = Promise.withResolvers();
  let runs = 0;
  const service = createPublicationService({
    now, store,
    generate: async () => {
      if (++runs === 1) {
        entered.resolve();
        return finish.promise;
      }
      return { kind: "ready", attempts: 1, horoscopes: revised };
    },
  });
  const server = createApp({
    now, publishedDirectory, getGenerationStatus: service.getGenerationStatus,
  }).listen(0, "127.0.0.1");
  await once(server, "listening");

  const request = async (path) => {
    const response = await fetch("http://127.0.0.1:" + server.address().port + path);
    assert.equal(response.status, 200);
    return response.json();
  };
  let noon;
  const scheduler = startPublicationScheduler({
    schedule(_expression, task) {
      noon = task;
      return { stop() {} };
    },
    runAutomatic: service.runAutomatic,
  });
  try {
    await entered.promise;
    const previous = await request("/api/horoscopes");
    assert.equal(previous.requestedDate, "2026-12-17");
    assert.equal(previous.forecastDate, "2026-12-16");
    assert.equal((await request("/api/status")).generationStatus, "generating");
    assert.deepEqual(await service.generateDraft(), { kind: "busy" });

    finish.resolve({ kind: "failed", attempts: 5, reason: "invalid_response" });
    await scheduler.startup;
    assert.equal((await request("/api/status")).generationStatus, "failed");
    assert.equal((await request("/api/horoscopes/aries")).forecastDate, "2026-12-16");

    date = new Date("2026-12-17T09:00:00Z");
    await noon();
    const current = await request("/api/horoscopes/aries");
    assert.equal(current.forecastDate, "2026-12-17");
    assert.equal(current.horoscopes.aries.prognoz.ru, revised.aries.prognoz.ru);
    assert.equal((await request("/api/status")).generationStatus, "idle");
    await noon();
    assert.equal(runs, 2);
  } finally {
    finish.resolve({ kind: "failed", attempts: 0 });
    await scheduler.startup;
    scheduler.stop();
    await new Promise((resolve) => server.close(resolve));
  }
});
