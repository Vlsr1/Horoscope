import assert from "node:assert/strict";
import { test } from "node:test";
import { loadPrefs, savePrefs, signFromSearch } from "../web/frontend/src/prefs.mjs";

function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => map.has(key) ? map.get(key) : null,
    setItem: (key, value) => map.set(key, String(value)),
  };
}

test("returns safe defaults when nothing is stored or stored data is damaged", () => {
  assert.deepEqual(loadPrefs(memoryStorage()), { language: "ru", sign: null, theme: "system" });
  assert.deepEqual(loadPrefs(memoryStorage({ "horoscope.prefs": "{ not json" })), {
    language: "ru", sign: null, theme: "system",
  });
  assert.deepEqual(loadPrefs(memoryStorage({ "horoscope.prefs": '"just a string"' })), {
    language: "ru", sign: null, theme: "system",
  });
});

test("drops unknown values but keeps the known ones", () => {
  const stored = { language: "en", sign: "leo", theme: "light", hack: "yes", sign2: "leo" };
  assert.deepEqual(loadPrefs(memoryStorage({ "horoscope.prefs": JSON.stringify(stored) })), {
    language: "en", sign: "leo", theme: "light",
  });
  assert.deepEqual(loadPrefs(memoryStorage({ "horoscope.prefs": JSON.stringify({
    language: "fr", sign: "ophiuchus", theme: "neon",
  }) })), { language: "ru", sign: null, theme: "system" });
});

test("merges patches without losing earlier fields", () => {
  const storage = memoryStorage();
  savePrefs(storage, { language: "en" });
  assert.deepEqual(loadPrefs(storage), { language: "en", sign: null, theme: "system" });
  savePrefs(storage, { sign: "leo", theme: "light" });
  assert.deepEqual(loadPrefs(storage), { language: "en", sign: "leo", theme: "light" });
  savePrefs(storage, { sign: null });
  assert.deepEqual(loadPrefs(storage), { language: "en", sign: null, theme: "light" });
});

test("reads the zodiac sign from an ?sign= search string", () => {
  assert.equal(signFromSearch("?sign=pisces"), "pisces");
  assert.equal(signFromSearch("?sign=aries&x=1"), "aries");
  assert.equal(signFromSearch("?sign=ophiuchus"), null);
  assert.equal(signFromSearch("?other=1"), null);
  assert.equal(signFromSearch(""), null);
  assert.equal(signFromSearch("?sign="), null);
  assert.equal(signFromSearch("?sign=Pisces"), null);
});
