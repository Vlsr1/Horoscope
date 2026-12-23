import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import express from "express";
import { listHoroscopeIssues } from "../services/forecast-rules.mjs";

const sessionDuration = 8 * 60 * 60 * 1000;
const loginWindow = 15 * 60 * 1000;
const cookieName = "horoscope_admin";
const cookieOptions = { httpOnly: true, sameSite: "strict", path: "/api/admin" };

function digest(value) {
  return createHash("sha256").update(value).digest();
}

function matches(value, expected) {
  return typeof value === "string" && timingSafeEqual(digest(value), expected);
}

function sessionCookie(request) {
  const cookie = (request.get("cookie") ?? "").split(";").map((part) => part.trim())
    .find((part) => part.startsWith(cookieName + "="));
  return cookie?.slice(cookieName.length + 1);
}

function sameOrigin(request) {
  return request.get("origin") === request.protocol + "://" + request.get("host");
}

function fail(response, status, error, message) {
  return response.status(status).json({ error, message });
}

function hasOnlyFields(body, fields) {
  return body !== null && typeof body === "object" && !Array.isArray(body) &&
    Object.keys(body).every((key) => fields.includes(key));
}

function publicationError(response, result) {
  switch (result.kind) {
    case "busy":
      return fail(response, 409, "generation_busy", "Another publication operation is in progress");
    case "stale":
    case "skipped":
      return fail(response, 409, "stale_draft", "The forecast date has changed");
    case "not_found":
      return fail(response, 404, "draft_not_found", "The specified draft is unavailable");
    default:
      return result.reason === "storage_error"
        ? fail(response, 500, "storage_error", "Could not save the forecast")
        : fail(response, 503, "generation_failed", "Could not create the forecast");
  }
}

function settingsError(response, error) {
  if (error?.code === "invalid_settings") {
    return fail(response, 400, "invalid_settings", "Invalid settings");
  }
  if (error?.code === "master_key_required") {
    return fail(response, 503, "master_key_required", "Saving an API key requires a master key");
  }
  throw error;
}

export function createAdminRouter({ password, publication, settings, clock = Date.now }) {
  const router = express.Router();
  const passwordDigest = password ? digest(password) : null;
  const sessions = new Map();
  let loginFailures = 0;
  let loginWindowEndsAt = 0;
  const readJson = express.json({ limit: "64kb" });

  router.use((request, response, next) => {
    if (!/^(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?$/.test(request.get("host") ?? "")) {
      return fail(response, 403, "invalid_host", "Local admin access is required");
    }
    next();
  });

  router.post("/login", readJson, (request, response) => {
    if (!sameOrigin(request)) {
      return fail(response, 403, "invalid_origin", "Same-origin access is required");
    }
    if (!passwordDigest) {
      return fail(response, 503, "admin_unavailable", "Admin access is not configured");
    }
    const now = clock();
    if (now >= loginWindowEndsAt) {
      loginFailures = 0;
      loginWindowEndsAt = now + loginWindow;
    }
    if (loginFailures >= 5) {
      response.set("Retry-After", String(Math.ceil((loginWindowEndsAt - now) / 1000)));
      return fail(response, 429, "login_limited", "Too many login attempts");
    }
    if (!hasOnlyFields(request.body, ["password"]) ||
        typeof request.body.password !== "string" || request.body.password.length > 1024) {
      return fail(response, 400, "invalid_request", "A password is required");
    }
    if (!matches(request.body.password, passwordDigest)) {
      loginFailures += 1;
      return fail(response, 401, "unauthorized", "Invalid admin credentials");
    }

    loginFailures = 0;
    for (const [id, session] of sessions) {
      if (session.expiresAt <= now) {
        sessions.delete(id);
      }
    }
    sessions.delete(sessionCookie(request));
    const id = randomBytes(32).toString("base64url");
    const csrf = randomBytes(32).toString("base64url");
    sessions.set(id, { csrf, csrfDigest: digest(csrf), expiresAt: now + sessionDuration });
    response.cookie(cookieName, id, { ...cookieOptions, secure: request.secure, maxAge: sessionDuration });
    response.set("X-CSRF-Token", csrf).json({ authenticated: true });
  });

  router.use((request, response, next) => {
    const id = sessionCookie(request);
    const session = sessions.get(id);
    if (!session || session.expiresAt <= clock()) {
      sessions.delete(id);
      return fail(response, 401, "unauthorized", "An admin session is required");
    }
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) &&
        (!sameOrigin(request) || !matches(request.get("x-csrf-token"), session.csrfDigest))) {
      return fail(response, 403, "invalid_csrf", "Request verification failed");
    }
    response.set("X-CSRF-Token", session.csrf);
    next();
  });

  router.post("/logout", (request, response) => {
    sessions.delete(sessionCookie(request));
    response.clearCookie(cookieName, { ...cookieOptions, secure: request.secure });
    response.json({ authenticated: false });
  });

  router.get("/deepseek/settings", async (_request, response) => {
    response.json(await settings.getConnection());
  });

  router.put("/deepseek/settings", readJson, async (request, response) => {
    if (!hasOnlyFields(request.body, ["model", "apiKey"]) || typeof request.body.model !== "string") {
      return fail(response, 400, "invalid_settings", "Invalid settings");
    }
    try {
      response.json(await settings.updateConnection(request.body));
    } catch (error) {
      return settingsError(response, error);
    }
  });

  router.get("/prompt", async (_request, response) => {
    response.json(await settings.getPrompt());
  });

  router.put("/prompt", readJson, async (request, response) => {
    if (!hasOnlyFields(request.body, ["prompt"]) || typeof request.body.prompt !== "string") {
      return fail(response, 400, "invalid_settings", "Invalid prompt");
    }
    try {
      response.json(await settings.updatePrompt(request.body.prompt));
    } catch (error) {
      return settingsError(response, error);
    }
  });

  router.get("/draft", async (_request, response) => {
    response.json({ draft: await publication.getDraft() });
  });

  // A reviewed draft may be corrected before confirmation; a saved edit takes a new identifier.
  router.put("/draft", readJson, async (request, response) => {
    const { id, horoscopes } = request.body ?? {};
    if (!hasOnlyFields(request.body, ["id", "horoscopes"]) || typeof id !== "string" ||
        !id.trim() || id.length > 128 || horoscopes === null || typeof horoscopes !== "object" ||
        Array.isArray(horoscopes)) {
      return fail(response, 400, "invalid_request", "A draft identifier and horoscopes are required");
    }
    const issues = listHoroscopeIssues(horoscopes);
    if (issues.length > 0) {
      return response.status(400).json({
        error: "invalid_draft",
        message: "The forecast does not meet the editorial rules",
        issues,
      });
    }
    const result = await publication.editDraft(id, horoscopes);
    return result.kind === "draft"
      ? response.json({ draft: result.draft })
      : publicationError(response, result);
  });

  router.post("/generate", async (_request, response) => {
    const result = await publication.generateDraft();
    return result.kind === "draft"
      ? response.json({ draft: result.draft })
      : publicationError(response, result);
  });

  router.post("/publish", readJson, async (request, response) => {
    if (!hasOnlyFields(request.body, ["id"]) || typeof request.body.id !== "string" ||
        !request.body.id.trim() || request.body.id.length > 128) {
      return fail(response, 400, "invalid_request", "A draft identifier is required");
    }
    const result = await publication.publishDraft(request.body.id);
    return result.kind === "published"
      ? response.json({ id: result.id, forecastDate: result.forecastDate })
      : publicationError(response, result);
  });

  router.get("/stats", (_request, response) => {
    response.json(publication.getStatistics());
  });

  return router;
}
