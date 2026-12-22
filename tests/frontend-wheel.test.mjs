import assert from "node:assert/strict";
import { test } from "node:test";
import { shortestStep, signIndex } from "../web/frontend/src/wheel.mjs";

test("maps an unbounded turn counter to a sign across the wrap", () => {
  assert.equal(signIndex(0), 0);
  assert.equal(signIndex(11), 11);
  assert.equal(signIndex(12), 0);
  assert.equal(signIndex(-1), 11);
  assert.equal(signIndex(-13), 11);
});

test("moves between signs by the shortest path and keeps the direction at the wrap", () => {
  assert.equal(shortestStep(11, 0), 1);
  assert.equal(shortestStep(0, 11), -1);
  assert.equal(shortestStep(2, 9), -5);
  assert.equal(shortestStep(9, 2), 5);
  assert.equal(shortestStep(4, 4), 0);
  assert.equal(shortestStep(0, 6), -6);
});
