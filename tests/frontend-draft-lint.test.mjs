import assert from "node:assert/strict";
import { test } from "node:test";
import { lintDraft } from "../web/frontend/src/draft-lint.mjs";
import { signs } from "../web/frontend/src/signs.mjs";

const text = (first, second) => first + "\n\n" + second;
const firstRu = (sign, index) => `Для знака ${sign.ru} день начинается с дела номер ${index + 1}, которое потребует терпения.`;
const secondRu = (sign, index) => `${sign.ru} вечером сможет отдохнуть, если заранее закончит ${index + 2} небольших дела.`;
const firstEn = (sign, index) => `For ${sign.en} the day starts with task number ${index + 1}, which asks for patience.`;
const secondEn = (sign, index) => `${sign.en} can rest in the evening after finishing ${index + 2} small things first.`;

// A draft in which every sign says something of its own.
function draft() {
  return Object.fromEntries(signs.map((sign, index) => [sign.id, {
    name: { ru: sign.ru, en: sign.en },
    prognoz: {
      ru: text(firstRu(sign, index), secondRu(sign, index)),
      en: text(firstEn(sign, index), secondEn(sign, index)),
    },
  }]));
}

const labels = (horoscopes) => lintDraft(horoscopes).map(({ rule, sign, field, with: other }) => (
  `${rule}:${sign}.${field}:${other ?? "-"}`
));

test("a varied draft passes without warnings", () => {
  assert.deepEqual(labels(draft()), []);
});

test("flags texts of different signs that open with the same words or repeat a sentence", () => {
  const horoscopes = draft();
  horoscopes.virgo.prognoz.ru = horoscopes.leo.prognoz.ru;
  assert.deepEqual(labels(horoscopes), [
    "repeated-sentence:virgo.prognoz.ru:leo",
    "shared-opening:virgo.prognoz.ru:leo",
  ]);
});

test("sees a repeated sentence through case, punctuation and extra spaces", () => {
  const horoscopes = draft();
  const sign = signs[3];
  const shouted = secondEn(sign, 3).toUpperCase().replace(".", " …");
  horoscopes.cancer.prognoz.en = text(`${firstEn(sign, 3)}   ${shouted}`, secondEn(sign, 3));
  assert.deepEqual(labels(horoscopes), ["repeated-sentence:cancer.prognoz.en:-"]);
});

test("flags a sentence repeated inside one text", () => {
  const horoscopes = draft();
  const sign = signs[4];
  horoscopes.leo.prognoz.en = text(firstEn(sign, 4), `${secondEn(sign, 4)} ${secondEn(sign, 4)}`);
  assert.deepEqual(labels(horoscopes), ["repeated-sentence:leo.prognoz.en:-"]);
});

test("flags short paragraphs and a wrong paragraph count", () => {
  const horoscopes = draft();
  horoscopes.libra.prognoz.ru = text("Коротко.", secondRu(signs[6], 6));
  assert.deepEqual(labels(horoscopes), ["short-paragraph:libra.prognoz.ru:-"]);
  horoscopes.leo.prognoz.en = "Only one paragraph is here, though it is long enough for the check.";
  assert.deepEqual(labels(horoscopes), [
    "paragraph-count:leo.prognoz.en:-",
    "short-paragraph:libra.prognoz.ru:-",
  ]);
});

test("flags a sign name that differs from the catalogue", () => {
  const horoscopes = draft();
  horoscopes.leo.name.ru = "Львы";
  horoscopes.pisces.name.en = "Fish";
  assert.deepEqual(labels(horoscopes), ["unknown-name:leo.name.ru:-", "unknown-name:pisces.name.en:-"]);
});
