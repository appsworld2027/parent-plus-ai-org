// Provider-neutral model execution adapter (P0-A2).
// Supports free OpenAI-compatible gateways (Groq, Kilo, OpenRouter, NVIDIA, Gemini,
// OpenCode, Ollama), Anthropic Messages / FCC local adapter, and user-configured CLI engines.
import { createHash } from "node:crypto";
import { isIP } from "node:net";

const API_FORMATS = new Set(["openai_chat", "anthropic_messages", "cli"]);
const BILLING_MODES = new Set(["free-zero-charge", "user-subscription", "user-authorized-api"]);
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 90000;

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

function normalizeEndpoint(baseUrl, { allowLocal = false } = {}) {
  let url;
  try { url = new URL(baseUrl); } catch { throw new Error("Invalid provider baseUrl"); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isLocal = host === "127.0.0.1" || host === "localhost" || host === "::1";
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("Provider baseUrl must not include credentials, query or fragment");
  }
  if (isLocal) {
    if (!allowLocal || !["http:", "https:"].includes(url.protocol)) {
      throw new Error("Local provider baseUrl not permitted for this route");
    }
  } else {
    if (url.protocol !== "https:" || isIP(host) !== 0) {
      throw new Error("Remote provider baseUrl must use public HTTPS hostname");
    }
  }
  return url.toString().replace(/\/$/, "");
}

