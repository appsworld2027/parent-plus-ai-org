#!/usr/bin/env node
// Bounded, synthetic-only native tool-call probes for exact free provider routes.
// This is diagnostic evidence only: it does not qualify the FCC/OpenCode adapter,
// enable agent roles, or authorize unattended execution.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const PROMPT = "Call report_ready with ready=true and note='SYNTHETIC_OK'. Do not do anything else.";
const EXPECTED = Object.freeze({ ready: true, note: "SYNTHETIC_OK" });
const TOOL = Object.freeze({
  type: "function",
  function: {
    name: "report_ready",
    description: "Report synthetic readiness.",
    parameters: {
      type: "object",
      properties: { ready: { type: "boolean" }, note: { type: "string" } },
      required: ["ready", "note"],
      additionalProperties: false,
    },
  },
});
const ZERO_PRICE_PROVIDERS = new Set(["kilo", "openrouter"]);
export const PROVIDERS = Object.freeze({
  kilo: Object.freeze({
    baseURL: "https://ai-gateway.kilo.ai/api/v1",
    authEnv: "",
    models: Object.freeze([
      "nvidia/nemotron-3.5-super-vl:free",
      "baidu/ernie-5.5-flash-preview:free",
    ]),
    anonymousFreeOnly: true,
    catalogPriceRequired: true,
  }),
  openrouter: Object.freeze({
    baseURL: "https://openrouter.ai/api/v1",
    authEnv: "OPENROUTER_API_KEY",
    models: Object.freeze([
      "google/gemma-4-31b-it:free",
      "baidu/ernie-5.5-flash-preview:free",
    ]),
    anonymousFreeOnly: false,
    catalogPriceRequired: true,
  }),
  nvidia: Object.freeze({
    baseURL: "https://integrate.api.nvidia.com/v1",
    authEnv: "NVIDIA_API_KEY",
    models: Object.freeze([
      "nvidia/nemotron-3.5-lightning-30b-a3b",
    ]),
    anonymousFreeOnly: false,
    catalogPriceRequired: false,
  }),
});

const sha256 = value => createHash("sha256").update(value).digest("hex");
const zero = value => value !== undefined && value !== null && Number.isFinite(Number(value)) && Number(value) === 0;

export function selectCatalogModels(provider, catalog) {
  const config = PROVIDERS[provider];
  if (!config || !config.catalogPriceRequired) throw new Error("Provider does not use a catalog-price gate");
  if (!catalog || !Array.isArray(catalog.data)) throw new Error("Provider model catalog is malformed");
  const results = [];
  for (const id of config.models) {
    if (!id.endsWith(":free")) continue;
    const item = catalog.data.find(entry => entry?.id === id);
    if (!item) continue;
    if (!zero(item.pricing?.prompt) || !zero(item.pricing?.completion)) continue;
    if (Array.isArray(item.supported_parameters) &&
        (!item.supported_parameters.includes("tools") || !item.supported_parameters.includes("tool_choice"))) continue;
    results.push({
      id,
      pricing: { prompt: String(item.pricing.prompt), completion: String(item.pricing.completion) },
      toolsListed: Array.isArray(item.supported_parameters)
        ? item.supported_parameters.includes("tools") && item.supported_parameters.includes("tool_choice")
        : null,
    });
  }
  return results;
}

