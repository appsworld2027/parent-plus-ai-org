// Transport for one already approved, tool-free synthetic qualification attempt.
// No default network transport. This does not authorize a route or admit a role.
import { createHash } from "node:crypto";
import { verifyQualificationRouteScope } from "./course-pilot/eligibility.mjs";

const endpoints = new Map([
  ["openrouter", "https://openrouter.ai/api/v1"],
  ["groq", "https://api.groq.com/openai/v1"]
]);
const MAX_BYTES = 1024 * 1024;
const sha256 = value => createHash("sha256").update(value).digest("hex");

async function responseBytes(response) {
  const reader = response.body?.getReader();
  if (!reader) throw Error("Provider response body missing");
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        throw Error("Provider response too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

export function exactOnePost(route, fetchImpl) {
  if (typeof fetchImpl !== "function") throw Error("Explicit transport required");
  verifyQualificationRouteScope(route);
  const { provider, modelId, baseUrl, apiFormat, engine, billingMode } = route;
  const base = endpoints.get(provider);
  if (!base || baseUrl !== base || apiFormat !== "openai_chat" || engine !== "free" ||
      billingMode !== "free-zero-charge" || typeof modelId !== "string" || !modelId ||
      (provider === "openrouter" && !modelId.endsWith(":free"))) throw Error("Free qualification route is not pinned");
  const target = base + "/chat/completions";
  let sent = false;
  let evidence = null;
  return Object.freeze({
    evidence: () => evidence,
    async fetch(url, init) {
      if (sent || url !== target || init?.method !== "POST" || init.redirect !== "error") {
        throw Error("No fallback, retries, redirects, or alternate endpoint allowed");
      }
      const request = JSON.parse(init.body);
      if (request.model !== modelId || ["tools", "functions", "function_call", "tool_choice", "parallel_tool_calls"].some(key => Object.hasOwn(request, key)) ||
          (request.stream !== undefined && request.stream !== false) ||
          (request.n !== undefined && request.n !== 1)) throw Error("Unapproved model, tool request or response mode");
      if (provider === "openrouter" && (request.provider?.allow_fallbacks !== false ||
          ["prompt", "completion", "request"].some(key => request.provider?.max_price?.[key] !== 0))) {
        throw Error("OpenRouter hard no-charge controls are required");
      }
      sent = true;
      const response = await fetchImpl(url, init);
      if (!response.ok) {
        // The generic adapter reads errors as text. Never pass through provider
        // error bodies or headers: they can be arbitrarily large or sensitive.
        await response.body?.cancel().catch(() => {});
        const status = response.status;
        if (!Number.isInteger(status) || status < 400 || status > 599) throw Error("Unexpected provider HTTP status");
        return new Response("Qualification provider returned HTTP " + status, { status });
      }
      const body = await responseBytes(response);
      const wire = JSON.parse(body.toString("utf8"));
      const choice = Array.isArray(wire?.choices) && wire.choices.length === 1 ? wire.choices[0] : null;
      if (wire?.model !== modelId || typeof wire.id !== "string" || !wire.id.trim() || wire.id.length > 256 ||
          choice?.finish_reason !== "stop" || !choice?.message || Object.hasOwn(choice.message, "function_call") ||
          (Object.hasOwn(choice.message, "tool_calls") && (!Array.isArray(choice.message.tool_calls) || choice.message.tool_calls.length > 0)) ||
          typeof choice.message.content !== "string" || !choice.message.content.trim()) {
        throw Error("Provider identity or terminal response not verified");
      }
      evidence = Object.freeze({ provider, modelId, providerRequestId: wire.id, rawResponseSha256: sha256(body) });
      return new Response(body, { status: response.status, headers: response.headers });
    },
  });
}
