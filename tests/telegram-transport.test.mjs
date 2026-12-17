import assert from "node:assert/strict";
import { test } from "node:test";
import { createBot } from "../telegram/src/bot.mjs";

const user = { id: 4001, is_bot: false, first_name: "Test", language_code: "ru" };
const chat = { id: 4001, type: "private", first_name: "Test" };

function command(text, id) {
  return {
    update_id: id,
    message: {
      message_id: id, date: 1, chat, from: user, text,
      entities: [{ type: "bot_command", offset: 0, length: text.length }],
    },
  };
}

function callback(data, id) {
  return {
    update_id: id,
    callback_query: {
      id: String(id), from: user, chat_instance: "test",
      data, message: { message_id: 1, date: 1, chat },
    },
  };
}

test("Telegraf dispatches commands and handles button choices even if an acknowledgement fails", async () => {
  let preferences;
  const sent = [];
  const acknowledged = [];
  const bot = createBot({
    telegramToken: "mock-token",
    client: {
      async getPreferences(id) {
        assert.equal(id, "4001");
        return preferences ?? null;
      },
      async setPreferences(_id, value) { preferences = value; },
      async getForecast(sign) {
        assert.equal(sign, "pisces");
        return {
          kind: "ready", isFallback: true, forecastDate: "2026-12-15",
          horoscope: { name: { ru: "Рыбы", en: "Pisces" }, prognoz: { ru: "Текст", en: "Forecast" } },
        };
      },
    },
  });
  bot.botInfo = { id: 999, is_bot: true, first_name: "Test bot", username: "test_bot" };
  bot.context.telegram = {
    async sendMessage(id, text, options) {
      assert.equal(id, chat.id);
      sent.push({ text, options });
    },
    async answerCbQuery(id) {
      acknowledged.push(id);
      if (id === "4") {
        throw new Error("Callback query expired");
      }
    },
  };

  await bot.handleUpdate(command("/start", 1));
  assert.match(sent.at(-1).text, /Добро пожаловать/);
  assert.ok(sent.at(-1).options.reply_markup.inline_keyboard.flat().some(
    (button) => button.callback_data === "sign:pisces:ru",
  ));
  await bot.handleUpdate(command("/sign", 2));
  assert.match(sent.at(-1).text, /Выберите знак/);
  await bot.handleUpdate(callback("sign:pisces:ru", 3));
  assert.match(sent.at(-1).text, /Рыбы[\s\S]*2026-12-15/);
  await bot.handleUpdate(callback("lang:en", 4));
  await bot.handleUpdate(command("/horoscope", 5));
  assert.deepEqual(preferences, { sign: "pisces", lang: "en" });
  assert.match(sent.at(-1).text, /Pisces[\s\S]*2026-12-15[\s\S]*Forecast/);
  assert.deepEqual(acknowledged, ["3", "4"]);
});
