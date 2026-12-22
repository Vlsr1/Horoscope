import assert from "node:assert/strict";
import { test } from "node:test";
import { groupDatesByMonth } from "../web/frontend/src/calendar.mjs";

test("builds a month grid with weekday offset and published days", () => {
  const [december] = groupDatesByMonth(["2026-12-21", "2026-12-22"], { locale: "ru" });
  assert.equal(december.key, "2026-12");
  assert.equal(december.label, "Декабрь 2026"); // month labels are heading-style capitalized
  assert.equal(december.offset, 1); // 1 December 2026 is a Tuesday (Monday-first index 1)
  assert.equal(december.monthDays, 31);
  assert.deepEqual(december.published, { 21: "2026-12-21", 22: "2026-12-22" });
});

test("orders months from newest to oldest and merges within a month", () => {
  const grids = groupDatesByMonth([
    "2025-11-03", "2026-12-21", "2026-11-30", "2026-12-01", "2026-11-02",
  ], { locale: "ru" });
  assert.deepEqual(grids.map((grid) => grid.key), ["2026-12", "2026-11", "2025-11"]);
  assert.deepEqual(grids[0].published, { 1: "2026-12-01", 21: "2026-12-21" });
  assert.deepEqual(grids[1].published, { 2: "2026-11-02", 30: "2026-11-30" });
});

test("labels months in the requested locale and handles short months", () => {
  const [february] = groupDatesByMonth(["2027-02-27"], { locale: "en" });
  assert.equal(february.label, "February 2027");
  assert.equal(february.monthDays, 28);
  const [leapFebruary] = groupDatesByMonth(["2028-02-27"], { locale: "en" });
  assert.equal(leapFebruary.monthDays, 29); // 2028 is a leap year
});

test("returns an empty grid list for an empty archive", () => {
  assert.deepEqual(groupDatesByMonth([], { locale: "ru" }), []);
});
