import assert from "node:assert/strict";
import { test } from "node:test";
import { loadBotUsername } from "../web/frontend/src/forecast-api.mjs";

function statusFetch(botUsername, status = 200) {
  return async (url) => {
    assert.equal(url, "/api/status");
    return Response.json({ generationStatus: "idle", forecastDate: null, botUsername }, { status });
  };
}

test("reads the bot username from the status response", async () => {
  assert.equal(await loadBotUsername({ fetcher: statusFetch("horoscope_demo_bot") }), "horoscope_demo_bot");
});

test("treats a missing or malformed bot username as absent", async () => {
  for (const value of [undefined, null, "", "has space", "t.me/bot", "ab", "a".repeat(33), 42]) {
    assert.equal(await loadBotUsername({ fetcher: statusFetch(value) }), null, String(value));
  }
});

test("never fails when the status cannot be read", async () => {
  assert.equal(await loadBotUsername({ fetcher: statusFetch("horoscope_demo_bot", 503) }), null);
  assert.equal(await loadBotUsername({ fetcher: async () => { throw new TypeError("offline"); } }), null);
});
