import assert from "node:assert/strict";
import { test } from "node:test";
import { createPublicationService } from "../web/backend/services/publication-service.mjs";

const existing = { marker: "existing forecast" };
const generated = { marker: "generated forecast" };

function setup({ generate = async () => ({ kind: "ready", attempts: 1, horoscopes: generated }) } = {}) {
  let time = new Date("2026-12-17T09:00:00Z");
  let draft = null;
  let draftId = 0;
  const publications = new Map();
  const store = {
    async readPublication(date) { return publications.get(date) ?? null; },
    async writePublication(date, forecast, { replace }) {
      if (!replace && publications.has(date)) {
        return false;
      }
      publications.set(date, forecast);
      return true;
    },
    async readDraft() { return draft; },
    async writeDraft(value) { draft = value; },
  };
  const service = createPublicationService({
    store,
    generate,
    now: () => time,
    makeDraftId: () => "draft-" + ++draftId,
  });
  return { publications, service, store, setTime: (value) => { time = new Date(value); } };
}

test("automation shares one lock with draft generation and confirmation", async () => {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  let requests = 0;
  const { service, publications } = setup({
    generate: async ({ forecastDate }) => {
      assert.equal(forecastDate, "2026-12-17");
      requests += 1;
      started.resolve();
      return finish.promise;
    },
  });
  const automatic = service.runAutomatic();
  assert.equal(service.getGenerationStatus(), "generating");
  await started.promise;
  assert.deepEqual(await service.runAutomatic(), { kind: "busy" });
  assert.deepEqual(await service.generateDraft(), { kind: "busy" });
  assert.deepEqual(await service.publishDraft("draft-1"), { kind: "busy" });
  finish.resolve({ kind: "ready", attempts: 1, horoscopes: generated });
  assert.deepEqual(await automatic, { kind: "published", forecastDate: "2026-12-17" });
  assert.equal(service.getGenerationStatus(), "idle");
  assert.equal(requests, 1);
  assert.equal(publications.get("2026-12-17"), generated);
});

test("automation keeps existing publications and honors a concurrent write at storage commit", async () => {
  const ready = Promise.withResolvers();
  const finish = Promise.withResolvers();
  let requests = 0;
  const { service, publications } = setup({
    generate: async () => {
      requests += 1;
      ready.resolve();
      return finish.promise;
    },
  });
  publications.set("2026-12-17", existing);
  assert.deepEqual(await service.runAutomatic(), { kind: "skipped", reason: "already_published" });
  assert.equal(requests, 0);
  publications.delete("2026-12-17");
  const running = service.runAutomatic();
  await ready.promise;
  publications.set("2026-12-17", existing);
  finish.resolve({ kind: "ready", attempts: 1, horoscopes: generated });
  assert.deepEqual(await running, { kind: "skipped", reason: "already_published" });
  assert.equal(publications.get("2026-12-17"), existing);
});

test("crossing the Moscow midnight discards generated output", async () => {
  const start = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const { service, publications, setTime } = setup({
    generate: async ({ forecastDate }) => {
      assert.equal(forecastDate, "2026-12-17");
      start.resolve();
      return finish.promise;
    },
  });
  setTime("2026-12-17T20:59:59Z");
  const running = service.runAutomatic();
  await start.promise;
  setTime("2026-12-17T21:00:00Z");
  finish.resolve({ kind: "ready", attempts: 1, horoscopes: generated });
  assert.deepEqual(await running, { kind: "skipped", reason: "date_changed" });
  assert.equal(publications.size, 0);
});

test("manual work across midnight keeps the previous draft and releases the lock", async () => {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  let count = 0;
  const { service, setTime } = setup({
    generate: async () => {
      count += 1;
      if (count === 1) {
        return { kind: "ready", attempts: 1, horoscopes: existing };
      }
      started.resolve();
      return finish.promise;
    },
  });
  const first = await service.generateDraft();
  setTime("2026-12-17T20:59:59Z");
  const manual = service.generateDraft();
  await started.promise;
  assert.deepEqual(await service.runAutomatic(), { kind: "busy" });
  setTime("2026-12-17T21:00:00Z");
  finish.resolve({ kind: "ready", attempts: 1, horoscopes: generated });
  assert.deepEqual(await manual, { kind: "skipped", reason: "date_changed" });
  assert.deepEqual(await service.getDraft(), first.draft);
  assert.equal(service.getGenerationStatus(), "idle");
});

