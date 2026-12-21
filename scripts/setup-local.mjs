import { randomBytes, randomUUID } from "node:crypto";
import { open, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";

const directory = process.cwd();
const envFile = join(directory, ".env");
const webFile = join(directory, ".env.web");
const sharedFile = join(directory, ".env.shared");
const defaultEnvironment = [
  "# Local configuration. Keep this file outside Git.",
  "ADMIN_PASSWORD=",
  "TELEGRAM_BOT_TOKEN=",
  "",
].join("\n");

async function readOptional(file) {
  try {
    return await readFile(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

function removeValue(source, name, value) {
  const pattern = new RegExp("^[ \\t]*(?:export[ \\t]+)?" + name + "[ \\t]*=[^\\r\\n]*(?:\\r?\\n|$)", "gm");
  return source.replace(pattern, (line) => {
    if (parseEnv(line)[name] !== value) {
      throw new Error("Ambiguous environment field: " + name);
    }
    return "";
  });
}

function dedicatedValue(source, name, legacy) {
  const existing = parseEnv(source ?? "");
  if (Object.keys(existing).some((field) => field !== name) ||
      (existing[name] && legacy && existing[name] !== legacy)) {
    throw new Error("Conflicting local configuration: " + name);
  }
  return existing[name] || legacy || "";
}

function serviceEnvironment(name, value) {
  if (/^[A-Za-z0-9_./+:-=]+$/.test(value)) {
    return name + "=" + value + "\n";
  }
  if (!/['\r\n]/.test(value)) {
    return name + "='" + value + "'\n";
  }
  throw new Error("Unsupported service credential format: " + name);
}

function validMasterKey(value) {
  return /^[A-Za-z0-9+/]{43}=$/.test(value) &&
    Buffer.from(value, "base64").toString("base64") === value;
}

async function saveEnvironment(file, original, contents) {
  if (original === contents) return;
  if (original === null) {
    await writeFile(file, contents, { flag: "wx", mode: 0o600 });
    return;
  }

  const temporary = file + ".setup-" + randomUUID();
  const handle = await open(temporary, "wx", 0o600);
  try {
    try {
      await handle.writeFile(contents, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (await readFile(file, "utf8") !== original) {
      throw new Error("Environment was changed concurrently. Run setup again.");
    }
    await rename(temporary, file);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
}

async function setup() {
  const original = await readOptional(envFile);
  let contents = original ?? defaultEnvironment;
  const existing = parseEnv(contents);
  const webOriginal = await readOptional(webFile);
  const sharedOriginal = await readOptional(sharedFile);
  let master = dedicatedValue(webOriginal, "DEEPSEEK_SETTINGS_MASTER_KEY", existing.DEEPSEEK_SETTINGS_MASTER_KEY);
  let token = dedicatedValue(sharedOriginal, "BOT_BACKEND_TOKEN", existing.BOT_BACKEND_TOKEN);

  if (!master) {
    const saved = await readOptional(join(directory, "web", "data", "settings", "deepseek.json"));
    if (saved !== null && Object.hasOwn(JSON.parse(saved), "encryptedKey")) {
      console.error("DEEPSEEK_SETTINGS_MASTER_KEY отсутствует. Восстановите прежний мастер-ключ для сохранённых настроек.");
      return false;
    }
    master = randomBytes(32).toString("base64");
  } else if (!validMasterKey(master)) {
    console.error("DEEPSEEK_SETTINGS_MASTER_KEY имеет неверный формат. Восстановите корректный локальный ключ.");
    return false;
  }

  token ||= randomBytes(32).toString("hex");
  const defaults = {
    DEEPSEEK_API_KEY: "",
    DEEPSEEK_MODEL: "",
    BOT_BACKEND_URL: "",
    TZ: "Europe/Moscow",
    PORT: "3000",
  };
  const remaining = { ...existing };
  for (const name of ["DEEPSEEK_SETTINGS_MASTER_KEY", "BOT_BACKEND_TOKEN", ...Object.keys(defaults)]) {
    if (Object.hasOwn(existing, name) &&
        (!Object.hasOwn(defaults, name) || existing[name] === defaults[name])) {
      contents = removeValue(contents, name, existing[name]);
      delete remaining[name];
    }
  }
  const parsed = parseEnv(contents);
  if (Object.keys(parsed).length !== Object.keys(remaining).length ||
      Object.entries(remaining).some(([name, value]) => parsed[name] !== value)) {
    throw new Error("Cannot safely migrate environment configuration.");
  }
  const webContents = serviceEnvironment("DEEPSEEK_SETTINGS_MASTER_KEY", master);
  const sharedContents = serviceEnvironment("BOT_BACKEND_TOKEN", token);
  await saveEnvironment(webFile, webOriginal, webContents);
  await saveEnvironment(sharedFile, sharedOriginal, sharedContents);
  await saveEnvironment(envFile, original, contents);
  console.log("Локальная конфигурация готова. Служебные ключи хранятся отдельно.");
  return true;
}

try {
  if (!await setup()) {
    process.exitCode = 1;
  }
} catch {
  console.error("Не удалось подготовить локальный .env. Проверьте каталог проекта и повторите команду.");
  process.exitCode = 1;
}
