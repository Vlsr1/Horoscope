import assert from "node:assert/strict";
import { test } from "node:test";
import { dragWheel, pointerAngle, shortestStep, signIndex } from "../web/frontend/src/wheel.mjs";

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

test("measures a pointer clockwise from the top of the wheel", () => {
  assert.equal(pointerAngle(100, 200, 100, 50), 0);
  assert.equal(pointerAngle(100, 200, 250, 200), 90);
  assert.equal(pointerAngle(100, 200, 100, 350), 180);
  assert.equal(pointerAngle(100, 200, -50, 200), 270);
});

test("turns a drag into wheel rotation and snaps to the nearest sign", () => {
  // A small drag only tilts the ring.
  assert.deepEqual(dragWheel({ start: 0, current: 10, turn: 4 }), { drag: 10, turn: 4 });
  // A clockwise step brings the previous sign up, a counter-clockwise one the next sign.
  assert.deepEqual(dragWheel({ start: 0, current: 40, turn: 4 }), { drag: 40, turn: 3 });
  assert.deepEqual(dragWheel({ start: 0, current: -40, turn: 4 }), { drag: -40, turn: 5 });
  // The angle is measured across the zero mark.
  assert.deepEqual(dragWheel({ start: 350, current: 10, turn: 0 }), { drag: 20, turn: 0 });
  assert.deepEqual(dragWheel({ start: 10, current: 350, turn: 0 }), { drag: -20, turn: 0 });
  // A long drag moves several signs at once.
  assert.deepEqual(dragWheel({ start: 0, current: 100, turn: 0 }), { drag: 100, turn: -3 });
  assert.deepEqual(dragWheel({ start: 0, current: -100, turn: 0 }), { drag: -100, turn: 3 });
});
