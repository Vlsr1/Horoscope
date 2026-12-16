import assert from "node:assert/strict";
import { mkdir, mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readAvailableForecast } from "../web/backend/services/forecast-store.mjs";

const fixture = await readFile(new URL("./fixtures/forecast-example.json", import.meta.url), "utf8");

function createTestDirectory() {
  return mkdtempDisposable(join(tmpdir(), "horoscope-forecasts-"));
}

function writeForecast(directory, date, content = fixture) {
  return writeFile(join(directory, `prognoz_${date}.json`), content);
}

test("switches the requested date at Moscow midnight and prefers today's publication", async () => {
  await using directory = await createTestDirectory();
  await writeForecast(directory.path, "2026-12-15");
  await writeForecast(directory.path, "2026-12-16");

  const before = await readAvailableForecast(directory.path, new Date("2026-12-15T20:59:59Z"));
  const after = await readAvailableForecast(directory.path, new Date("2026-12-15T21:00:00Z"));
  assert.equal(before.requestedDate, "2026-12-15");
  assert.equal(before.publication.date, "2026-12-15");
  assert.equal(after.requestedDate, "2026-12-16");
  assert.deepEqual(after.publication, { date: "2026-12-16", horoscopes: JSON.parse(fixture) });
});

test("keeps the previous publication from midnight through noon and until a new one appears", async () => {
  await using directory = await createTestDirectory();
  await writeForecast(directory.path, "2026-12-12");
  await writeForecast(directory.path, "2026-12-14");
  await writeForecast(directory.path, "2026-12-17");

  for (const instant of [
    "2026-12-15T21:00:00Z",
    "2026-12-16T08:59:00Z",
    "2026-12-16T09:00:00Z",
    "2026-12-16T09:10:00Z",
    "2026-12-16T20:59:00Z",
  ]) {
    const result = await readAvailableForecast(directory.path, new Date(instant));
    assert.equal(result.requestedDate, "2026-12-16");
    assert.equal(result.publication.date, "2026-12-14", instant);
  }

  await writeForecast(directory.path, "2026-12-16");
  const result = await readAvailableForecast(directory.path, new Date("2026-12-16T20:59:00Z"));
  assert.equal(result.publication.date, "2026-12-16");
});

test("skips malformed JSON, missing signs, empty translations and impossible dates", async () => {
  await using directory = await createTestDirectory();
  const missingSign = JSON.parse(fixture);
  delete missingSign.aries;
  const emptyTranslation = JSON.parse(fixture);
  emptyTranslation.pisces.prognoz.en = "  ";

  await writeForecast(directory.path, "2026-03-03", "{");
  await writeForecast(directory.path, "2026-03-02", JSON.stringify(missingSign));
  await writeForecast(directory.path, "2026-03-01", JSON.stringify(emptyTranslation));
  await writeForecast(directory.path, "2026-02-29");
  await writeForecast(directory.path, "2026-02-28");

  const result = await readAvailableForecast(directory.path, new Date("2026-03-03T08:00:00Z"));
  assert.equal(result.publication.date, "2026-02-28");
});

test("reports no publication for a missing directory, drafts, temporary files or future dates", async () => {
  await using directory = await createTestDirectory();
  const now = new Date("2026-12-16T09:00:00Z");
  const unavailable = { requestedDate: "2026-12-16", publication: null };
  assert.deepEqual(await readAvailableForecast(join(directory.path, "missing"), now), unavailable);
  assert.deepEqual(await readAvailableForecast(directory.path, now), unavailable);

  const drafts = join(directory.path, "drafts");
  await mkdir(drafts);
  await writeForecast(drafts, "2026-12-16");
  await mkdir(join(directory.path, "prognoz_2026-12-16.json"));
  await writeFile(join(directory.path, "prognoz_2026-12-15.json.tmp"), fixture);
  await writeForecast(directory.path, "2026-12-17");
  assert.deepEqual(await readAvailableForecast(directory.path, now), unavailable);
});

test("propagates unexpected filesystem errors", async () => {
  await using directory = await createTestDirectory();
  const file = join(directory.path, "forecast-directory");
  await writeFile(file, fixture);
  await assert.rejects(readAvailableForecast(file), { code: "ENOTDIR" });
});
