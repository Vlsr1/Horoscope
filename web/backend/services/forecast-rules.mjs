import { signs } from "./forecast-store.mjs";

function hasExactKeys(value, keys) {
  return value !== null && typeof value === "object" && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

function hasTwoParagraphs(text) {
  return text.trim().split(/\r?\n[^\S\r\n]*\r?\n(?:[^\S\r\n]*\r?\n)*/).length === 2;
}

function entryIssues(sign, entry) {
  if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
    return [{ sign, field: "entry", reason: "shape" }];
  }
  const issues = [];
  if (!hasExactKeys(entry, ["name", "prognoz"])) {
    issues.push({ sign, field: "entry", reason: "shape" });
  }
  for (const part of ["name", "prognoz"]) {
    const value = entry[part];
    if (value === null || typeof value !== "object" || Array.isArray(value) ||
        Object.keys(value).some((key) => key !== "ru" && key !== "en")) {
      issues.push({ sign, field: part, reason: "shape" });
      continue;
    }
    for (const locale of ["ru", "en"]) {
      const text = value[locale];
      if (typeof text !== "string" || !text.trim()) {
        issues.push({ sign, field: `${part}.${locale}`, reason: "empty" });
      } else if (part === "prognoz" && !hasTwoParagraphs(text)) {
        issues.push({ sign, field: `prognoz.${locale}`, reason: "paragraphs" });
      }
    }
  }
  return issues;
}

// The full editorial contract: 12 exact signs, both locales, two paragraphs each.
export function listHoroscopeIssues(forecast) {
  if (forecast === null || typeof forecast !== "object" || Array.isArray(forecast)) {
    return [{ sign: null, field: "forecast", reason: "shape" }];
  }
  return signs.flatMap((sign) => (
    Object.hasOwn(forecast, sign) ? entryIssues(sign, forecast[sign]) : [{ sign, field: "entry", reason: "missing" }]
  )).concat(
    Object.keys(forecast).filter((key) => !signs.includes(key))
      .map((sign) => ({ sign, field: "entry", reason: "extra" })),
  );
}

export function validHoroscopes(forecast) {
  return listHoroscopeIssues(forecast).length === 0;
}
