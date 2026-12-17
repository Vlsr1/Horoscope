import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { writeJsonAtomically } from "./atomic-json.mjs";
import { isForecastDate, normalizeHoroscopes, parseHoroscopes } from "./forecast-store.mjs";

async function readRegularFile(file) {
  try {
    if (!(await lstat(file)).isFile()) {
      return null;
    }
    return await readFile(file);
  } catch (error) {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

function normalizeDraft(value) {
  if (typeof value?.id !== "string" || !value.id.trim() || !isForecastDate(value.forecastDate)) {
    return null;
  }
  const horoscopes = normalizeHoroscopes(value.horoscopes);
  if (!horoscopes) {
    return null;
  }
  return { id: value.id, forecastDate: value.forecastDate, horoscopes };
}

export function createPublicationStore({ publishedDirectory, draftFile }) {
  let pendingWrite = Promise.resolve();

  function enqueueWrite(operation) {
    const write = pendingWrite.then(operation);
    pendingWrite = write.catch(() => {});
    return write;
  }

  function publicationPath(date) {
    if (!isForecastDate(date)) {
      throw new Error("Invalid publication date");
    }
    return join(publishedDirectory, "prognoz_" + date + ".json");
  }

  async function readPublication(date) {
    const bytes = await readRegularFile(publicationPath(date));
    return bytes ? parseHoroscopes(bytes) : null;
  }

  return {
    readPublication,

    async writePublication(date, horoscopes, { replace = false, canCommit } = {}) {
      const file = publicationPath(date);
      const publication = normalizeHoroscopes(horoscopes);
      if (!publication) {
        throw new Error("Invalid publication");
      }
      return enqueueWrite(async () => {
        if (!replace && await readPublication(date)) {
          return false;
        }
        return writeJsonAtomically(file, publication, canCommit);
      });
    },

    async readDraft() {
      const bytes = await readRegularFile(draftFile);
      if (!bytes) {
        return null;
      }
      try {
        return normalizeDraft(JSON.parse(bytes.toString("utf8")));
      } catch (error) {
        if (error instanceof SyntaxError) {
          return null;
        }
        throw error;
      }
    },

    async writeDraft(value, { canCommit } = {}) {
      const draft = normalizeDraft(value);
      if (!draft) {
        throw new Error("Invalid draft");
      }
      return enqueueWrite(() => writeJsonAtomically(draftFile, draft, canCommit));
    },
  };
}
