import { signs } from "./signs.mjs";

const storageKey = "horoscope.prefs";
const languages = ["ru", "en"];
const themes = ["system", "light", "dark"];
const signIds = signs.map(({ id }) => id);
const defaults = { language: "ru", sign: null, theme: "system" };

function sanitized(stored) {
  return {
    language: languages.includes(stored?.language) ? stored.language : defaults.language,
    sign: signIds.includes(stored?.sign) ? stored.sign : null,
    theme: themes.includes(stored?.theme) ? stored.theme : defaults.theme,
  };
}

export function loadPrefs(storage = globalThis.localStorage) {
  let raw = null;
  try {
    raw = storage?.getItem(storageKey) ?? null;
  } catch {
    return { ...defaults };
  }
  if (typeof raw !== "string") {
    return { ...defaults };
  }
  try {
    return sanitized(JSON.parse(raw));
  } catch {
    return { ...defaults };
  }
}

export function savePrefs(storage = globalThis.localStorage, patch = {}) {
  if (!storage) {
    return;
  }
  const merged = { ...loadPrefs(storage), ...patch };
  const clean = sanitized(merged);
  try {
    storage.setItem(storageKey, JSON.stringify(clean));
  } catch {
    // A full or blocked storage must not break the page.
  }
}

export function signFromSearch(search) {
  const value = new URLSearchParams(search).get("sign");
  return signIds.includes(value) ? value : null;
}
