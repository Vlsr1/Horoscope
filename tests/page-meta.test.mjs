import assert from "node:assert/strict";
import { test } from "node:test";
import { applyPageMeta, originFrom, pageMeta } from "../web/backend/services/page-meta.mjs";

test("leaves the static tags for the plain home page, unknown addresses and unknown signs", () => {
  assert.equal(pageMeta({ path: "/", search: "" }), null);
  assert.equal(pageMeta({ path: "/history/2026-13-40", search: "" }), null);
  assert.equal(pageMeta({ path: "/nowhere", search: "" }), null);
  assert.equal(pageMeta({ path: "/", search: "?sign=ophiuchus" }), null);
});

test("describes a link to one sign", () => {
  assert.deepEqual(pageMeta({ path: "/", search: "?sign=leo" }), {
    title: "Лев: ежедневный гороскоп · Зодиак",
    description: "Гороскоп для знака Лев на русском и английском.",
  });
});

test("names the archive day, the signs page and the other pages", () => {
  assert.equal(pageMeta({ path: "/history/2026-12-21", search: "" }).title, "Гороскоп за 21 декабря 2026 · Зодиак");
  assert.equal(pageMeta({ path: "/history/2026-12-21", search: "" }).description,
    "Опубликованный гороскоп для всех 12 знаков за 21 декабря 2026.");
  assert.equal(pageMeta({ path: "/signs", search: "" }).title, "Все знаки на сегодня · Зодиак");
  assert.equal(pageMeta({ path: "/about", search: "" }).title, "О проекте · Зодиак");
  assert.equal(pageMeta({ path: "/history", search: "" }).title, "История публикаций · Зодиак");
  assert.equal(pageMeta({ path: "/admin", search: "" }).title, "Администрирование · Horoscope");
});

test("rewrites only the page tags, escapes values and keeps the rest of the document", () => {
  const html = [
    '<!doctype html><html><head><meta charset="UTF-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    '<meta name="description" content="old description" />',
    '<meta property="og:title" content="old title" />',
    '<meta property="og:image" content="/og-image.png" />',
    "<title>old title</title></head><body><div id=\"root\"></div></body></html>",
  ].join("");
  const meta = { title: 'A <b> & "quoted" title', description: "new description" };

  const result = applyPageMeta(html, meta, { origin: "http://127.0.0.1:3000" });
  assert.match(result, /<title>A &lt;b&gt; &amp; &quot;quoted&quot; title<\/title>/);
  assert.match(result, /<meta name="description" content="new description" \/>/);
  assert.match(result, /<meta property="og:title" content="A &lt;b&gt; &amp; &quot;quoted&quot; title" \/>/);
  assert.match(result, /<meta property="og:image" content="http:\/\/127\.0\.0\.1:3000\/og-image\.png" \/>/);
  assert.match(result, /<meta name="viewport" content="width=device-width, initial-scale=1" \/>/);
  assert.match(result, /<div id="root"><\/div>/);
  assert.equal(result.includes("old title"), false);

  // Without a safe origin the image address stays relative, and without meta nothing else changes.
  assert.equal(applyPageMeta(html, null, { origin: null }), html);
});

test("builds an absolute image address only from a safe host", () => {
  assert.equal(originFrom("http", "127.0.0.1:3000"), "http://127.0.0.1:3000");
  assert.equal(originFrom("https", "horoscope.example"), "https://horoscope.example");
  assert.equal(originFrom("http", 'evil"><script'), null);
  assert.equal(originFrom("http", undefined), null);
});
