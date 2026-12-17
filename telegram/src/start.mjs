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
