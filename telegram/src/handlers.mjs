const signs = [
  ["aries", "Овен", "Aries"], ["taurus", "Телец", "Taurus"],
  ["gemini", "Близнецы", "Gemini"], ["cancer", "Рак", "Cancer"],
  ["leo", "Лев", "Leo"], ["virgo", "Дева", "Virgo"],
  ["libra", "Весы", "Libra"], ["scorpio", "Скорпион", "Scorpio"],
  ["sagittarius", "Стрелец", "Sagittarius"], ["capricorn", "Козерог", "Capricorn"],
  ["aquarius", "Водолей", "Aquarius"], ["pisces", "Рыбы", "Pisces"],
];
const signIds = new Set(signs.map(([id]) => id));
const maxMessageLength = 4096;
const copy = {
  ru: {
    welcome: "Добро пожаловать! Выберите свой гороскоп",
    chooseSign: "Выберите знак зодиака.",
    chooseLanguage: "Выберите язык гороскопа.",
    help: "Как пользоваться ботом:\n\n/start — открыть меню\n/horoscope — получить прогноз для сохранённого знака\n/sign — выбрать знак\n/language — выбрать язык RU или EN\n/help — показать эту подсказку\n\nПри первом запуске выберите язык и знак.",
    published: "Дата публикации",
    previous: "Предыдущая публикация",
    timeZone: "МСК",
    generating: "Ожидайте)…",
    empty: "Пока без гороскопа) админ скоро это поправит",
    unavailable: "Не удалось получить данные. Попробуйте позже.",
  },
  en: {
    welcome: "Welcome! Choose your horoscope",
    chooseSign: "Choose your zodiac sign.",
    chooseLanguage: "Choose the horoscope language.",
    help: "How to use the bot:\n\n/start — open the menu\n/horoscope — get the forecast for your saved sign\n/sign — choose a sign\n/language — choose RU or EN\n/help — show this help\n\nChoose a language and sign the first time you use the bot.",
    published: "Publication date",
    previous: "Previous publication",
    timeZone: "MSK",
    generating: "Please wait, the forecast is on its way.",
    empty: "No horoscope yet. The admin will fix it soon.",
    unavailable: "Could not retrieve data. Please try again later.",
  },
};

function isLanguage(lang) {
  return lang === "ru" || lang === "en";
}

function languageButtons() {
  return [
    { text: "RU", callback_data: "lang:ru" },
    { text: "EN", callback_data: "lang:en" },
  ];
}

function signMenu(lang, text) {
  const keyboard = [languageButtons()];
  for (let index = 0; index < signs.length; index += 2) {
    keyboard.push(signs.slice(index, index + 2).map(([id, ru, en]) => ({
      text: lang === "en" ? en : ru,
      callback_data: "sign:" + id + ":" + lang,
    })));
  }
  return { text, keyboard };
}

function forecastMessage(forecast, lang) {
  const messages = copy[lang];
  if (forecast.kind !== "ready") {
    return { text: messages[forecast.kind], keyboard: [languageButtons()] };
  }
  const label = forecast.isFallback ? messages.previous : messages.published;
  const { name, prognoz } = forecast.horoscope;
  return {
    text: name[lang] + "\n" + label + ": " + forecast.forecastDate + " (" + messages.timeZone + ")\n\n" + prognoz[lang],
    keyboard: [languageButtons()],
  };
}

async function reply(ctx, { text, keyboard }) {
  let start = 0;
  while (text.length - start > maxMessageLength) {
    let end = start + maxMessageLength;
    if (/[\uD800-\uDBFF]/.test(text[end - 1])) {
      end -= 1;
    }
    await ctx.reply(text.slice(start, end));
    start = end;
  }
  const options = keyboard ? { reply_markup: { inline_keyboard: keyboard } } : undefined;
  await ctx.reply(text.slice(start), options);
}

export function createHandlers(client) {
  async function handle(ctx, operation, { selectedLanguage, preferSavedLanguage } = {}) {
    if (ctx.from?.id === undefined) {
      return;
    }
    const id = String(ctx.from.id);
    const defaultLanguage = ctx.from.language_code?.split("-")[0] === "en" ? "en" : "ru";
    let lang = selectedLanguage ?? defaultLanguage;
    let message;
    try {
      const preferences = await client.getPreferences(id);
      const savedLanguage = preferences?.lang;
      lang = (preferSavedLanguage ? savedLanguage ?? selectedLanguage : selectedLanguage ?? savedLanguage)
        ?? defaultLanguage;
      message = await operation(id, lang, preferences);
    } catch {
      message = { text: copy[lang].unavailable };
    }
    await reply(ctx, message);
  }

  return {
    start(ctx) {
      return handle(ctx, (_id, lang) => signMenu(lang, copy[lang].welcome));
    },

    horoscope(ctx) {
      return handle(ctx, async (_id, lang, preferences) => {
        if (!preferences) {
          return signMenu(lang, copy[lang].chooseSign);
        }
        return forecastMessage(await client.getForecast(preferences.sign), lang);
      });
    },

    sign(ctx) {
      return handle(ctx, (_id, lang) => signMenu(lang, copy[lang].chooseSign));
    },

    languageMenu(ctx) {
      return handle(ctx, (_id, lang) => ({
        text: copy[lang].chooseLanguage,
        keyboard: [languageButtons()],
      }));
    },

    help(ctx) {
      return handle(ctx, (_id, lang) => ({ text: copy[lang].help }));
    },

    language(ctx, selectedLanguage) {
      if (!isLanguage(selectedLanguage)) {
        return;
      }
      return handle(ctx, async (id, lang, preferences) => {
        if (!preferences) {
          return signMenu(lang, copy[lang].chooseSign);
        }
        await client.setPreferences(id, { sign: preferences.sign, lang });
        return forecastMessage(await client.getForecast(preferences.sign), lang);
      }, { selectedLanguage });
    },

    selectSign(ctx, sign, menuLanguage) {
      if (!signIds.has(sign) || (menuLanguage !== undefined && !isLanguage(menuLanguage))) {
        return;
      }
      return handle(ctx, async (id, lang) => {
        await client.setPreferences(id, { sign, lang });
        return forecastMessage(await client.getForecast(sign), lang);
      }, { selectedLanguage: menuLanguage, preferSavedLanguage: true });
    },
  };
}
