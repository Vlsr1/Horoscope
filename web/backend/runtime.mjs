import { join } from "node:path";
import { fileURLToPath } from "node:url";
import cron from "node-cron";
import { createApp } from "./app.mjs";
import { createDeepseekClient } from "./services/deepseek-client.mjs";
import { createDeepseekSettingsStore } from "./services/deepseek-settings-store.mjs";
import { generateForecast } from "./services/forecast-generation.mjs";
import { startPublicationScheduler } from "./services/publication-scheduler.mjs";
import { createPublicationService } from "./services/publication-service.mjs";
import { createPublicationStore } from "./services/publication-store.mjs";

export function readListenOptions(env = process.env) {
  return { host: env.HOST || "127.0.0.1", port: Number(env.PORT ?? 3000) };
}

// The bot username is public information: it only builds a link on the site.
export function readBotUsername(env = process.env) {
  const value = typeof env.TELEGRAM_BOT_USERNAME === "string"
    ? env.TELEGRAM_BOT_USERNAME.trim().replace(/^@/, "")
    : "";
  return /^[A-Za-z0-9_]{4,32}$/.test(value) ? value : undefined;
}

export function createBackendRuntime({
  env = process.env,
  dataDirectory = fileURLToPath(new URL("../data/", import.meta.url)),
  frontendDirectory = fileURLToPath(new URL("../frontend/dist/", import.meta.url)),
  now,
  fetcher,
  schedule = cron.schedule,
} = {}) {
  const publishedDirectory = join(dataDirectory, "forecasts");
  const store = createPublicationStore({
    publishedDirectory,
    draftFile: join(dataDirectory, "drafts", "latest.json"),
  });
  const settings = createDeepseekSettingsStore({
    env,
    file: join(dataDirectory, "settings", "deepseek.json"),
  });
  const publication = createPublicationService({
    store,
    now,
    async generate({ forecastDate }) {
      const { apiKey, model, prompt } = await settings.getGenerationSettings();
      if (!apiKey?.trim() || !model?.trim()) {
        return { kind: "failed", attempts: 0, reason: "not_configured" };
      }
      const requestCompletion = createDeepseekClient({ apiKey, model, fetcher });
      return generateForecast({ forecastDate, requestCompletion, prompt });
    },
  });

  return {
    app: createApp({
      publishedDirectory,
      preferencesFile: join(dataDirectory, "users.json"),
      botToken: env.BOT_BACKEND_TOKEN,
      botUsername: readBotUsername(env),
      now,
      getGenerationStatus: publication.getGenerationStatus,
      admin: { password: env.ADMIN_PASSWORD, publication, settings },
      frontendDirectory,
    }),
    startScheduling(onError) {
      return startPublicationScheduler({ schedule, runAutomatic: publication.runAutomatic, onError });
    },
  };
}
