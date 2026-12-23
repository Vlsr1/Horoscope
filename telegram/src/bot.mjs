import { Telegraf } from "telegraf";
import { createHandlers } from "./handlers.mjs";

function acknowledgeAndHandle(handler) {
  return async (ctx) => {
    // A delayed Telegram acknowledgement must not discard the user's choice.
    await Promise.all([ctx.answerCbQuery().catch(() => {}), handler(ctx, ...ctx.match.slice(1))]);
  };
}

export function createBot({ telegramToken, client }) {
  const bot = new Telegraf(telegramToken);
  const handlers = createHandlers(client);
  const pendingByUser = new Map();

  bot.use(async (ctx, next) => {
    const user = ctx.from?.id;
    if (user === undefined) {
      return next();
    }

    // Keep preference changes from the same user in update order.
    const pending = (pendingByUser.get(user) ?? Promise.resolve()).catch(() => {}).then(next);
    pendingByUser.set(user, pending);
    try {
      return await pending;
    } finally {
      if (pendingByUser.get(user) === pending) {
        pendingByUser.delete(user);
      }
    }
  });

  bot.start(handlers.start);
  bot.command("horoscope", handlers.horoscope);
  bot.command("sign", handlers.sign);
  bot.command("language", handlers.languageMenu);
  bot.command("help", handlers.help);
  bot.action(/^lang:(ru|en)$/, acknowledgeAndHandle(handlers.language));
  bot.action(/^sign:([a-z]+):(ru|en)$/, acknowledgeAndHandle(handlers.selectSign));
  return bot;
}
