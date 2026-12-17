import assert from "node:assert/strict";
import { mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createDeepseekSettingsStore } from "../web/backend/services/deepseek-settings-store.mjs";
import { defaultEditorialPrompt } from "../web/backend/services/forecast-generation.mjs";

const master = Buffer.alloc(32, 1).toString("base64");
const alternateMaster = Buffer.alloc(32, 2).toString("base64");
const env = {
  DEEPSEEK_SETTINGS_MASTER_KEY: master,
  DEEPSEEK_API_KEY: "fixture-environment-key",
  DEEPSEEK_MODEL: "fixture-environment-model",
};

test("settings fall back to the environment and mask the key in admin responses", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "horoscope-settings-"));
  const file = join(directory.path, "settings.json");
  const store = createDeepseekSettingsStore({ file, env });
  assert.deepEqual(await store.getConnection(), { model: env.DEEPSEEK_MODEL, keyConfigured: true });
  assert.deepEqual(await store.getGenerationSettings(), {
    model: env.DEEPSEEK_MODEL, apiKey: env.DEEPSEEK_API_KEY, prompt: defaultEditorialPrompt,
  });
  await store.updateConnection({ model: "fixture-custom-model" });
  const snapshot = await store.getGenerationSettings();
  assert.equal(snapshot.model, "fixture-custom-model");
  assert.equal(snapshot.apiKey, env.DEEPSEEK_API_KEY);
  assert.doesNotMatch(await readFile(file, "utf8"), /fixture-environment-key/);
});

test("concurrent saves retain the encrypted key and prompt after restart", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "horoscope-settings-"));
  const file = join(directory.path, "settings.json");
  const store = createDeepseekSettingsStore({ file, env });
  const apiKey = "fixture-entered-secret";
  await Promise.all([
    store.updateConnection({ model: "fixture-selected-model", apiKey }),
    store.updatePrompt("Напишите спокойный прогноз."),
  ]);
  const stored = await readFile(file, "utf8");
  assert.equal(stored.includes(apiKey), false);
  assert.equal(stored.includes(master), false);
  const restarted = createDeepseekSettingsStore({ file, env });
  assert.deepEqual(await restarted.getConnection(), { model: "fixture-selected-model", keyConfigured: true });
  assert.deepEqual(await restarted.getGenerationSettings(), {
    model: "fixture-selected-model", apiKey, prompt: "Напишите спокойный прогноз.",
  });
  await restarted.updateConnection({ model: "fixture-revised-model", apiKey: "" });
  assert.equal((await restarted.getGenerationSettings()).apiKey, apiKey);
  await restarted.updateConnection({ model: "fixture-revised-model", apiKey });
  assert.notDeepEqual(JSON.parse(await readFile(file, "utf8")).encryptedKey, JSON.parse(stored).encryptedKey);
});

test("a missing or incorrect master prevents fallback to the environment key", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "horoscope-settings-"));
  const file = join(directory.path, "settings.json");
  const store = createDeepseekSettingsStore({ file, env });
  await store.updateConnection({ model: "fixture-model", apiKey: "fixture-original-secret" });
  for (const invalidMaster of ["", alternateMaster]) {
    const newEnv = { ...env, DEEPSEEK_SETTINGS_MASTER_KEY: invalidMaster };
    const restarted = createDeepseekSettingsStore({ file, env: newEnv });
    assert.deepEqual(await restarted.getConnection(), { model: "fixture-model", keyConfigured: false });
    assert.equal((await restarted.getGenerationSettings()).apiKey, "");
    await restarted.updatePrompt("Новый экспериментальный текст.");
    assert.deepEqual(await restarted.getPrompt(), { prompt: "Новый экспериментальный текст." });
  }
  const recovered = createDeepseekSettingsStore({ file, env: { ...env, DEEPSEEK_SETTINGS_MASTER_KEY: alternateMaster } });
  await recovered.updateConnection({ model: "fixture-model", apiKey: "fixture-replacement-secret" });
  assert.equal((await recovered.getGenerationSettings()).apiKey, "fixture-replacement-secret");
});

test("invalid settings and corrupt storage fail without rewriting existing data", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "horoscope-settings-"));
  const file = join(directory.path, "settings.json");
  const store = createDeepseekSettingsStore({ file, env: {} });
  await assert.rejects(store.updateConnection({ model: "fixture-model", apiKey: "fixture-secret" }),
    { code: "master_key_required" });
  await assert.rejects(store.updateConnection({ model: "fixture-model", endpoint: "https://example.invalid" }),
    { code: "invalid_settings" });
  await assert.rejects(store.updateConnection({ model: "fixture-model", apiKey: "fixture-secret\n" }),
    { code: "invalid_settings" });
  await assert.rejects(store.updatePrompt(" "), { code: "invalid_settings" });
  await writeFile(file, "{bad-json");
  await assert.rejects(store.updatePrompt("Прогноз"), { code: "settings_storage_error" });
  assert.equal(await readFile(file, "utf8"), "{bad-json");
});

test("authenticated encryption rejects altered ciphertext without losing other settings", async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), "horoscope-settings-"));
  const file = join(directory.path, "settings.json");
  const store = createDeepseekSettingsStore({ file, env });
  await store.updateConnection({ model: "fixture-model", apiKey: "fixture-secret" });
  await store.updatePrompt("Текст промпта.");
  const stored = JSON.parse(await readFile(file, "utf8"));
  const ciphertext = Buffer.from(stored.encryptedKey.ciphertext, "base64");
  ciphertext[0] ^= 1;
  stored.encryptedKey.ciphertext = ciphertext.toString("base64");
  await writeFile(file, JSON.stringify(stored));
  assert.deepEqual(await store.getConnection(), { model: "fixture-model", keyConfigured: false });
  assert.deepEqual(await store.getGenerationSettings(), {
    model: "fixture-model", apiKey: "", prompt: "Текст промпта.",
  });
});
