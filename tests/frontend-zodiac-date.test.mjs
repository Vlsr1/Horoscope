import assert from "node:assert/strict";
import { test } from "node:test";
import { signInfo } from "../web/frontend/src/sign-info.mjs";
import { signByDate } from "../web/frontend/src/zodiac-date.mjs";

const monthLengths = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pad = (value) => String(value).padStart(2, "0");

// Moves a [month, day] pair inside one leap year, wrapping over its ends.
function shift([month, day], delta) {
  const before = monthLengths.slice(0, month - 1).reduce((sum, length) => sum + length, 0);
  const moved = (before + day - 1 + delta + 366) % 366;
  let index = 0;
  let rest = moved;
  while (rest >= monthLengths[index]) {
    rest -= monthLengths[index];
    index += 1;
  }
  return [index + 1, rest + 1];
}

test("maps every day of a leap year to exactly one sign", () => {
  const counted = {};
  let days = 0;
  monthLengths.forEach((length, index) => {
    for (let day = 1; day <= length; day += 1) {
      const sign = signByDate(index + 1, day);
      assert.ok(sign, `${index + 1}.${day} must have a sign`);
      counted[sign] = (counted[sign] ?? 0) + 1;
      days += 1;
    }
  });
  assert.equal(days, 366);
  assert.equal(Object.keys(counted).length, 12);
  assert.equal(counted.aries, 30);
  assert.equal(counted.capricorn, 29);
});

test("keeps the published boundaries between neighbouring signs", () => {
  const ids = Object.keys(signInfo);
  for (const [index, id] of ids.entries()) {
    const { from, to } = signInfo[id];
    assert.equal(signByDate(...from), id, `${id} starts at ${from}`);
    assert.equal(signByDate(...to), id, `${id} ends at ${to}`);
    assert.equal(signByDate(...shift(from, -1)), ids[(index + ids.length - 1) % ids.length], `before ${id}`);
    assert.equal(signByDate(...shift(to, 1)), ids[(index + 1) % ids.length], `after ${id}`);
  }
});

test("rejects impossible dates", () => {
  for (const [month, day] of [[0, 1], [13, 1], [2, 30], [4, 31], ["3", "21"], [1, 0], [1, 32], [NaN, 1]]) {
    assert.equal(signByDate(month, day), null, `${month}.${day}`);
  }
  assert.equal(signByDate(2, 29), "pisces");
});

test("numeric bounds agree with the date ranges shown to visitors", () => {
  for (const [id, { dates, from, to }] of Object.entries(signInfo)) {
    assert.equal(`${pad(from[1])}.${pad(from[0])} — ${pad(to[1])}.${pad(to[0])}`, dates, id);
  }
});
