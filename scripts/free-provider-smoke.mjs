#!/usr/bin/env node
// Bounded, synthetic-only native tool-call probes for exact free provider routes.
// This is diagnostic evidence only: it does not qualify the FCC/OpenCode adapter,
// enable agent roles, or authorize unattended execution.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { inspectExactFreeCatalogModel } from "./free-model-catalog.mjs";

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
export const PROVIDERS = Object.freeze({
  kilo: Object.freeze({
    baseURL: "https://ai-gateway.kilo.ai/api/v1",
    authEnv: "",
    models: Object.freeze([]), // exact model is supplied per run and verified against the live zero-price catalogue
    anonymousFreeOnly: true,
    catalogPriceRequired: true,
  }),
  openrouter: Object.freeze({
    baseURL: "https://openrouter.ai/api/v1",
    authEnv: "OPENROUTER_API_KEY",
    models: Object.freeze([]), // exact model is supplied per run and verified against the live zero-price catalogue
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

export function selectCatalogModels(provider, catalog, modelIds) {
  const config = PROVIDERS[provider];
  if (!config || !config.catalogPriceRequired) throw new Error("Provider does not use a catalog-price gate");
  if (!catalog || !Array.isArray(catalog.data)) throw new Error("Provider model catalog is malformed");
  if (modelIds === undefined) return []; // explicit synthetic candidate required
  if (!Array.isArray(modelIds) || modelIds.length !== 1 || typeof modelIds[0] !== "string" ||
      ! /^[A-Za-z0-9][A-Za-z0-9._+-]*(?:\/[A-Za-z0-9][A-Za-z0-9._+-]*)+:free$/.test(modelIds[0]))
    throw new Error("Supply exactly one explicit, non-alias :free model ID");
  const id = modelIds[0];
  const matches = catalog.data.filter(entry => entry?.id === id);
  if (matches.length !== 1) throw new Error("Exact model is absent or duplicated in the live provider catalogue");
  const row = inspectExactFreeCatalogModel(catalog,id);
  if (!row) throw new Error("Exact model does not have verified zero input and output price or required tool calling");
  if (row.toolsListed !== true) throw new Error("Provider catalogue does not explicitly advertise required tool calling");
  const item=matches[0];
  return [{...row, name:typeof item.name==="string"?item.name:null,
    contextLength:Number.isSafeInteger(item.context_length)?item.context_length:
      (Number.isSafeInteger(item.top_provider?.context_length)?item.top_provider.context_length:null),
    maxCompletionTokens:Number.isSafeInteger(item.top_provider?.max_completion_tokens)?item.top_provider.max_completion_tokens:null}];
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
  let candidates;
  if (config.catalogPriceRequired) {
    // The existing authorized Parent Plus synthetic pilot requires exactly the two
    // pinned Kilo routes; new diagnostic candidates remain strictly single-model.
    const pilotPair=["nvidia/nemotron-3.5-super-vl:free","baidu/ernie-5.5-flash-preview:free"];
    const pinnedPair=provider==="kilo"&&Array.isArray(modelIds)&&modelIds.length===2&&pilotPair.every(id=>modelIds.includes(id));
    candidates=pinnedPair?modelIds.flatMap(id=>selectCatalogModels(provider,catalog,[id])):selectCatalogModels(provider, catalog, modelIds);
    if (!candidates.length) throw Error("No exact synthetic model selected");
  } else {
    const selected = modelIds === undefined ? config.models : modelIds;
    if (!Array.isArray(selected) || selected.length !== 1 || !config.models.includes(selected[0]) || typeof selected[0] !== "string" ||
        selected[0].length > 200 || /\s/.test(selected[0]))
      throw new Error("Supply exactly one explicit provider model ID");
    candidates = [{ id:selected[0], pricing:null, toolsListed:null }];
  }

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
      catalogName: candidate.name || null,
      catalogContextLength: candidate.contextLength || null,
      catalogMaxCompletionTokens: candidate.maxCompletionTokens || null,
      toolSupportVerified: candidate.toolsListed === true,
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
      modelIds: config.catalogPriceRequired ? [process.env.MODEL_ID || ""] : undefined,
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
