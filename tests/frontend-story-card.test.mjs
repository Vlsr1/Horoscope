import assert from "node:assert/strict";
import { test } from "node:test";
import { fitStoryText, layoutStoryCard, storyCard, wrapLines } from "../web/frontend/src/story-card.mjs";

// Widths follow from the text alone: ten units per character, half the font size per character.
const units = (value) => value.length * 10;
const measure = (fontPx) => (value) => value.length * fontPx * 0.5;

test("wraps words to the width and keeps paragraphs apart", () => {
  assert.deepEqual(wrapLines("aaa bbb ccc ddd\n\neee fff", 90, units), ["aaa bbb", "ccc ddd", "", "eee fff"]);
  // A word longer than the line stays whole.
  assert.deepEqual(wrapLines("short averyveryverylongword end", 60, units), ["short", "averyveryverylongword", "end"]);
  // Line breaks inside a paragraph count as spaces.
  assert.deepEqual(wrapLines("aaa bbb\nccc", 70, units), ["aaa bbb", "ccc"]);
  assert.deepEqual(wrapLines("  \n\n ", 70, units), []);
});

test("lays lines out top to bottom with a wider gap between paragraphs", () => {
  const layout = layoutStoryCard(["one", "two", "", "three"], { top: 500, lineHeight: 50, paragraphGap: 20 });
  assert.deepEqual(layout.blocks, [{ text: "one", y: 500 }, { text: "two", y: 550 }, { text: "three", y: 620 }]);
  assert.equal(layout.height, 170);
});

test("keeps the largest font at which the forecast fits the card", () => {
  const room = { top: 520, bottom: 1140, maxWidth: storyCard.width - 2 * storyCard.margin };
  const long = Array.from({ length: 10 }, (_, index) => `Предложение номер ${index} со словами для заполнения строки.`).join(" ") +
    "\n\nВторой абзац.";
  const fitted = fitStoryText({ text: long, measure, ...room });
  assert.equal(fitted.fits, true);
  assert.ok(fitted.fontPx < 40, String(fitted.fontPx));
  assert.equal(fitted.blocks.at(-1).text, "Второй абзац.");

  const short = fitStoryText({ text: "Короткий абзац.\n\nВторой короткий абзац.", measure, ...room });
  assert.equal(short.fontPx, 40);
  assert.equal(short.fits, true);

  const endless = fitStoryText({ text: "слово ".repeat(3000).trim() + "\n\nКонец.", measure, ...room });
  assert.equal(endless.fits, false);
  assert.equal(endless.fontPx, storyCard.smallestFont);
});
