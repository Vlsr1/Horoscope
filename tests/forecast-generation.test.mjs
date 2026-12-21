import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createDeepseekClient } from "../web/backend/services/deepseek-client.mjs";
import {
  defaultEditorialPrompt,
  generateForecast,
} from "../web/backend/services/forecast-generation.mjs";

const forecastDate = "2026-12-17";
const fixture = JSON.parse(await readFile(
  new URL("./fixtures/forecast-example.json", import.meta.url),
  "utf8",
));
const simulatedAnswer = Object.fromEntries(Object.entries(fixture).map(([id, entry]) => [
  id,
  {
    name: entry.name,
    prognoz: {
      ru: entry.name.ru + ": начните день с дела, которое давно откладывали.\n\nВечером оставьте себе время для спокойной прогулки.",
      en: entry.name.en + ": start the day with something you have been putting off.\n\nIn the evening, leave yourself some time for a quiet walk.",
    },
  },
]));
const answerJson = JSON.stringify(simulatedAnswer);
const noWait = async () => {};

test("sends one request for all 12 signs and returns the synthetic forecast", async () => {
  const calls = [];
  const result = await generateForecast({
    forecastDate,
    requestCompletion: async (request) => {
      calls.push(request);
      return answerJson;
    },
  });
  assert.deepEqual(result, { kind: "ready", attempts: 1, horoscopes: simulatedAnswer });
  assert.equal(calls.length, 1);
  assert.deepEqual(Object.keys(calls[0]), ["messages"]);
  const [system, user] = calls[0].messages;
  assert.equal(system.role, "system");
  assert.equal(user.role, "user");
  for (const id of Object.keys(simulatedAnswer)) {
    assert.ok(system.content.includes(id));
  }
  assert.ok(user.content.includes(forecastDate));
  assert.ok(user.content.includes(defaultEditorialPrompt));
});

test("the proposed editorial prompt and a varied example cover all 12 signs", async () => {
  const example = JSON.parse(await readFile(
    new URL("./fixtures/forecast-prompt-example.json", import.meta.url), "utf8",
  ));
  const requests = [];
  const result = await generateForecast({
    forecastDate,
    requestCompletion: async ({ messages }) => {
      requests.push(messages);
      return JSON.stringify(example);
    },
  });
  assert.deepEqual(result, { kind: "ready", attempts: 1, horoscopes: example });
  assert.equal(requests.length, 1);
  assert.match(requests[0][1].content, /Первый абзац/);
  assert.match(requests[0][1].content, /Второй абзац/);
  assert.match(requests[0][1].content, /различались по теме/);
  assert.match(requests[0][0].content, /JSON/);
  for (const language of ["ru", "en"]) {
    assert.equal(new Set(Object.values(example).map((entry) => entry.prognoz[language])).size, 12);
  }
});

test("retries malformed JSON, missing and extra signs, and empty translations with the same prompt", async () => {
  const { pisces: _excluded, ...missing } = simulatedAnswer;
  const extra = { ...simulatedAnswer, ophiuchus: simulatedAnswer.aries };
  const malformedEntry = structuredClone(simulatedAnswer);
  malformedEntry.aries.prognoz.en = "  ";
  const outputs = ["{", JSON.stringify(missing), JSON.stringify(extra), JSON.stringify(malformedEntry), answerJson];
  const snapshots = [];
  const delays = [];
  const prompt = "Пишите спокойным повествовательным тоном.";
  const result = await generateForecast({
    forecastDate,
    prompt,
    wait: async (delay) => delays.push(delay),
    requestCompletion: async ({ messages }) => {
      snapshots.push(messages);
      return outputs.shift();
    },
  });
  assert.equal(result.kind, "ready");
  assert.equal(result.attempts, 5);
  assert.equal(snapshots.length, 5);
  assert.ok(snapshots.every((snapshot) => snapshot[1].content.includes(prompt)));
  assert.ok(snapshots.every((snapshot) => snapshot[0].content === snapshots[0][0].content));
  assert.ok(snapshots.every((snapshot) => !snapshot[0].content.includes(prompt)));
  assert.deepEqual(delays, [1000, 2000, 4000, 8000]);
});

test("stops after the fifth invalid response and exposes no model output", async () => {
  let requests = 0;
  const result = await generateForecast({
    forecastDate,
    wait: noWait,
    requestCompletion: async () => {
      requests += 1;
      return "invalid model response";
    },
  });
  assert.equal(requests, 5);
  assert.deepEqual(result, { kind: "failed", attempts: 5, reason: "invalid_response" });
});

test("retries when one language has only one paragraph", async () => {
  const singleParagraph = structuredClone(simulatedAnswer);
  singleParagraph.aries.prognoz.ru = "Только один абзац.";
  const outputs = [JSON.stringify(singleParagraph), answerJson];
  const result = await generateForecast({
    forecastDate, wait: noWait, requestCompletion: async () => outputs.shift(),
  });
  assert.equal(result.kind, "ready");
  assert.equal(result.attempts, 2);
});

test("stops nonretryable authorization failures and redacts unknown codes", async () => {
  for (const [code, reason] of [["authentication", "authentication"], ["private detail", "request_failed"]]) {
    const result = await generateForecast({
      forecastDate,
      wait: () => assert.fail("nonretryable failures must not wait"),
      requestCompletion: async () => {
        throw Object.assign(new Error("private diagnostic"), { code, retryable: false });
      },
    });
    assert.deepEqual(result, { kind: "failed", attempts: 1, reason });
  }
});

test("retries temporary provider failures using the same attempt budget as invalid JSON", async () => {
  let requests = 0;
  const result = await generateForecast({
    forecastDate,
    wait: noWait,
    requestCompletion: async () => {
      requests += 1;
      if (requests < 5) {
        throw Object.assign(new Error("private diagnostic"), { code: "unavailable", retryable: true });
      }
      return answerJson;
    },
  });
  assert.equal(requests, 5);
  assert.equal(result.kind, "ready");
  assert.equal(result.attempts, 5);
});

test("the generator and HTTP adapter recover from a mocked 429 without making a real call", async () => {
  let requests = 0;
  const prompt = "Пишите спокойно.";
  const requestCompletion = createDeepseekClient({
    apiKey: "test-key-not-real",
    model: "fixture-model",
    fetcher: async (_url, init) => {
      requests += 1;
      assert.match(JSON.parse(init.body).messages[1].content, /Пишите спокойно/);
      if (requests === 1) {
        return Response.json({}, { status: 429 });
      }
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: answerJson } }] });
    },
  });
  const result = await generateForecast({ requestCompletion, forecastDate, prompt, wait: noWait });
  assert.deepEqual(result, { kind: "ready", attempts: 2, horoscopes: simulatedAnswer });
  assert.equal(requests, 2);
});