test("manual generation stays private and only the current confirmed draft can replace today's forecast", async () => {
  const { service, publications, setTime } = setup();
  publications.set("2026-12-17", existing);
  const first = await service.generateDraft();
  const second = await service.generateDraft();
  assert.equal(first.kind, "draft");
  assert.equal(second.kind, "draft");
  assert.equal(publications.get("2026-12-17"), existing);
  assert.deepEqual(await service.getDraft(), second.draft);
  assert.deepEqual(await service.publishDraft(first.draft.id), { kind: "not_found" });
  const published = { kind: "published", id: second.draft.id, forecastDate: "2026-12-17" };
  assert.deepEqual(await service.publishDraft(second.draft.id), published);
  assert.equal(publications.get("2026-12-17"), generated);
  assert.deepEqual(await service.publishDraft(second.draft.id), published);
  setTime("2026-12-17T21:00:00Z");
  assert.deepEqual(await service.publishDraft(second.draft.id), { kind: "stale" });
  assert.equal(publications.has("2026-12-18"), false);
});

test("a confirmation in progress excludes new generators", async () => {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const { service, store } = setup();
  const { draft } = await service.generateDraft();
  const write = store.writePublication;
  store.writePublication = async (...args) => {
    started.resolve();
    await finish.promise;
    return write(...args);
  };
  const confirmation = service.publishDraft(draft.id);
  await started.promise;
  assert.deepEqual(await service.runAutomatic(), { kind: "busy" });
  assert.deepEqual(await service.generateDraft(), { kind: "busy" });
  finish.resolve();
  assert.equal((await confirmation).kind, "published");
});

test("failed generation and storage errors retain the previous forecast and release the lock", async () => {
  let calls = 0;
  const { service, store, publications } = setup({
    generate: async () => {
      calls += 1;
      return calls === 1
        ? { kind: "failed", attempts: 5, reason: "unavailable" }
        : { kind: "ready", attempts: 1, horoscopes: generated };
    },
  });
  publications.set("2026-12-16", existing);
  assert.deepEqual(await service.runAutomatic(), {
    kind: "failed", forecastDate: "2026-12-17", attempts: 5, reason: "unavailable",
  });
  assert.equal(service.getGenerationStatus(), "failed");
  assert.equal(service.getStatistics().lastGeneration.attempts, 5);
  const write = store.writePublication;
  store.writePublication = async () => { throw new Error("private diagnostic"); };
  const failure = await service.runAutomatic();
  assert.equal(failure.kind, "failed");
  assert.equal(failure.reason, "storage_error");
  assert.equal(JSON.stringify(failure).includes("private diagnostic"), false);
  assert.equal(publications.get("2026-12-16"), existing);
  assert.equal(publications.has("2026-12-17"), false);
  store.writePublication = write;
  assert.equal((await service.runAutomatic()).kind, "published");
  assert.equal(service.getGenerationStatus(), "idle");
});

test("an edited draft keeps its date, takes a new identifier and makes the old one unusable", async () => {
  const { service, publications } = setup();
  const { draft } = await service.generateDraft();
  const edited = { marker: "edited forecast" };
  assert.deepEqual(await service.editDraft(draft.id, edited), {
    kind: "draft", draft: { id: "draft-2", forecastDate: "2026-12-17", horoscopes: edited },
  });
  assert.deepEqual(await service.getDraft(), { id: "draft-2", forecastDate: "2026-12-17", horoscopes: edited });
  assert.deepEqual(await service.editDraft(draft.id, edited), { kind: "not_found" });
  assert.deepEqual(await service.publishDraft(draft.id), { kind: "not_found" });
  assert.deepEqual(await service.publishDraft("draft-2"), { kind: "published", id: "draft-2", forecastDate: "2026-12-17" });
  assert.equal(publications.get("2026-12-17"), edited);
});

test("an edit is refused while a generation holds the lock", async () => {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const { service } = setup({
    generate: async () => {
      started.resolve();
      return finish.promise;
    },
  });
  const manual = service.generateDraft();
  await started.promise;
  assert.deepEqual(await service.editDraft("draft-1", generated), { kind: "busy" });
  finish.resolve({ kind: "ready", attempts: 1, horoscopes: generated });
  await manual;
  assert.equal((await service.editDraft("draft-1", generated)).kind, "draft");
});

test("a failed edit leaves the stored draft untouched", async () => {
  const { service, store } = setup();
  const { draft } = await service.generateDraft();
  const write = store.writeDraft;
  store.writeDraft = async () => { throw new Error("private diagnostic"); };
  const result = await service.editDraft(draft.id, generated);
  assert.deepEqual(result, { kind: "failed", reason: "storage_error" });
  assert.deepEqual(await service.getDraft(), draft);
  store.writeDraft = write;
  assert.equal((await service.editDraft(draft.id, generated)).kind, "draft");
});
