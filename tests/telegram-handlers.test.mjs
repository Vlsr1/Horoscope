import assert from "node:assert/strict";
import { test } from "node:test";
import { createHandlers } from "../telegram/src/handlers.mjs";

const userId = "4101";
const horoscope = {
  kind: "ready",
  forecastDate: "2026-12-15",
  isFallback: true,
  horoscope: {
    name: { ru: "Овен", en: "Aries" },
    prognoz: { ru: "Тестовый прогноз.", en: "Example forecast." },
  },
};

function setup(initialPreferences = null) {
  const sent = [];
  const saved = [];
  const requests = [];
  let preferences = initialPreferences;
  const ctx = {
    from: { id: Number(userId), language_code: "ru-RU" },
    async reply(text, options) { sent.push({ text, options }); },
  };
  const client = {
    async getPreferences(id) {
      assert.equal(id, userId);
      return preferences;
    },
    async setPreferences(id, value) {
      assert.equal(id, userId);
      saved.push(value);
      preferences = value;
    },
    async getForecast(sign) {
      requests.push(sign);
      return horoscope;
    },
  };
  return { sent, saved, requests, ctx, client };
}

test("start offers both languages and all 12 signs without saving defaults", async () => {
  const { sent, saved, ctx, client } = setup();
  await createHandlers(client).start(ctx);
  assert.equal(sent[0].text, "Добро пожаловать! Выберите свой гороскоп");
  const actions = sent[0].options.reply_markup.inline_keyboard.flat().map((button) => button.callback_data);
  assert.deepEqual(actions.slice(0, 2), ["lang:ru", "lang:en"]);
  assert.equal(actions.slice(2).length, 12);
  assert.ok(actions.includes("sign:pisces:ru"));
  assert.deepEqual(saved, []);
});

test("first language and sign selections travel in the menu without temporary storage", async () => {
  const { sent, saved, requests, ctx, client } = setup();
  const handlers = createHandlers(client);
  await handlers.language(ctx, "en");
  assert.ok(sent[0].options.reply_markup.inline_keyboard.flat().some(
    (button) => button.text === "Aries" && button.callback_data === "sign:aries:en",
  ));
  assert.deepEqual(saved, []);
  await handlers.selectSign(ctx, "aries", "en");
  assert.deepEqual(saved, [{ sign: "aries", lang: "en" }]);
  assert.deepEqual(requests, ["aries"]);
  assert.match(sent[1].text, /Previous publication: 2026-12-15 \(MSK\)\n\nExample forecast\./);
});

test("a fresh bot reads saved settings and changing language preserves the sign", async () => {
  const { sent, saved, requests, ctx, client } = setup({ sign: "aries", lang: "ru" });
  await createHandlers(client).language(ctx, "en");
  await createHandlers(client).horoscope(ctx);
  assert.deepEqual(saved, [{ sign: "aries", lang: "en" }]);
  assert.deepEqual(requests, ["aries", "aries"]);
  assert.match(sent.at(-1).text, /Aries[\s\S]*Example forecast\./);
  await createHandlers(client).sign(ctx);
  assert.match(sent.at(-1).text, /Choose/);
});

test("handles generation, no publication and backend failure without exposing the error", async () => {
  const { sent, ctx, client } = setup({ sign: "aries", lang: "ru" });
  const handlers = createHandlers(client);
  client.getForecast = async () => ({ kind: "generating" });
  await handlers.horoscope(ctx);
  client.getForecast = async () => ({ kind: "empty" });
  await handlers.horoscope(ctx);
  client.getForecast = async () => { throw new Error("private diagnostic"); };
  await handlers.horoscope(ctx);
  assert.deepEqual(sent.map((message) => message.text), [
    "Ожидайте)…",
    "Пока без гороскопа) админ скоро это поправит",
    "Не удалось получить данные. Попробуйте позже.",
  ]);
});

test("a stale sign menu changes the sign without reverting the saved language", async () => {
  const { sent, saved, requests, ctx, client } = setup({ sign: "aries", lang: "en" });
  await createHandlers(client).selectSign(ctx, "leo", "ru");
  assert.deepEqual(saved, [{ sign: "leo", lang: "en" }]);
  assert.deepEqual(requests, ["leo"]);
  assert.match(sent[0].text, /Example forecast\./);
});

test("preserves long forecasts as plain text in consecutive messages", async () => {
  const { sent, ctx, client } = setup({ sign: "aries", lang: "en" });
  const body = "🔮".repeat(4500) + "\n<b>plain text</b>";
  client.getForecast = async () => ({
    ...horoscope,
    horoscope: { ...horoscope.horoscope, prognoz: { en: body } },
  });
  await createHandlers(client).horoscope(ctx);
  assert.ok(sent.length > 1);
  assert.ok(sent.every(({ text }) => text.length <= 4096 && !/[\uD800-\uDBFF]$/.test(text)));
  assert.equal(sent.map(({ text }) => text).join("").split("\n\n").at(-1), body);
  assert.ok(sent.every(({ options }) => !options?.parse_mode));
});
