import assert from "node:assert/strict";
import { mkdir, mkdtempDisposable, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readAvailableForecast } from "../web/backend/services/forecast-store.mjs";
import { createPublicationStore } from "../web/backend/services/publication-store.mjs";

const original = JSON.parse(await readFile(new URL("./fixtures/forecast-example.json", import.meta.url), "utf8"));
const revised = structuredClone(original);
revised.aries.prognoz.en = "Revised forecast.";
const date = "2026-12-17";
const now = new Date("2026-12-17T09:00:00Z");

async function setup() {
  const directory = await mkdtempDisposable(join(tmpdir(), "horoscope-publication-"));
  const paths = {
    publishedDirectory: join(directory.path, "forecasts"),
    draftFile: join(directory.path, "drafts", "latest.json"),
  };
  return { directory, paths, store: createPublicationStore(paths) };
}

test("keeps a saved draft private across restarts and reads only published forecasts", async () => {
  const { directory, paths, store } = await setup();
  await using temp = directory;
  assert.equal(await store.readDraft(), null);
  const draft = { id: "draft-1", forecastDate: date, horoscopes: revised };
  await store.writeDraft(draft);
  assert.deepEqual(await createPublicationStore(paths).readDraft(), draft);
  assert.equal((await readAvailableForecast(paths.publishedDirectory, now)).publication, null);
  assert.equal(await store.writePublication(date, revised), true);
  assert.deepEqual((await readAvailableForecast(paths.publishedDirectory, now)).publication, {
    date, horoscopes: revised,
  });
});

test("serializes writes and only explicit replacement can overwrite a valid forecast", async () => {
  const { directory, paths, store } = await setup();
  await using temp = directory;
  assert.deepEqual(await Promise.all([
    store.writePublication(date, original), store.writePublication(date, revised),
  ]), [true, false]);
  assert.deepEqual(await store.readPublication(date), original);
  assert.equal(await store.writePublication(date, revised, { replace: true }), true);
  assert.deepEqual(await store.readPublication(date), revised);
  assert.deepEqual(await readdir(paths.publishedDirectory), ["prognoz_" + date + ".json"]);
});

test("recovers from a corrupt file but preserves valid data when a write is rejected", async () => {
  const { directory, paths, store } = await setup();
  await using temp = directory;
  await mkdir(paths.publishedDirectory);
  const file = join(paths.publishedDirectory, "prognoz_" + date + ".json");
  await writeFile(file, "{");
  assert.equal(await store.readPublication(date), null);
  assert.equal(await store.writePublication(date, original), true);
  await assert.rejects(store.writePublication(date, {}, { replace: true }), /Invalid publication/);
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), original);
  await assert.rejects(store.writePublication("../outside", original), /Invalid publication/);
});

test("a date guard can reject a prepared write before rename without touching the publication", async () => {
  const { directory, paths, store } = await setup();
  await using temp = directory;
  await store.writePublication(date, original);
  assert.equal(await store.writePublication(date, revised, {
    replace: true, canCommit: () => false,
  }), false);
  assert.deepEqual(await store.readPublication(date), original);
  assert.deepEqual(await readdir(paths.publishedDirectory), ["prognoz_" + date + ".json"]);
});
