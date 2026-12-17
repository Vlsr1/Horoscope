import { readFile } from "node:fs/promises";
import { writeJsonAtomically } from "./atomic-json.mjs";
import { signs } from "./forecast-store.mjs";

export function isPreference(value) {
  return value !== null && typeof value === "object" &&
    Object.keys(value).length === 2 && signs.includes(value.sign) &&
    (value.lang === "ru" || value.lang === "en");
}

export function createPreferencesStore(file) {
  let pendingWrite = Promise.resolve();

  async function readUsers() {
    let text;
    try {
      text = await readFile(file, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") {
        return {};
      }
      throw error;
    }

    const users = JSON.parse(text);
    if (users === null || typeof users !== "object" || Array.isArray(users)) {
      throw new Error("Invalid preferences file");
    }
    return users;
  }

  return {
    async get(telegramId) {
      const users = await readUsers();
      const value = users[telegramId];
      if (value !== undefined && !isPreference(value)) {
        throw new Error("Invalid stored preference");
      }
      return value;
    },

    set(telegramId, value) {
      const write = pendingWrite.then(async () => {
        const users = await readUsers();
        users[telegramId] = value;
        await writeJsonAtomically(file, users);
      });
      pendingWrite = write.catch(() => {});
      return write;
    },
  };
}
