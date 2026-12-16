import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export const signs = Object.freeze([
  "aries", "taurus", "gemini", "cancer", "leo", "virgo",
  "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
]);
const moscowDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Moscow",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const utf8 = new TextDecoder("utf-8", { fatal: true });

function isNonEmptyText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function parseHoroscopes(bytes) {
  let data;
  try {
    data = JSON.parse(utf8.decode(bytes));
  } catch (error) {
    if (error instanceof SyntaxError || error.code === "ERR_ENCODING_INVALID_ENCODED_DATA") {
      return null;
    }
    throw error;
  }

  const horoscopes = {};
  for (const sign of signs) {
    const name = data?.[sign]?.name;
    const prognoz = data?.[sign]?.prognoz;
    if (![name?.ru, name?.en, prognoz?.ru, prognoz?.en].every(isNonEmptyText)) {
      return null;
    }
    horoscopes[sign] = {
      name: { ru: name.ru, en: name.en },
      prognoz: { ru: prognoz.ru, en: prognoz.en },
    };
  }
  return horoscopes;
}

function isPublicationFile(entry) {
  if (!entry.isFile() || !/^prognoz_\d{4}-\d{2}-\d{2}\.json$/.test(entry.name)) {
    return false;
  }
  const date = entry.name.slice(8, -5);
  const instant = new Date(date);
  return Number.isFinite(instant.getTime()) && instant.toISOString().slice(0, 10) === date;
}

export async function readAvailableForecast(publishedDirectory, now = new Date()) {
  const { year, month, day } = Object.fromEntries(
    moscowDate.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  const requestedDate = [year.padStart(4, "0"), month, day].join("-");

  let entries;
  try {
    entries = await readdir(publishedDirectory, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") {
      return { requestedDate, publication: null };
    }
    throw error;
  }

  const filenames = entries.filter(isPublicationFile).map((entry) => entry.name).sort().reverse();
  for (const filename of filenames) {
    const date = filename.slice(8, -5);
    if (date > requestedDate) {
      continue;
    }

    let bytes;
    try {
      bytes = await readFile(join(publishedDirectory, filename));
    } catch (error) {
      if (error.code === "ENOENT") {
        continue;
      }
      throw error;
    }

    const horoscopes = parseHoroscopes(bytes);
    if (horoscopes) {
      return { requestedDate, publication: { date, horoscopes } };
    }
  }

  return { requestedDate, publication: null };
}