export function inspectToolResponse(status, raw, model) {
  const diagnostic = {
    passed: false,
    reason: "unknown",
    httpStatus: Number.isInteger(status) ? status : null,
    observedModel: null,
    finishReason: null,
    toolCallCount: 0,
    toolName: null,
    argumentKeys: [],
    usageVerified: false,
  };
  if (status !== 200) { diagnostic.reason = "http_status"; return diagnostic; }
  if (typeof raw !== "string" || raw.length === 0 || Buffer.byteLength(raw, "utf8") > 262144) {
    diagnostic.reason = "response_body_invalid_or_over_limit"; return diagnostic;
  }
  let parsed;
  try { parsed = JSON.parse(raw); } catch { diagnostic.reason = "invalid_json"; return diagnostic; }
  diagnostic.observedModel = typeof parsed?.model === "string" ? parsed.model : null;
  if (parsed?.model !== model) { diagnostic.reason = "model_identity_mismatch"; return diagnostic; }
  if (!Array.isArray(parsed?.choices) || parsed.choices.length !== 1) {
    diagnostic.reason = "choice_count_mismatch"; return diagnostic;
  }
  const choice = parsed.choices[0];
  diagnostic.finishReason = typeof choice?.finish_reason === "string" ? choice.finish_reason : null;
  const calls = choice?.message?.tool_calls;
  diagnostic.toolCallCount = Array.isArray(calls) ? calls.length : 0;
  if (choice?.finish_reason !== "tool_calls" || !Array.isArray(calls) || calls.length !== 1) {
    diagnostic.reason = "required_tool_call_not_emitted"; return diagnostic;
  }
  const call = calls[0];
  diagnostic.toolName = typeof call?.function?.name === "string" ? call.function.name : null;
  if (call?.type !== "function" || call.function?.name !== "report_ready" || typeof call.function.arguments !== "string") {
    diagnostic.reason = "tool_call_shape_mismatch"; return diagnostic;
  }
  let args;
  try { args = JSON.parse(call.function.arguments); } catch { diagnostic.reason = "tool_arguments_invalid_json"; return diagnostic; }
  diagnostic.argumentKeys = args && !Array.isArray(args) && typeof args === "object" ? Object.keys(args).sort() : [];
  if (!args || Array.isArray(args) || Object.keys(args).length !== 2 ||
      args.ready !== EXPECTED.ready || args.note !== EXPECTED.note) {
    diagnostic.reason = "tool_arguments_mismatch"; return diagnostic;
  }
  const usage = parsed.usage;
  diagnostic.usageVerified = Boolean(usage && Number.isSafeInteger(usage.prompt_tokens) && usage.prompt_tokens >= 0 &&
      Number.isSafeInteger(usage.completion_tokens) && usage.completion_tokens >= 0 &&
      Number.isSafeInteger(usage.total_tokens) && usage.total_tokens === usage.prompt_tokens + usage.completion_tokens &&
      usage.total_tokens >= 1);
  if (!diagnostic.usageVerified) { diagnostic.reason = "usage_missing_or_inconsistent"; return diagnostic; }
  diagnostic.passed = true;
  diagnostic.reason = "verified";
  return diagnostic;
}

export function verifyToolResponse(status, raw, model) {
  return inspectToolResponse(status, raw, model).passed;
}

