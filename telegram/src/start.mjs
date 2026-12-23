import { createBackendClient } from "./backend-client.mjs";
import { createBot } from "./bot.mjs";

const telegramToken = process.env.TELEGRAM_BOT_TOKEN;
const backendToken = process.env.BOT_BACKEND_TOKEN;
const baseUrl = process.env.BOT_BACKEND_URL || "http://127.0.0.1:" + (process.env.PORT || "3000");

if (!telegramToken || !backendToken) {
  console.error("Задайте TELEGRAM_BOT_TOKEN и BOT_BACKEND_TOKEN в локальном окружении.");
  process.exitCode = 1;
} else {
  try {
    const client = createBackendClient({ baseUrl, token: backendToken });
    const bot = createBot({ telegramToken, client });
    const commandSets = [
      {
        commands: [
          { command: "start", description: "Open menu" },
          { command: "horoscope", description: "Get your horoscope" },
          { command: "sign", description: "Choose a zodiac sign" },
          { command: "language", description: "Choose a language" },
          { command: "help", description: "Help" },
        ],
      },
      {
        language_code: "ru",
        commands: [
          { command: "start", description: "Открыть меню" },
          { command: "horoscope", description: "Получить гороскоп" },
          { command: "sign", description: "Выбрать знак" },
          { command: "language", description: "Выбрать язык" },
          { command: "help", description: "Помощь" },
        ],
      },
      {
        language_code: "en",
        commands: [
          { command: "start", description: "Open menu" },
          { command: "horoscope", description: "Get your horoscope" },
          { command: "sign", description: "Choose a zodiac sign" },
          { command: "language", description: "Choose a language" },
          { command: "help", description: "Help" },
        ],
      },
    ];
    for (const commandSet of commandSets) {
      try {
        await bot.telegram.setMyCommands(commandSet.commands, {
          ...(commandSet.language_code ? { language_code: commandSet.language_code } : {}),
        });
      } catch {
        console.error("Не удалось обновить меню команд Telegram.");
      }
    }
    bot.catch(() => {
      console.error("Не удалось обработать обновление Telegram.");
    });

    for (const signal of ["SIGINT", "SIGTERM"]) {
      process.once(signal, () => {
        try {
          bot.stop(signal);
        } catch {
          process.exit();
        }
      });
    }
    console.log("Запуск Telegram-бота. Для остановки нажмите Ctrl+C.");
    await bot.launch({ allowedUpdates: ["message", "callback_query"] });
  } catch {
    console.error("Не удалось запустить Telegram-бота. Проверьте настройки и подключение.");
    process.exitCode = 1;
  }
}
