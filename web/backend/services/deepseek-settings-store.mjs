import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { writeJsonAtomically } from "./atomic-json.mjs";
import { defaultEditorialPrompt } from "./forecast-generation.mjs";

const algorithm = "aes-256-gcm";
const nonceBytes = 12;
const authTagLength = 16;
const storedFields = ["model", "prompt", "encryptedKey"];

function settingsError(code) {
  return Object.assign(new Error(code), { code });
}

function hasValue(value, maxLength) {
  return typeof value === "string" && value.length <= maxLength && value.trim().length > 0;
}

function getMasterKey(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(value)) {
    return null;
  }
  const key = Buffer.from(value, "base64");
  return key.length === 32 && key.toString("base64") === value ? key : null;
}

function encryptApiKey(apiKey, key) {
  if (!key) {
    throw settingsError("master_key_required");
  }

  const nonce = randomBytes(nonceBytes);
  const cipher = createCipheriv(algorithm, key, nonce, { authTagLength });
  const ciphertext = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()]);
  return {
    nonce: nonce.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

function decryptApiKey(encrypted, key) {
  if (!key || !encrypted || typeof encrypted !== "object") {
    return "";
  }
  try {
    const nonce = Buffer.from(encrypted.nonce, "base64");
    const ciphertext = Buffer.from(encrypted.ciphertext, "base64");
    const tag = Buffer.from(encrypted.tag, "base64");
    if (nonce.length !== nonceBytes || tag.length !== authTagLength || !ciphertext.length) {
      return "";
    }
    const decipher = createDecipheriv(algorithm, key, nonce, { authTagLength });
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

export function createDeepseekSettingsStore({ file, env = process.env }) {
  let pendingWrite = Promise.resolve();

  async function readSettings() {
    try {
      const settings = JSON.parse(await readFile(file, "utf8"));
      if (!settings || typeof settings !== "object" || Array.isArray(settings) ||
          Object.keys(settings).some((field) => !storedFields.includes(field)) ||
          (Object.hasOwn(settings, "model") && !hasValue(settings.model, 200)) ||
          (Object.hasOwn(settings, "prompt") && !hasValue(settings.prompt, 8_000))) {
        throw settingsError("settings_storage_error");
      }
      return settings;
    } catch (error) {
      if (error.code === "ENOENT") {
        return {};
      }
      throw settingsError("settings_storage_error");
    }
  }

  function resolveSettings(settings) {
    const apiKey = Object.hasOwn(settings, "encryptedKey")
      ? decryptApiKey(settings.encryptedKey, getMasterKey(env.DEEPSEEK_SETTINGS_MASTER_KEY))
      : env.DEEPSEEK_API_KEY?.trim() || "";
    return {
      model: settings.model ?? (env.DEEPSEEK_MODEL?.trim() || ""),
      apiKey,
      prompt: settings.prompt ?? defaultEditorialPrompt,
    };
  }

  function publicConnection(settings) {
    const { model, apiKey } = resolveSettings(settings);
    return { model, keyConfigured: Boolean(apiKey) };
  }

  function saveSettings(update) {
    const write = pendingWrite.then(async () => {
      const current = await readSettings();
      const updated = update(current);
      try {
        await writeJsonAtomically(file, updated);
      } catch {
        throw settingsError("settings_storage_error");
      }
      return updated;
    });
    pendingWrite = write.catch(() => {});
    return write;
  }

  return {
    async getGenerationSettings() {
      return resolveSettings(await readSettings());
    },

    async getConnection() {
      return publicConnection(await readSettings());
    },

    async updateConnection(value) {
      if (!value || typeof value !== "object" ||
          Object.keys(value).some((field) => field !== "model" && field !== "apiKey") ||
          !hasValue(value.model, 200)) {
        throw settingsError("invalid_settings");
      }
      const { model, apiKey } = value;
      if (apiKey !== undefined && apiKey !== "" &&
          (typeof apiKey !== "string" || apiKey.length > 1_024 || /\s/.test(apiKey))) {
        throw settingsError("invalid_settings");
      }

      const encryptedKey = apiKey && encryptApiKey(apiKey, getMasterKey(env.DEEPSEEK_SETTINGS_MASTER_KEY));
      const updated = await saveSettings((current) => ({
        ...current,
        model: model.trim(),
        ...(encryptedKey ? { encryptedKey } : {}),
      }));
      return publicConnection(updated);
    },

    async getPrompt() {
      const { prompt = defaultEditorialPrompt } = await readSettings();
      return { prompt };
    },

    async updatePrompt(prompt) {
      if (!hasValue(prompt, 8_000)) {
        throw settingsError("invalid_settings");
      }
      const updated = await saveSettings((current) => ({ ...current, prompt }));
      return { prompt: updated.prompt };
    },
  };
}
