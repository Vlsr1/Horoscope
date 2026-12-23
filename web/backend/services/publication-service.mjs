import { randomUUID } from "node:crypto";
import { getMoscowDate } from "./forecast-store.mjs";

const generationFailureReasons = new Set([
  "authentication", "unavailable", "timeout", "request_failed", "invalid_response", "not_configured",
]);

export function createPublicationService({
  store,
  now = () => new Date(),
  generate,
  makeDraftId = randomUUID,
}) {
  let busy = false;
  let status = "idle";
  let lastGeneration = null;
  const today = () => getMoscowDate(now());

  async function runGeneration(mode) {
    if (busy) {
      return { kind: "busy" };
    }

    busy = true;
    status = "generating";
    let forecastDate;
    let attempts = 0;
    let failureReason = "storage_error";

    function finish(kind, details = {}) {
      status = kind === "failed" ? "failed" : "idle";
      if (attempts > 0 || kind === "failed") {
        lastGeneration = {
          mode, forecastDate, attempts, kind,
          ...(details.reason ? { reason: details.reason } : {}),
        };
      }
      return { kind, ...details };
    }

    try {
      forecastDate = today();
      const automatic = mode === "automatic";
      if (automatic && await store.readPublication(forecastDate)) {
        return finish("skipped", { reason: "already_published" });
      }
      if (today() !== forecastDate) {
        return finish("skipped", { reason: "date_changed" });
      }

      failureReason = "generation_error";
      const result = await generate({ forecastDate });
      if (Number.isInteger(result?.attempts) && result.attempts >= 0 && result.attempts <= 5) {
        attempts = result.attempts;
      }
      if (today() !== forecastDate) {
        return finish("skipped", { reason: "date_changed" });
      }
      if (result?.kind !== "ready") {
        const reason = generationFailureReasons.has(result?.reason) ? result.reason : failureReason;
        return finish("failed", { forecastDate, attempts, reason });
      }

      failureReason = "storage_error";
      const canCommit = () => today() === forecastDate;
      if (automatic) {
        const written = await store.writePublication(forecastDate, result.horoscopes, { replace: false, canCommit });
        if (written) {
          return finish("published", { forecastDate });
        }
        return finish("skipped", { reason: canCommit() ? "already_published" : "date_changed" });
      }

      const draft = { id: makeDraftId(), forecastDate, horoscopes: result.horoscopes };
      const written = await store.writeDraft(draft, { canCommit });
      return written === false ? finish("skipped", { reason: "date_changed" }) : finish("draft", { draft });
    } catch {
      return finish("failed", { forecastDate, attempts, reason: failureReason });
    } finally {
      busy = false;
    }
  }

  async function getDraft() {
    try {
      return await store.readDraft();
    } catch {
      throw new Error("Unable to read forecast draft");
    }
  }

  async function publishDraft(id) {
    if (busy) {
      return { kind: "busy" };
    }
    busy = true;
    try {
      const draft = await store.readDraft();
      if (!draft || draft.id !== id) {
        return { kind: "not_found" };
      }
      if (draft.forecastDate !== today()) {
        return { kind: "stale" };
      }

      const written = await store.writePublication(draft.forecastDate, draft.horoscopes, {
        replace: true, canCommit: () => today() === draft.forecastDate,
      });
      if (!written) {
        return { kind: "stale" };
      }
      status = "idle";
      return { kind: "published", id, forecastDate: draft.forecastDate };
    } catch {
      return { kind: "failed", reason: "storage_error" };
    } finally {
      busy = false;
    }
  }

  async function editDraft(id, horoscopes) {
    if (busy) {
      return { kind: "busy" };
    }
    busy = true;
    try {
      const draft = await store.readDraft();
      if (!draft || draft.id !== id) {
        return { kind: "not_found" };
      }
      const written = await store.writeDraft({ id: makeDraftId(), forecastDate: draft.forecastDate, horoscopes });
      return written === false
        ? { kind: "stale" }
        : { kind: "draft", draft: await store.readDraft() };
    } catch {
      return { kind: "failed", reason: "storage_error" };
    } finally {
      busy = false;
    }
  }

  return {
    runAutomatic: () => runGeneration("automatic"),
    generateDraft: () => runGeneration("manual"),
    getDraft,
    editDraft,
    publishDraft,
    getGenerationStatus: () => status,
    getStatistics: () => ({ lastGeneration: lastGeneration ? { ...lastGeneration } : null }),
  };
}