function modelIdentityMatches(provider, requested, observed) {
  if (typeof observed !== "string" || !observed.trim()) return false;
  if (observed === requested) return true;
  if (provider === "openrouter") {
    return requested.replace(/:free$/, "") === observed.replace(/:free$/, "");
  }
  return false;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function retryAfterSeconds(headers) {
  const raw = headers?.get?.("retry-after");
  if (!raw) return null;
  if (/^\d+$/.test(raw.trim())) return Number(raw.trim());
  const at = Date.parse(raw);
  if (Number.isFinite(at)) return Math.max(0, Math.ceil((at - Date.now()) / 1000));
  return null;
}

export function validateExecutionRoute(route) {
  if (!route || typeof route !== "object" || Array.isArray(route)) {
    throw new Error("Execution route must be an object");
  }
  const apiFormat = route.apiFormat || "openai_chat";
  if (!API_FORMATS.has(apiFormat)) throw new Error(`Unsupported apiFormat: ${apiFormat}`);
  const billingMode = route.billingMode || (route.engine === "free" ? "free-zero-charge" : "user-subscription");
  if (!BILLING_MODES.has(billingMode)) throw new Error(`Unsupported billingMode: ${billingMode}`);
  if (typeof route.provider !== "string" || !route.provider.trim()) throw new Error("Missing provider");
  if (typeof route.modelId !== "string" || !route.modelId.trim()) throw new Error("Missing modelId");
  if (billingMode === "free-zero-charge" && route.provider === "openrouter" && !route.modelId.endsWith(":free")) {
    throw new Error("Free OpenRouter route must use explicit :free model");
  }
  const allowLocal = route.provider === "ollama" || route.provider === "fcc" || route.allowLocal === true;
  const baseUrl = apiFormat === "cli" ? "" : normalizeEndpoint(route.baseUrl, { allowLocal });
  return Object.freeze({ ...route, apiFormat, billingMode, baseUrl });
}

export function createExecutionAdapter({ fetchImpl = fetch, cliRunner = null, maxTransientRetries = 1, maxInlineRetryMs = 15000 } = {}) {
  async function postJson(url, headers, bodyObj, timeoutMs) {
    const rawBody = JSON.stringify(bodyObj);
    const rawRequestSha256 = sha256(rawBody);
    let lastError;
    for (let attempt = 0; attempt <= maxTransientRetries; attempt++) {
      let res;
      try {
        res = await fetchImpl(url, {
          method: "POST",
          headers,
          body: rawBody,
          redirect: "error",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        lastError = err;
        if (attempt < maxTransientRetries) {
          await sleep(500);
          continue;
        }
        throw Object.assign(new Error(`Provider transport failed: ${err?.message || "network error"}`), {
          code: "PROVIDER_TRANSPORT",
        });
      }
      const rawText = await res.text();
      if (Buffer.byteLength(rawText, "utf8") > MAX_RESPONSE_BYTES) {
        throw new Error("Provider response exceeds bounded size");
      }
      if (res.status === 429 || res.status >= 500) {
        const waitSec = retryAfterSeconds(res.headers);
        const waitMs = waitSec !== null ? waitSec * 1000 : 1000;
        if (attempt < maxTransientRetries && waitMs <= maxInlineRetryMs) {
          await sleep(waitMs);
          continue;
        }
        const err = new Error(`Provider HTTP ${res.status} without fallback`);
        err.status = res.status;
        err.retryAfterSeconds = waitSec;
        throw err;
      }
      if (!res.ok) {
        const err = new Error(`Provider HTTP ${res.status}`);
        err.status = res.status;
        throw err;
      }
      let json;
      try { json = JSON.parse(rawText); } catch { throw new Error("Provider returned malformed JSON"); }
      return { json, rawRequestSha256, rawResponseSha256: sha256(rawText) };
    }
    throw lastError || new Error("Provider call failed");
  }

  async function invoke({ route: routeInput, apiKey = "", messages = [], tools = [], toolChoice = "auto", maxTokens = 4096, temperature = 0, reasoningEffort = "", timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const route = validateExecutionRoute(routeInput);
    if (route.apiKeyRequired && (!apiKey || typeof apiKey !== "string")) {
      throw new Error(`Credential missing for provider ${route.provider}`);
    }
    if (!Array.isArray(messages) || !messages.length) throw new Error("Non-empty messages array required");

    if (route.apiFormat === "cli") {
      if (typeof cliRunner !== "function") throw new Error(`CLI runner not configured for engine ${route.engine}`);
      const prompt = messages.map((m) => `${m.role.toUpperCase()}: ${typeof m.content === "string" ? m.content : JSON.stringify(m.content)}`).join("\n\n");
      const reqDigest = sha256(JSON.stringify({ engine: route.engine, model: route.modelId, prompt }));
      const out = await cliRunner({ engine: route.engine, model: route.modelId, prompt, tools, maxTokens, timeoutMs });
      return {
        text: String(out?.text || ""),
        toolCalls: Array.isArray(out?.toolCalls) ? out.toolCalls : [],
        finishReason: out?.finishReason || "stop",
        observedModel: out?.observedModel || route.modelId,
        modelFamily: route.modelFamily || "",
        provider: route.provider,
        engine: route.engine,
        billingMode: route.billingMode,
        providerRequestId: out?.providerRequestId || "cli",
        usage: {
          inputTokens: out?.usage?.inputTokens ?? null,
          outputTokens: out?.usage?.outputTokens ?? null,
          totalTokens: out?.usage?.totalTokens ?? null,
          cost: route.billingMode === "free-zero-charge" ? 0 : (out?.usage?.cost ?? null),
        },
        rawRequestSha256: reqDigest,
        rawResponseSha256: sha256(JSON.stringify(out || {})),
      };
    }

    if (route.apiFormat === "anthropic_messages") {
      const systemMsgs = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
      const nonSystem = messages.filter((m) => m.role !== "system").map((m) => ({
        role: m.role === "tool" ? "user" : m.role,
        content: typeof m.content === "string" ? m.content : JSON.stringify(m.content),
      }));
      const antTools = tools.map((t) => ({
        name: t.function.name,
        description: t.function.description,
        input_schema: t.function.parameters,
      }));
      const body = {
        model: route.modelId,
        max_tokens: maxTokens,
        messages: nonSystem,
        ...(systemMsgs ? { system: systemMsgs } : {}),
        ...(antTools.length ? { tools: antTools } : {}),
      };
      const headers = {
        "content-type": "application/json",
        "anthropic-version": "2023-06-01",
        ...(apiKey ? { "x-api-key": apiKey } : {}),
      };
      const { json, rawRequestSha256, rawResponseSha256 } = await postJson(`${route.baseUrl}/messages`, headers, body, timeoutMs);
      if (!modelIdentityMatches(route.provider, route.modelId, json.model)) {
        throw new Error(`Provider model identity mismatch: expected ${route.modelId}, got ${json.model}`);
      }
      const blocks = Array.isArray(json.content) ? json.content : [];
      const text = blocks.filter((b) => b.type === "text").map((b) => b.text).join("");
      const toolCalls = blocks.filter((b) => b.type === "tool_use").map((b) => ({
        id: b.id,
        name: b.name,
        arguments: b.input || {},
      }));
      const inputTokens = json.usage?.input_tokens ?? null;
      const outputTokens = json.usage?.output_tokens ?? null;
      const totalTokens = Number.isFinite(inputTokens) && Number.isFinite(outputTokens) ? inputTokens + outputTokens : null;
      return {
        text,
        toolCalls,
        finishReason: json.stop_reason === "tool_use" ? "tool_calls" : (json.stop_reason || "stop"),
        observedModel: json.model,
        modelFamily: route.modelFamily || "",
        provider: route.provider,
        engine: route.engine,
        billingMode: route.billingMode,
        providerRequestId: json.id || "",
        usage: {
          inputTokens,
          outputTokens,
          totalTokens,
          cost: route.billingMode === "free-zero-charge" ? 0 : null,
        },
        rawRequestSha256,
        rawResponseSha256,
      };
    }

    // Default: openai_chat
    const body = {
      model: route.modelId,
      messages,
      temperature,
      max_tokens: maxTokens,
      ...(tools.length ? { tools, tool_choice: toolChoice, parallel_tool_calls: false } : {}),
      ...(reasoningEffort && reasoningEffort !== "default"
        ? (route.provider === "openrouter" ? { reasoning: { effort: reasoningEffort } } : { reasoning_effort: reasoningEffort })
        : {}),
      ...(route.provider === "openrouter" && route.billingMode === "free-zero-charge"
        ? { provider: { allow_fallbacks: false, max_price: { prompt: 0, completion: 0, request: 0 } } }
        : {}),
    };
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      ...(route.provider === "openrouter"
        ? { "HTTP-Referer": "https://github.com/appsworld2027/parent-plus-ai-org", "X-Title": "AppsWorld AI Org" }
        : {}),
    };
    const { json, rawRequestSha256, rawResponseSha256 } = await postJson(`${route.baseUrl}/chat/completions`, headers, body, timeoutMs);
    if (!modelIdentityMatches(route.provider, route.modelId, json.model)) {
      throw new Error(`Provider model identity mismatch: expected ${route.modelId}, got ${json.model}`);
    }
    const choice = json.choices?.[0];
    const msg = choice?.message || {};
    const toolCalls = Array.isArray(msg.tool_calls)
      ? msg.tool_calls.map((tc) => {
          let parsedArgs = {};
          if (typeof tc.function?.arguments === "string") {
            try { parsedArgs = JSON.parse(tc.function.arguments); } catch { parsedArgs = { __rawInvalidJson: tc.function.arguments }; }
          } else if (tc.function?.arguments && typeof tc.function.arguments === "object") {
            parsedArgs = tc.function.arguments;
          }
          return { id: tc.id, name: tc.function?.name, arguments: parsedArgs };
        })
      : [];
    const inputTokens = json.usage?.prompt_tokens ?? null;
    const outputTokens = json.usage?.completion_tokens ?? null;
    const totalTokens = json.usage?.total_tokens ?? (Number.isFinite(inputTokens) && Number.isFinite(outputTokens) ? inputTokens + outputTokens : null);
    return {
      text: typeof msg.content === "string" ? msg.content : "",
      toolCalls,
      finishReason: choice?.finish_reason || "stop",
      observedModel: json.model,
      modelFamily: route.modelFamily || "",
      provider: route.provider,
      engine: route.engine,
      billingMode: route.billingMode,
      providerRequestId: json.id || "",
      usage: {
        inputTokens,
        outputTokens,
        totalTokens,
        cost: route.billingMode === "free-zero-charge" ? 0 : null,
      },
      rawRequestSha256,
      rawResponseSha256,
    };
  }

  return Object.freeze({ invoke });
}
