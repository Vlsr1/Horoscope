import assert from "node:assert/strict";
import { test } from "node:test";
import { moonDiscPath, moonPhase, moonPhaseNames, phaseName } from "../web/frontend/src/moon-phase.mjs";

// Moments of the 2026 phases in UTC as published by timeanddate.com.
const newMoons = [
  "2026-01-18T19:51Z", "2026-02-17T12:01Z", "2026-03-19T01:23Z", "2026-04-17T11:51Z",
  "2026-05-16T20:01Z", "2026-06-15T02:54Z", "2026-07-14T09:43Z", "2026-08-12T17:36Z",
  "2026-09-11T03:26Z", "2026-10-10T15:50Z", "2026-11-09T07:02Z", "2026-12-09T00:51Z",
];
const fullMoons = [
  "2026-01-03T10:02Z", "2026-02-01T22:09Z", "2026-03-03T11:37Z", "2026-04-02T02:11Z",
  "2026-05-01T17:23Z", "2026-05-31T08:45Z", "2026-06-29T23:56Z", "2026-07-29T14:35Z",
  "2026-08-28T04:18Z", "2026-09-26T16:49Z", "2026-10-26T04:11Z", "2026-11-24T14:53Z",
  "2026-12-24T01:28Z",
];
const firstQuarters = [
  "2026-01-26T04:47Z", "2026-02-24T12:27Z", "2026-03-25T19:17Z", "2026-04-24T02:31Z",
  "2026-05-23T11:10Z", "2026-06-21T21:55Z", "2026-07-21T11:05Z", "2026-08-20T02:46Z",
  "2026-09-18T20:43Z", "2026-10-18T16:12Z", "2026-11-17T11:47Z", "2026-12-17T05:42Z",
];
const lastQuarters = [
  "2026-01-10T15:48Z", "2026-02-09T12:43Z", "2026-03-11T09:38Z", "2026-04-10T04:51Z",
  "2026-05-09T21:10Z", "2026-06-08T10:00Z", "2026-07-07T19:28Z", "2026-08-06T02:21Z",
  "2026-09-04T07:51Z", "2026-10-03T13:25Z", "2026-11-01T20:28Z", "2026-12-01T06:08Z",
  "2026-12-30T18:59Z",
];

const turnFrom = (elongation, target) => Math.abs(((elongation - target + 540) % 360) - 180);

function checkPhase(instants, target, phase) {
  for (const iso of instants) {
    const moon = moonPhase(new Date(iso));
    assert.ok(turnFrom(moon.elongation, target) < 0.1, `${iso}: ${moon.elongation}° from ${target}°`);
    assert.equal(moon.phase, phase, iso);
  }
}

test("the published new moons of 2026 fall within a tenth of a degree", () => {
  checkPhase(newMoons, 0, "new");
  for (const iso of newMoons) {
    assert.ok(moonPhase(new Date(iso)).illumination < 0.001, iso);
  }
});

test("the published full moons of 2026 fall within a tenth of a degree", () => {
  checkPhase(fullMoons, 180, "full");
  for (const iso of fullMoons) {
    assert.ok(moonPhase(new Date(iso)).illumination > 0.999, iso);
  }
});

test("the published quarters of 2026 fall within a tenth of a degree", () => {
  checkPhase(firstQuarters, 90, "first-quarter");
  checkPhase(lastQuarters, 270, "last-quarter");
  for (const iso of [...firstQuarters, ...lastQuarters]) {
    const { illumination } = moonPhase(new Date(iso));
    assert.ok(illumination > 0.49 && illumination < 0.51, `${iso}: ${illumination}`);
  }
});

test("illumination stays between 0 and 1 and changes slowly", () => {
  let previous = null;
  for (let time = Date.UTC(2025, 0, 1); time < Date.UTC(2029, 0, 1); time += 3_600_000) {
    const { illumination } = moonPhase(new Date(time));
    assert.ok(illumination >= 0 && illumination <= 1);
    if (previous !== null) {
      assert.ok(Math.abs(illumination - previous) < 0.01, new Date(time).toISOString());
    }
    previous = illumination;
  }
});

test("names the eight phases in both languages", () => {
  const order = [
    "new", "waxing-crescent", "first-quarter", "waxing-gibbous",
    "full", "waning-gibbous", "last-quarter", "waning-crescent",
  ];
  assert.deepEqual(Object.keys(moonPhaseNames.ru), order);
  assert.deepEqual(Object.keys(moonPhaseNames.en), order);
  for (const [index, name] of order.entries()) {
    assert.equal(phaseName(index * 45), name);
    assert.ok(moonPhaseNames.ru[name] && moonPhaseNames.en[name], name);
  }
  assert.equal(phaseName(350), "new");
});

test("draws the lit part of the disc on the correct side", () => {
  const head = "M16 2 A14 14 0 0 ";
  // Waxing: the right edge is lit. The terminator bends towards the lit side before the quarter.
  assert.equal(moonDiscPath(45), head + "1 16 30 A9.90 14 0 0 0 16 2 Z");
  assert.equal(moonDiscPath(135), head + "1 16 30 A9.90 14 0 0 1 16 2 Z");
  // Waning: the left edge is lit.
  assert.equal(moonDiscPath(225), head + "0 16 30 A9.90 14 0 0 1 16 2 Z");
  assert.equal(moonDiscPath(315), head + "0 16 30 A9.90 14 0 0 0 16 2 Z");
  // At the quarters the terminator is straight: exactly half the disc is lit.
  assert.equal(moonDiscPath(90), head + "1 16 30 A0.00 14 0 0 1 16 2 Z");
  assert.equal(moonDiscPath(270), head + "0 16 30 A0.00 14 0 0 0 16 2 Z");
});
