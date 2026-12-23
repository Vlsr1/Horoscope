import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { listHoroscopeIssues, validHoroscopes } from "../web/backend/services/forecast-rules.mjs";

const fixture = JSON.parse(await readFile(new URL("./fixtures/forecast-example.json", import.meta.url), "utf8"));
const withLeo = (patch) => ({ ...fixture, leo: { ...fixture.leo, ...patch } });

test("accepts a complete forecast", () => {
  assert.deepEqual(listHoroscopeIssues(fixture), []);
  assert.equal(validHoroscopes(fixture), true);
});

test("reports a missing sign and an extra one", () => {
  const missing = { ...fixture };
  delete missing.leo;
  assert.deepEqual(listHoroscopeIssues(missing), [{ sign: "leo", field: "entry", reason: "missing" }]);
  assert.deepEqual(listHoroscopeIssues({ ...fixture, ophiuchus: fixture.leo }), [
    { sign: "ophiuchus", field: "entry", reason: "extra" },
  ]);
});

test("reports entries of the wrong shape", () => {
  assert.deepEqual(listHoroscopeIssues(withLeo({ mood: "good" })), [{ sign: "leo", field: "entry", reason: "shape" }]);
  assert.deepEqual(listHoroscopeIssues(withLeo({ prognoz: "text" })), [{ sign: "leo", field: "prognoz", reason: "shape" }]);
  assert.deepEqual(listHoroscopeIssues(withLeo({ name: null })), [{ sign: "leo", field: "name", reason: "shape" }]);
});

test("reports blank or missing translations", () => {
  assert.deepEqual(listHoroscopeIssues(withLeo({ name: { ru: "  ", en: "Leo" } })), [
    { sign: "leo", field: "name.ru", reason: "empty" },
  ]);
  assert.deepEqual(listHoroscopeIssues(withLeo({ name: { ru: "Лев" } })), [
    { sign: "leo", field: "name.en", reason: "empty" },
  ]);
});

test("requires exactly two paragraphs in both languages", () => {
  assert.deepEqual(listHoroscopeIssues(withLeo({ prognoz: { ...fixture.leo.prognoz, ru: "Один абзац" } })), [
    { sign: "leo", field: "prognoz.ru", reason: "paragraphs" },
  ]);
  assert.deepEqual(listHoroscopeIssues(withLeo({ prognoz: { ...fixture.leo.prognoz, en: "One.\n\nTwo.\n\nThree." } })), [
    { sign: "leo", field: "prognoz.en", reason: "paragraphs" },
  ]);
  // Single line breaks inside a paragraph and blank lines with spaces are fine.
  assert.deepEqual(listHoroscopeIssues(withLeo({
    prognoz: { ru: "Первая строка\nвторая строка.\n\n \nВторой абзац.", en: fixture.leo.prognoz.en },
  })), []);
});

test("collects the problems of several signs at once", () => {
  const damaged = withLeo({ prognoz: { ...fixture.leo.prognoz, ru: "Один абзац" } });
  damaged.virgo.name.en = "";
  assert.deepEqual(listHoroscopeIssues(damaged), [
    { sign: "leo", field: "prognoz.ru", reason: "paragraphs" },
    { sign: "virgo", field: "name.en", reason: "empty" },
  ]);
});

test("rejects values that are not a forecast object", () => {
  for (const value of [null, undefined, "text", [], 42]) {
    assert.deepEqual(listHoroscopeIssues(value), [{ sign: null, field: "forecast", reason: "shape" }]);
    assert.equal(validHoroscopes(value), false);
  }
});
