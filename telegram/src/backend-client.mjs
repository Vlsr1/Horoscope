const requestTimeoutMs = 6_000;

export function createBackendClient({ baseUrl, token, fetcher = globalThis.fetch }) {
  const origin = new URL(baseUrl);
  if (!["http:", "https:"].includes(origin.protocol) || origin.username || origin.password) {
    throw new Error("Invalid Backend URL");
  }
  if (typeof token !== "string" || !/^\S+$/.test(token)) {
    throw new Error("Missing or invalid bot Backend token");
  }

  function request(path, { method = "GET", authenticated = false, body } = {}) {
    const headers = { Accept: "application/json" };
    if (authenticated) {
      headers.Authorization = "Bearer " + token;
    }
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    return fetcher(new URL(path, origin), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(requestTimeoutMs),
    });
  }

  async function readJson(response) {
    if (!response.ok) {
      throw new Error("Backend request failed (HTTP " + response.status + ")");
    }
    return response.json();
  }

  function preferencesPath(telegramId) {
    if (typeof telegramId !== "string" || !/^[1-9][0-9]*$/.test(telegramId)) {
      throw new Error("Invalid Telegram user ID");
    }
    return "/api/bot/preferences/" + telegramId;
  }

  return {
    async getPreferences(telegramId) {
      const response = await request(preferencesPath(telegramId), { authenticated: true });
      return response.status === 404 ? null : readJson(response);
    },

    async setPreferences(telegramId, preferences) {
      return readJson(await request(preferencesPath(telegramId), {
        method: "PUT",
        authenticated: true,
        body: preferences,
      }));
    },

    async getForecast(sign) {
      const path = "/api/horoscopes/" + encodeURIComponent(sign);
      let response = await request(path);
      if (response.status === 404) {
        const status = await readJson(await request("/api/status"));
        if (status.forecastDate) {
          response = await request(path);
        }
        if (response.status === 404) {
          return { kind: status.generationStatus === "generating" ? "generating" : "empty" };
        }
      }

      const { forecastDate, isFallback, horoscopes } = await readJson(response);
      if (!horoscopes?.[sign] || typeof forecastDate !== "string") {
        throw new Error("Invalid forecast response");
      }
      return { kind: "ready", forecastDate, isFallback, horoscope: horoscopes[sign] };
    },
  };
}
