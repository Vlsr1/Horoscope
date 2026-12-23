// Titles and descriptions that crawlers and messengers read from the page shell.
// The single-page app rewrites the same tags in the browser; this covers clients that never run it.
const signNames = {
  aries: "Овен", taurus: "Телец", gemini: "Близнецы", cancer: "Рак", leo: "Лев", virgo: "Дева",
  libra: "Весы", scorpio: "Скорпион", sagittarius: "Стрелец", capricorn: "Козерог", aquarius: "Водолей", pisces: "Рыбы",
};

const pages = {
  "/signs": ["Все знаки на сегодня · Зодиак", "Прогнозы для всех 12 знаков зодиака на русском и английском."],
  "/about": ["О проекте · Зодиак", "Как устроен сайт гороскопов: генерация текстов, публикация и Telegram-бот."],
  "/history": ["История публикаций · Зодиак", "Архив опубликованных гороскопов по датам."],
  "/admin": ["Администрирование · Horoscope", "Панель администратора Horoscope."],
};

const longDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function isForecastDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function dayLabel(date) {
  return longDate.format(new Date(date + "T00:00:00Z")).replace(/\s*г\.$/, "");
}

// Returns { title, description } for the address, or null when the static tags of index.html fit.
export function pageMeta({ path, search = "" }) {
  const sign = new URLSearchParams(search).get("sign");
  if (path === "/" && signNames[sign]) {
    return {
      title: `${signNames[sign]}: ежедневный гороскоп · Зодиак`,
      description: `Гороскоп для знака ${signNames[sign]} на русском и английском.`,
    };
  }
  const day = /^\/history\/(\d{4}-\d{2}-\d{2})$/.exec(path);
  if (day && isForecastDate(day[1])) {
    return {
      title: `Гороскоп за ${dayLabel(day[1])} · Зодиак`,
      description: `Опубликованный гороскоп для всех 12 знаков за ${dayLabel(day[1])}.`,
    };
  }
  const page = pages[path];
  return page ? { title: page[0], description: page[1] } : null;
}

// The request host may end up inside the HTML, so only a plain name or address is reflected.
export function originFrom(protocol, host) {
  return typeof host === "string" && /^[A-Za-z0-9.-]+(?::[0-9]{1,5})?$/.test(host) ? `${protocol}://${host}` : null;
}

function escapeAttribute(value) {
  return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function setMeta(html, attribute, key, value) {
  const tag = new RegExp(`<meta\\s[^>]*?${attribute}="${key}"[^>]*>`);
  return html.replace(tag, (tagText) => tagText.replace(/\scontent="[^"]*"/, ` content="${escapeAttribute(value)}"`));
}

export function applyPageMeta(html, meta, { origin } = {}) {
  let page = html;
  if (meta) {
    page = page.replace(/<title>[^<]*<\/title>/, `<title>${escapeAttribute(meta.title)}</title>`);
    page = setMeta(page, "name", "description", meta.description);
    page = setMeta(page, "property", "og:title", meta.title);
    page = setMeta(page, "property", "og:description", meta.description);
  }
  if (origin) {
    // Messengers only show a picture from an absolute address.
    page = page.replace(/(<meta\s[^>]*?property="og:image"[^>]*?\scontent=")(\/[^"]*)"/, `$1${origin}$2"`);
  }
  return page;
}
