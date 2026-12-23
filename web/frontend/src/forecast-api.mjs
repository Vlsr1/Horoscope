import { signs } from "./signs.mjs";

const refreshIntervalMs = 60_000;
const archiveListMemoryMs = 60_000;
// The list changes at most once a day, so hovering over "History" and opening the page share one request.
const archiveLists = new WeakMap();

async function readJson(response) {
  if (!response.ok) {
    throw new Error("Forecast API returned HTTP " + response.status);
  }
  return response.json();
}

function validDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export async function loadForecast({ signal, fetcher = globalThis.fetch } = {}) {
  const options = { signal, headers: { Accept: "application/json" } };
  let response = await fetcher("/api/horoscopes", options);

  if (response.status === 404) {
    const status = await readJson(await fetcher("/api/status", options));
    if (!["idle", "generating", "failed"].includes(status?.generationStatus) ||
        (status.forecastDate !== null && !validDate(status.forecastDate))) {
      throw new Error("Invalid forecast status response");
    }
    if (status.forecastDate) {
      // Publication may have completed between the two requests.
      response = await fetcher("/api/horoscopes", options);
    }
    if (response.status === 404) {
      return { kind: status.generationStatus === "generating" ? "generating" : "empty" };
    }
  }

  const { forecastDate, isFallback, horoscopes } = await readJson(response);
  const hasForecastText = signs.every(({ id }) => {
    const text = horoscopes?.[id]?.prognoz;
    return [text?.ru, text?.en].every((value) => typeof value === "string" && value.trim());
  });
  if (!validDate(forecastDate) || typeof isFallback !== "boolean" || !hasForecastText) {
    throw new Error("Invalid forecast response");
  }
  return { kind: "ready", forecastDate, isFallback, horoscopes };
}

export async function loadArchiveList({ signal, fetcher = globalThis.fetch, now = Date.now } = {}) {
  const remembered = archiveLists.get(fetcher);
  if (remembered && now() - remembered.at < archiveListMemoryMs) {
    return remembered.promise;
  }
  // Hover, focus and the page itself often ask at once: they all share this one request.
  const promise = fetchArchiveList({ signal, fetcher });
  promise.catch(() => {
    if (archiveLists.get(fetcher)?.promise === promise) {
      archiveLists.delete(fetcher);
    }
  });
  archiveLists.set(fetcher, { at: now(), promise });
  return promise;
}

async function fetchArchiveList({ signal, fetcher }) {
  const response = await fetcher("/api/archive", { signal, headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error("Archive API returned HTTP " + response.status);
  }
  const { dates } = await response.json();
  if (!Array.isArray(dates) || !dates.every((date) => validDate(date))) {
    throw new Error("Invalid archive response");
  }
  return { kind: "ready", dates };
}

export function prefetchArchiveList(options) {
  return loadArchiveList(options).catch(() => null);
}

export async function loadStatus({ signal, fetcher = globalThis.fetch } = {}) {
  const response = await fetcher("/api/status", { signal, headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error("Forecast status API returned HTTP " + response.status);
  }
  return response.json();
}

export function botUsernameFrom(status) {
  const value = status?.botUsername;
  return typeof value === "string" && /^[A-Za-z0-9_]{4,32}$/.test(value) ? value : null;
}

// The Telegram link is a nice-to-have: any problem merely hides it.
export async function loadBotUsername(options = {}) {
  try {
    return botUsernameFrom(await loadStatus(options));
  } catch {
    return null;
  }
}

export async function loadArchiveDay(date, { signal, fetcher = globalThis.fetch } = {}) {
  if (!validDate(date)) {
    return { kind: "missing" };
  }
  const response = await fetcher("/api/archive/" + date, { signal, headers: { Accept: "application/json" } });
  if (response.status === 404) {
    return { kind: "missing" };
  }
  if (!response.ok) {
    throw new Error("Archive API returned HTTP " + response.status);
  }
  const { forecastDate, horoscopes } = await response.json();
  const hasForecastText = signs.every(({ id }) => {
    const text = horoscopes?.[id]?.prognoz;
    return [text?.ru, text?.en].every((value) => typeof value === "string" && value.trim());
  });
  if (forecastDate !== date || !hasForecastText) {
    throw new Error("Invalid archive response");
  }
  return { kind: "ready", forecastDate, horoscopes };
}

export function watchForecast({ onUpdate, page = document, fetcher, initial = null }) {
  const controller = new AbortController();
  let loading = false;
  let shown = initial?.kind === "ready" ? initial : null;

  async function refresh() {
    if (loading || page.visibilityState !== "visible") {
      return;
    }

    loading = true;
    let result;
    try {
      result = await loadForecast({ signal: controller.signal, fetcher });
    } catch {
      // Keep the forecast the visitor is reading; only a failure before any forecast is an error state.
      result = shown ? { ...shown, stale: true } : { kind: "error" };
    } finally {
      loading = false;
    }

    if (!controller.signal.aborted) {
      if (result.kind === "ready" && !result.stale) {
        shown = result;
      }
      onUpdate(result);
    }
  }

  page.addEventListener("visibilitychange", refresh);
  void refresh();
  const timer = setInterval(refresh, refreshIntervalMs);
  return () => {
    clearInterval(timer);
    page.removeEventListener("visibilitychange", refresh);
    controller.abort();
  };
}
