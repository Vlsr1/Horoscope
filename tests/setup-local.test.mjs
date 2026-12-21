import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { test } from "node:test";
import { createDeepseekSettingsStore } from "../web/backend/services/deepseek-settings-store.mjs";

const script = fileURLToPath(new URL("../scripts/setup-local.mjs", import.meta.url));

function runSetup(directory) {
  return spawnSync(process.execPath, [script], { cwd: directory, encoding: "utf8" });
}

test("creates separate internal credentials for a new installation without copying another template's secrets", async () => {
  await using first = await mkdtempDisposable(join(tmpdir(), "horoscope-setup-"));
  await using second = await mkdtempDisposable(join(tmpdir(), "horoscope-setup-"));
  await writeFile(join(first.path, ".env.example"), "ADMIN_PASSWORD=fixture-secret\nBOT_BACKEND_TOKEN=fixture-token\n");

  for (const directory of [first.path, second.path]) {
    assert.equal(runSetup(directory).status, 0);
  }
  const firstText = await readFile(join(first.path, ".env"), "utf8");
  const firstEnv = parseEnv(firstText);
  const firstWeb = parseEnv(await readFile(join(first.path, ".env.web"), "utf8"));
  const firstShared = parseEnv(await readFile(join(first.path, ".env.shared"), "utf8"));
  const secondWeb = parseEnv(await readFile(join(second.path, ".env.web"), "utf8"));
  const secondShared = parseEnv(await readFile(join(second.path, ".env.shared"), "utf8"));
  assert.equal(firstEnv.ADMIN_PASSWORD, "");
  assert.equal(firstEnv.TELEGRAM_BOT_TOKEN, "");
  assert.deepEqual(Object.keys(firstEnv).sort(), ["ADMIN_PASSWORD", "TELEGRAM_BOT_TOKEN"]);
  assert.deepEqual(Object.keys(firstWeb), ["DEEPSEEK_SETTINGS_MASTER_KEY"]);
  assert.deepEqual(Object.keys(firstShared), ["BOT_BACKEND_TOKEN"]);
  assert.equal(Buffer.from(firstWeb.DEEPSEEK_SETTINGS_MASTER_KEY, "base64").length, 32);
  assert.match(firstShared.BOT_BACKEND_TOKEN, /^[0-9a-f]{64}$/);
  assert.notEqual(firstWeb.DEEPSEEK_SETTINGS_MASTER_KEY, secondWeb.DEEPSEEK_SETTINGS_MASTER_KEY);
  assert.notEqual(firstShared.BOT_BACKEND_TOKEN, secondShared.BOT_BACKEND_TOKEN);
  assert.equal(runSetup(first.path).status, 0);
  assert.equal(await readFile(join(first.path, ".env"), "utf8"), firstText);
  assert.deepEqual(parseEnv(await readFile(join(first.path, ".env.web"), "utf8")), firstWeb);
  assert.deepEqual(parseEnv(await readFile(join(first.path, ".env.shared"), "utf8")), firstShared);
});

test("preserves existing user settings and only fills unconfigured internal fields", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "horoscope-setup-"));
  const file = join(directory.path, ".env");
  const original = "# Local settings\nADMIN_PASSWORD=fixture-password\nTELEGRAM_BOT_TOKEN=fixture-telegram\nBOT_BACKEND_TOKEN=fixture-backend\nDEEPSEEK_SETTINGS_MASTER_KEY=\nDEEPSEEK_API_KEY=\nDEEPSEEK_MODEL=\nBOT_BACKEND_URL=\nTZ=Europe/Moscow\nPORT=3001\n";
  await writeFile(file, original);
  assert.equal(runSetup(directory.path).status, 0);
  const result = await readFile(file, "utf8");
  const values = parseEnv(result);
  assert.equal(values.ADMIN_PASSWORD, "fixture-password");
  assert.equal(values.TELEGRAM_BOT_TOKEN, "fixture-telegram");
  assert.deepEqual(values, { ADMIN_PASSWORD: "fixture-password", TELEGRAM_BOT_TOKEN: "fixture-telegram", PORT: "3001" });
  assert.equal(parseEnv(await readFile(join(directory.path, ".env.shared"), "utf8")).BOT_BACKEND_TOKEN, "fixture-backend");
  assert.equal(Buffer.from(parseEnv(await readFile(join(directory.path, ".env.web"), "utf8")).DEEPSEEK_SETTINGS_MASTER_KEY, "base64").length, 32);
  assert.ok(result.includes("# Local settings"));
});

test("migrates the same master key for existing encrypted settings", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "horoscope-setup-"));
  const master = Buffer.alloc(32, 71).toString("base64");
  const file = join(directory.path, ".env");
  await writeFile(file, "ADMIN_PASSWORD=fixture-password\nDEEPSEEK_SETTINGS_MASTER_KEY=" + master + "\nBOT_BACKEND_TOKEN=fixture-token\n");
  const settings = join(directory.path, "web", "data", "settings");
  await mkdir(settings, { recursive: true });
  const settingsFile = join(settings, "deepseek.json");
  const store = createDeepseekSettingsStore({ file: settingsFile, env: { DEEPSEEK_SETTINGS_MASTER_KEY: master } });
  await store.updateConnection({ model: "fixture-model", apiKey: "fixture-api-key" });
  const stored = await readFile(settingsFile, "utf8");
  assert.equal(runSetup(directory.path).status, 0);
  const env = parseEnv(await readFile(join(directory.path, ".env.web"), "utf8"));
  assert.equal(env.DEEPSEEK_SETTINGS_MASTER_KEY, master);
  assert.equal(await readFile(settingsFile, "utf8"), stored);
  const migrated = createDeepseekSettingsStore({ file: settingsFile, env });
  assert.equal((await migrated.getGenerationSettings()).apiKey, "fixture-api-key");
  assert.ok(!Object.hasOwn(parseEnv(await readFile(file, "utf8")), "DEEPSEEK_SETTINGS_MASTER_KEY"));
});

test("conflicting legacy and dedicated master keys block migration before changes", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "horoscope-setup-"));
  const original = "DEEPSEEK_SETTINGS_MASTER_KEY=" + Buffer.alloc(32, 1).toString("base64") + "\n";
  const dedicated = "DEEPSEEK_SETTINGS_MASTER_KEY=" + Buffer.alloc(32, 2).toString("base64") + "\n";
  await writeFile(join(directory.path, ".env"), original);
  await writeFile(join(directory.path, ".env.web"), dedicated);
  assert.equal(runSetup(directory.path).status, 1);
  assert.equal(await readFile(join(directory.path, ".env"), "utf8"), original);
  assert.equal(await readFile(join(directory.path, ".env.web"), "utf8"), dedicated);
});

test("does not replace a missing master key when encrypted settings already exist", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "horoscope-setup-"));
  const file = join(directory.path, ".env");
  const original = "ADMIN_PASSWORD=fixture-password\nDEEPSEEK_SETTINGS_MASTER_KEY=\n";
  await writeFile(file, original);
  const settings = join(directory.path, "web", "data", "settings");
  await mkdir(settings, { recursive: true });
  await writeFile(join(settings, "deepseek.json"), JSON.stringify({ encryptedKey: { ciphertext: "fixture" } }));
  const run = runSetup(directory.path);
  assert.equal(run.status, 1);
  assert.match(run.stderr, /DEEPSEEK_SETTINGS_MASTER_KEY/);
  assert.equal(await readFile(file, "utf8"), original);
});
