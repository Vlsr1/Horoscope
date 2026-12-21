const endpoint = "https://api.deepseek.com/chat/completions";
const requestTimeoutMs = 45_000;

function requestError(code, retryable = false) {
  return Object.assign(new Error(code), { code, retryable });
}

export function createDeepseekClient({ apiKey, model, fetcher = globalThis.fetch } = {}) {
  if (typeof apiKey !== "string" || !/^\S+$/.test(apiKey) ||
      typeof model !== "string" || !model.trim()) {
    throw requestError("configuration_missing");
  }
  const modelId = model.trim();

  return async function requestCompletion({ messages }) {
    const signal = AbortSignal.timeout(requestTimeoutMs);
    const isTimeout = (error) => signal.aborted || error?.name === "TimeoutError";
    let response;
    try {
      response = await fetcher(endpoint, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelId,
          messages,
          response_format: { type: "json_object" },
          thinking: { type: "disabled" },
        }),
        redirect: "error",
        signal,
      });
    } catch (error) {
      throw requestError(isTimeout(error) ? "timeout" : "unavailable", true);
    }

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw requestError("authentication");
      }
      if (response.status === 429 || response.status >= 500) {
        throw requestError("unavailable", true);
      }
      throw requestError("request_failed");
    }

    let payload;
    try {
      payload = await response.json();
    } catch (error) {
      throw requestError(isTimeout(error) ? "timeout" : "invalid_response", true);
    }
    const choice = payload?.choices?.[0];
    const content = choice?.message?.content;
    if (choice?.finish_reason !== "stop" || typeof content !== "string" || !content.trim()) {
      throw requestError("invalid_response", true);
    }
    return content;
  };
}
