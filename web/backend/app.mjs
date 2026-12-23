import { createHash, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createAdminRouter } from "./routes/admin.mjs";
import {
  getMoscowDate,
  isForecastDate,
  readArchiveDates,
  readArchivedForecast,
  readAvailableForecast,
  signs,
} from "./services/forecast-store.mjs";
import { applyPageMeta, originFrom, pageMeta } from "./services/page-meta.mjs";
import { createPreferencesStore, isPreference } from "./services/preferences-store.mjs";

const preferencesPath = "/api/bot/preferences/:telegramId";

function sendError(response, status, error, message) {
  return response.status(status).json({ error, message });
}

function tokenDigest(token) {
  return createHash("sha256").update(token).digest();
}

export function createApp({
  publishedDirectory = fileURLToPath(new URL("../data/forecasts/", import.meta.url)),
  preferencesFile = fileURLToPath(new URL("../data/users.json", import.meta.url)),
  now = () => new Date(),
  getGenerationStatus = () => "idle",
  botToken,
  botUsername,
  admin,
  frontendDirectory,
} = {}) {
  const app = express();
  const preferences = createPreferencesStore(preferencesFile);
  const expectedToken = botToken ? tokenDigest(botToken) : null;
  app.disable("x-powered-by");
  app.use("/api", (_request, response, next) => {
    response.set("Cache-Control", "no-store");
    next();
  });
  if (admin) {
    app.use("/api/admin", createAdminRouter(admin));
  }

  async function availableForecast() {
    const { requestedDate, publication } = await readAvailableForecast(publishedDirectory, now());
    const forecastDate = publication?.date ?? null;
    const isFallback = forecastDate !== null && forecastDate < requestedDate;
    return { requestedDate, forecastDate, isFallback, horoscopes: publication?.horoscopes };
  }

  async function getHoroscopes(request, response) {
    const { sign } = request.params;
    if (sign !== undefined && !signs.includes(sign)) {
      return sendError(response, 400, "invalid_sign", "Unknown zodiac sign");
    }
    const { horoscopes, ...dates } = await availableForecast();
    if (!horoscopes) {
      return sendError(response, 404, "forecast_unavailable", "No forecast has been published");
    }
    response.json({ ...dates, horoscopes: sign ? { [sign]: horoscopes[sign] } : horoscopes });
  }

  app.get("/api/horoscopes", getHoroscopes);
  app.get("/api/horoscopes/:sign", getHoroscopes);
  app.get("/api/archive", async (_request, response) => {
    response.json({ dates: await readArchiveDates(publishedDirectory, now()) });
  });
  app.get("/api/archive/:date", async (request, response) => {
    const { date } = request.params;
    if (!isForecastDate(date)) {
      return sendError(response, 400, "invalid_date", "Invalid archive date");
    }
    const archived = await readArchivedForecast(publishedDirectory, date);
    if (!archived || archived.date > getMoscowDate(now())) {
      return sendError(response, 404, "archive_not_found", "No archived forecast for this date");
    }
    response.json({ forecastDate: archived.date, horoscopes: archived.horoscopes });
  });
  app.get("/api/status", async (_request, response) => {
    const { requestedDate, forecastDate, isFallback } = await availableForecast();
    // The bot username is public: the site builds its "get it in Telegram" link from it.
    response.json({
      requestedDate, forecastDate, isFallback, generationStatus: getGenerationStatus(), botUsername: botUsername ?? null,
    });
  });

  app.use(preferencesPath, (request, response, next) => {
    if (!expectedToken) {
      return sendError(response, 503, "bot_unavailable", "Bot access is unavailable");
    }
    const token = /^Bearer (\S+)$/i.exec(request.get("authorization") ?? "")?.[1];
    if (!token || !timingSafeEqual(expectedToken, tokenDigest(token))) {
      return sendError(response, 401, "unauthorized", "Valid bot credentials are required");
    }
    if (!/^[1-9][0-9]*$/.test(request.params.telegramId)) {
      return sendError(response, 400, "invalid_telegram_id", "Invalid Telegram user ID");
    }
    next();
  });

  app.get(preferencesPath, async (request, response) => {
    const value = await preferences.get(request.params.telegramId);
    if (!value) {
      return sendError(response, 404, "preferences_not_found", "Preferences have not been saved");
    }
    response.json(value);
  });

  app.put(preferencesPath, express.json({ limit: "1kb" }), async (request, response) => {
    if (!isPreference(request.body)) {
      return sendError(response, 400, "invalid_preferences", "Provide a valid sign and language");
    }
    const { sign, lang } = request.body;
    await preferences.set(request.params.telegramId, { sign, lang });
    response.json({ sign, lang });
  });

  const routeNotFound = (_request, response) => sendError(response, 404, "route_not_found", "Route not found");
  app.use("/api", routeNotFound);
  if (frontendDirectory) {
    // Bundles carry a content hash, so their URL never changes meaning; the shell and the
    // service worker must be revalidated to pick up a new build, other files may rest a day.
    const cacheControl = (filePath) => {
      const path = relative(frontendDirectory, filePath);
      if (path.startsWith("assets" + sep)) {
        return "public, max-age=31536000, immutable";
      }
      return path === "index.html" || path === "sw.js" ? "no-cache" : "public, max-age=86400";
    };
    const indexPath = join(frontendDirectory, "index.html");
    app.get(["/", "/signs", "/admin", "/about", "/history", "/history/:date"], async (request, response, next) => {
      let shell;
      try {
        shell = await readFile(indexPath, "utf8");
      } catch (error) {
        return error.code === "ENOENT" ? next() : next(error);
      }
      response.set("Cache-Control", "no-cache");
      response.type("html").send(applyPageMeta(shell, pageMeta({
        path: request.path,
        search: request.url.slice(request.path.length),
      }), { origin: originFrom(request.protocol, request.get("host")) }));
    });
    app.use(express.static(frontendDirectory, {
      index: false,
      redirect: false,
      dotfiles: "ignore",
      setHeaders(response, filePath) {
        response.setHeader("Cache-Control", cacheControl(filePath));
      },
    }));
  }
  app.use(routeNotFound);
  app.use((error, _request, response, next) => {
    if (response.headersSent) {
      return next(error);
    }
    if (error.status === 400 || error.status === 413 || error.status === 415) {
      return sendError(response, 400, "invalid_request", "Invalid request");
    }
    sendError(response, 500, "internal_error", "Internal server error");
  });

  return app;
}
