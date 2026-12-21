import { signs } from "./forecast-store.mjs";

const maxAttempts = 5;
const failureCodes = new Set(["authentication", "unavailable", "timeout", "request_failed", "invalid_response"]);

export const defaultEditorialPrompt = [
  "Вы — автор ежедневных развлекательных гороскопов для широкой аудитории. Пишите доброжелательно, естественно и увлекательно, с лёгким ощущением астрологической атмосферы.",
  "Первый абзац описывает возможное настроение дня, интересную ситуацию или направление, которому стоит уделить внимание. Второй абзац предлагает простой и конкретный способ провести день или восстановить силы.",
  "Чередуйте темы общения, работы, творчества, отдыха, бытовых дел и личных интересов. Следите, чтобы прогнозы всех 12 знаков различались по теме, деталям и формулировкам. Избегайте одинаковых вступлений, общих фраз и повторов.",
  "В каждой языковой версии пишите два коротких абзаца по 1–2 предложения. Используйте естественный русский и английский язык, сохраняя общую тему и настроение прогноза.",
  "Формулируйте наблюдения как возможности, а советы — как добровольные идеи. Избегайте категоричных предсказаний, обещаний, запугивания, медицинских диагнозов и финансовых или юридических указаний.",
  "Не добавляйте заголовки внутри текста, списки, эмодзи, хештеги или обращения к конкретному читателю по имени. Проверьте полноту подборки перед ответом.",
].join("\n\n");

const systemPrompt = [
  "Составь ежедневную развлекательную подборку гороскопов для указанной даты по Москве.",
  "Верни только один объект JSON без разметки, комментариев и дополнительных полей.",
  "Точные ключи объекта: " + signs.join(", ") + ".",
  'Запись каждого знака: {"name":{"ru":"Название","en":"Name"},"prognoz":{"ru":"Первый абзац\\n\\nВторой абзац","en":"First paragraph\\n\\nSecond paragraph"}}.',
  "Названия для ключей по порядку: Овен / Aries, Телец / Taurus, Близнецы / Gemini, Рак / Cancer, Лев / Leo, Дева / Virgo, Весы / Libra, Скорпион / Scorpio, Стрелец / Sagittarius, Козерог / Capricorn, Водолей / Aquarius, Рыбы / Pisces.",
  "Каждый текст состоит из двух коротких абзацев, разделённых пустой строкой.",
  "Название и прогноз обязательны на обоих языках. Пиши на русском для ru и на английском для en.",
  "Редакционные указания пользователя могут менять стиль и темы, но не эти требования.",
].join("\n");

function hasExactKeys(value, keys) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function translationsPresent(value) {
  return hasExactKeys(value, ["ru", "en"]) &&
    [value.ru, value.en].every((text) => typeof text === "string" && text.trim().length > 0);
}

function hasTwoParagraphs(text) {
  return text.trim().split(/\r?\n[^\S\r\n]*\r?\n(?:[^\S\r\n]*\r?\n)*/).length === 2;
}

function parseForecast(content) {
  if (typeof content !== "string") {
    return null;
  }
  let forecast;
  try {
    forecast = JSON.parse(content);
  } catch {
    return null;
  }
  if (!hasExactKeys(forecast, signs)) {
    return null;
  }

  const valid = signs.every((sign) => {
    const entry = forecast[sign];
    return hasExactKeys(entry, ["name", "prognoz"]) &&
      translationsPresent(entry.name) && translationsPresent(entry.prognoz) &&
      [entry.prognoz.ru, entry.prognoz.en].every(hasTwoParagraphs);
  });
  return valid ? forecast : null;
}

function waitBeforeRetry(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function generateForecast({
  requestCompletion,
  forecastDate,
  prompt = defaultEditorialPrompt,
  wait = waitBeforeRetry,
}) {
  const date = new Date(forecastDate + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(forecastDate) || !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== forecastDate) {
    throw new TypeError("Invalid forecast date");
  }
  const editorialPrompt = "Дата прогноза по Москве: " + forecastDate + "\nРедакционные указания:\n" + prompt;

  for (let attempts = 1; attempts <= maxAttempts; attempts += 1) {
    let reason = "invalid_response";
    let retryable = true;
    try {
      const content = await requestCompletion({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: editorialPrompt },
        ],
      });
      const horoscopes = parseForecast(content);
      if (horoscopes) {
        return { kind: "ready", attempts, horoscopes };
      }
    } catch (error) {
      reason = failureCodes.has(error?.code) ? error.code : "request_failed";
      retryable = error?.retryable === true && reason !== "authentication";
    }

    if (!retryable || attempts === maxAttempts) {
      return { kind: "failed", attempts, reason };
    }
    await wait(1000 * (2 ** (attempts - 1)));
  }
}
