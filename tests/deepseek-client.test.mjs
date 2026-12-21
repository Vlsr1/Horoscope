import assert from "node:assert/strict";
import { test } from "node:test";
import { createDeepseekClient } from "../web/backend/services/deepseek-client.mjs";

const credentials = { model: "fixture-model", apiKey: "test-key-not-real" };
const messages = [{ role: "user", content: "Return JSON" }];

test("DeepSeek request uses a fixed endpoint and passes the configured model and JSON format", async () => {
  let requests = 0;
  const request = createDeepseekClient({
    ...credentials,
    fetcher: async (url, init) => {
      requests += 1;
      assert.equal(url, "https://api.deepseek.com/chat/completions");
      assert.equal(init.method, "POST");
      assert.equal(init.redirect, "error");
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer " + credentials.apiKey);
      assert.deepEqual(JSON.parse(init.body), {
        model: credentials.model, messages, response_format: { type: "json_object" },
        thinking: { type: "disabled" },
      });
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: '{"example":true}' } }] });
    },
  });
  assert.equal(await request({ messages }), '{"example":true}');
  assert.equal(requests, 1);
});

test("missing settings fail before the first HTTP request", () => {
  let requests = 0;
  const fetcher = async () => { requests += 1; };
  assert.throws(() => createDeepseekClient({ ...credentials, apiKey: "", fetcher }),
    { code: "configuration_missing", retryable: false });
  assert.throws(() => createDeepseekClient({ ...credentials, model: "", fetcher }),
    { code: "configuration_missing", retryable: false });
  assert.equal(requests, 0);
});

test("DeepSeek HTTP errors expose only a safe code and retry classification", async () => {
  for (const [status, code, retryable] of [
    [401, "authentication", false], [402, "request_failed", false], [400, "request_failed", false],
    [429, "unavailable", true], [500, "unavailable", true], [503, "unavailable", true],
  ]) {
    const request = createDeepseekClient({
      ...credentials, fetcher: async () => Response.json({ error: "provider detail" }, { status }),
    });
    await assert.rejects(request({ messages }), (error) =>
      error.code === code && error.retryable === retryable && error.message === code);
  }
});

test("the client does not accept a missing or truncated completion", async () => {
  for (const response of [
    { choices: [] },
    { choices: [{ finish_reason: "length", message: { content: "{}" } }] },
    { choices: [{ finish_reason: "stop", message: { content: "  " } }] },
  ]) {
    const request = createDeepseekClient({
      ...credentials, fetcher: async () => Response.json(response),
    });
    await assert.rejects(request({ messages }), { code: "invalid_response", retryable: true });
  }
});

test("the client distinguishes a timed-out request and keeps it retryable", async () => {
  const request = createDeepseekClient({
    ...credentials,
    fetcher: async () => { throw new DOMException("Test timeout", "TimeoutError"); },
  });
  await assert.rejects(request({ messages }), { code: "timeout", retryable: true });
});
