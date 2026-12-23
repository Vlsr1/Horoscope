import assert from "node:assert/strict";
import { test } from "node:test";
import { formatElapsed, generationHint } from "../web/frontend/src/elapsed.mjs";

test("formats elapsed seconds as minutes and seconds", () => {
  assert.equal(formatElapsed(0), "0:00");
  assert.equal(formatElapsed(12), "0:12");
  assert.equal(formatElapsed(5.9), "0:05");
  assert.equal(formatElapsed(60), "1:00");
  assert.equal(formatElapsed(75), "1:15");
  assert.equal(formatElapsed(625), "10:25");
});

test("never shows negative time", () => {
  assert.equal(formatElapsed(-3), "0:00");
  assert.equal(formatElapsed(Number.NaN), "0:00");
});

test("adds a hint only when a generation runs long", () => {
  assert.equal(generationHint(0), null);
  assert.equal(generationHint(14), null);
  assert.match(generationHint(15), /попыток/);
});