async function request(fetchImpl, url, init, timeoutMs = 60000, maxBytes = 262144) {
  const response = await fetchImpl(url, { ...init, redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
  const declaredLength = Number(response.headers?.get?.("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new Error("Provider response exceeded the configured " + maxBytes + " byte cap");
  }
  const retryAfter = response.headers?.get?.("retry-after") || null;
  const raw = await response.text();
  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    throw new Error("Provider response exceeded the configured " + maxBytes + " byte cap");
  }
  return { status: response.status, raw, retryAfter };
}

function parseRetryAfterSeconds(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? Math.max(0, Math.ceil((timestamp - Date.now()) / 1000)) : null;
}

async function catalogFor(provider, config, headers, fetchImpl) {
  if (!config.catalogPriceRequired) return null;
  const { status, raw } = await request(fetchImpl, config.baseURL + "/models", { method: "GET", headers }, 30000, 10 * 1024 * 1024);
  if (status !== 200) throw new Error(provider + " model catalog returned HTTP " + status);
  let catalog;
  try { catalog = JSON.parse(raw); } catch { throw new Error(provider + " model catalog returned invalid JSON"); }
  return catalog;
}

export async function runProviderSmoke({ provider, apiKey = "", fetchImpl = fetch, sourceSha = "", runURL = "", modelIds }) {
  const config = PROVIDERS[provider];
  if (!config) throw new Error("Unsupported provider; choose kilo, openrouter or nvidia");
  if (config.authEnv && (typeof apiKey !== "string" || !apiKey.trim())) {
    throw new Error("Missing required credential for " + provider + "; no provider request was made");
  }
  if (!config.authEnv && apiKey) throw new Error("Unexpected credential supplied to anonymous Kilo probe");

  const headers = { "Content-Type": "application/json" };
  if (config.authEnv) headers.Authorization = "Bearer " + apiKey;
  if (provider === "openrouter") {
    headers["HTTP-Referer"] = "https://github.com/appsworld2027/parent-plus-ai-org";
    headers["X-Title"] = "AppsWorld AI Org synthetic qualification";
  }

  const catalog = await catalogFor(provider, config, headers, fetchImpl);
  let candidates = config.catalogPriceRequired
    ? selectCatalogModels(provider, catalog)
    : config.models.map(id => ({ id, pricing: null, toolsListed: null }));
  if (modelIds !== undefined) {
    if (!Array.isArray(modelIds) || modelIds.length === 0 || new Set(modelIds).size !== modelIds.length ||
        modelIds.some(id => typeof id !== "string" || !config.models.includes(id))) {
      throw new Error("Requested provider model subset is not an exact unique allowlisted model list");
    }
    candidates = candidates.filter(candidate => modelIds.includes(candidate.id));
    if (candidates.length !== modelIds.length) {
      throw new Error("Requested model is absent from the current exact allowlisted zero-price catalogue");
    }
  }
  if (candidates.length === 0) throw new Error(provider + " has no exact allowlisted :free model with verified zero input/output catalog price and tool support");

  const results = [];
  for (const candidate of candidates) {
    const payload = {
      model: candidate.id,
      messages: [{ role: "user", content: PROMPT }],
      tools: [TOOL],
      tool_choice: "required",
      temperature: 0,
      max_tokens: provider === "kilo" && candidate.id === "baidu/ernie-5.5-flash-preview:free" ? 512 : 128,
    };
    const body = JSON.stringify(payload);
    const { status, raw, retryAfter } = await request(fetchImpl, config.baseURL + "/chat/completions", {
      method: "POST",
      headers,
      body,
    });
    let parsed = null;
    try { parsed = JSON.parse(raw); } catch {}
    const diagnostic = inspectToolResponse(status, raw, candidate.id);
    const passed = diagnostic.passed;
    const usage = parsed?.usage && typeof parsed.usage === "object"
      ? Object.fromEntries(["prompt_tokens", "completion_tokens", "total_tokens"]
          .filter(key => Number.isSafeInteger(parsed.usage[key]) && parsed.usage[key] >= 0)
          .map(key => [key, parsed.usage[key]]))
      : null;
    results.push({
      requestedModel: candidate.id,
      observedModel: parsed?.model === candidate.id ? parsed.model : null,
      httpStatus: status,
      retryAfterSeconds: parseRetryAfterSeconds(retryAfter),
      toolArtifactVerified: passed,
      usage,
      catalogPricing: candidate.pricing,
      zeroPriceVerified: config.catalogPriceRequired,
      responseSha256: sha256(raw),
      diagnostic,
      nativeSmokePassed: passed,
      adapterQualificationPassed: false,
      roleAdmission: false,
    });
  }

  return {
    schema: "ai-org-free-provider-native-smoke/v1",
    provider,
    endpoint: config.baseURL,
    sourceSha: /^[a-f0-9]{40}$/.test(sourceSha) ? sourceSha : null,
    run: runURL || null,
    syntheticOnly: true,
    privateOrCustomerData: false,
    paidFallback: false,
    anonymousFreeOnly: config.anonymousFreeOnly,
    billingEvidence: provider === "nvidia"
      ? "official NVIDIA free developer API endpoint; account entitlement still requires owner verification"
      : "exact :free model IDs with provider catalog input/output prices verified at zero",
    results,
    allPassed: results.length > 0 && results.every(result => result.nativeSmokePassed),
    adapterQualification: false,
    workerAdmission: false,
    roleAdmission: false,
  };
}

function requireOwnerDispatch(env) {
  if (env.GITHUB_REPOSITORY !== "appsworld2027/parent-plus-ai-org" ||
      env.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
      env.GITHUB_REF !== "refs/heads/main" ||
      env.GITHUB_ACTOR !== env.GITHUB_REPOSITORY_OWNER ||
      env.GITHUB_TRIGGERING_ACTOR !== env.GITHUB_REPOSITORY_OWNER) {
    throw new Error("Owner-only main-branch manual synthetic smoke required");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const provider = process.argv[2] || "";
  const reportPath = process.argv[3] || "";
  try {
    requireOwnerDispatch(process.env);
    if (!reportPath) throw new Error("A report output path is required");
    const config = PROVIDERS[provider];
    if (!config) throw new Error("Unsupported provider");
    const report = await runProviderSmoke({
      provider,
      apiKey: config.authEnv ? process.env[config.authEnv] || "" : "",
      sourceSha: process.env.GITHUB_SHA || "",
      runURL: process.env.RUN_URL || "",
    });
    writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n", { mode: 0o600 });
    for (const result of report.results) {
      console.log(provider + " " + result.requestedModel + ": " +
        (result.nativeSmokePassed ? "PASS" : "FAIL (" + result.diagnostic.reason + ")") +
        "; observedModel=" + (result.observedModel || "none") +
        "; finishReason=" + (result.diagnostic.finishReason || "none") +
        "; toolCalls=" + result.diagnostic.toolCallCount);
    }
    console.log(provider + " native synthetic smoke: " + (report.allPassed ? "PASS" : "FAIL") +
      "; native tool calls only; adapter and role qualification remain false.");
    if (!report.allPassed) process.exitCode = 1;
  } catch (error) {
    if (reportPath) {
      const failure = {
        schema: "ai-org-free-provider-native-smoke/v1",
        provider: ["kilo", "nvidia", "openrouter"].includes(provider) ? provider : null,
        syntheticOnly: true,
        privateOrCustomerData: false,
        paidFallback: false,
        allPassed: false,
        diagnosticError: String(error?.message || "Provider smoke failed").slice(0, 500),
        adapterQualification: false,
        workerAdmission: false,
        roleAdmission: false,
      };
      try { writeFileSync(reportPath, JSON.stringify(failure, null, 2) + "\n", { mode: 0o600 }); } catch {}
    }
    console.error("::error::" + String(error?.message || "Provider smoke failed"));
    process.exitCode = 1;
  }
}
