// Validate provider-neutral, zero-charge model receipts before any inference.
// Provider/model catalogues are discovery preferences, never allowlists.
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const SHA = /^[a-f0-9]{64}$/;
const PROVIDER_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/+-]{0,255}$/;
const ADAPTER_PIN = /^[a-z0-9][a-z0-9._-]*@[0-9][A-Za-z0-9.+-]*$/;
const API_FORMATS = new Set(["openai_chat", "openai_responses", "anthropic_messages"]);
const LEGACY_GROQ_ADAPTER_SHA256 = "aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f";
const WORKER_ADAPTER_PIN = "free-claude-code@6.19.56";
const WORKER_ADAPTER_SHA256 = LEGACY_GROQ_ADAPTER_SHA256;

function requirePublicHttps(value, label) {
  let url;
  try { url = new URL(value); } catch { throw new Error("Invalid " + label + " URL"); }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      !host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      isIP(host) !== 0) throw new Error(label + " must be a public HTTPS URL without credentials, query or fragment");
  return url.toString().replace(/\/$/, "");
}
function requireEvidence(value, label) {
  if (typeof value !== "string" || value.length > 2048) throw new Error("Missing or invalid " + label + " evidence reference");
  let url;
  try { url = new URL(value); } catch { throw new Error("Missing or invalid " + label + " evidence reference"); }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.search ||
      !host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      isIP(host) !== 0) throw new Error("Missing or invalid " + label + " evidence reference");
}
function validateWindow(verifiedAt, expiresAt, now) {
  const verified = Date.parse(verifiedAt), expiry = Date.parse(expiresAt);
  if (!Number.isFinite(verified) || !Number.isFinite(expiry) || verified > now ||
      now >= expiry || expiry - verified > 30 * 86400000) {
    throw new Error("Expired, future or invalid eligibility receipt");
  }
}
function validateRouteEvidence(provider, route, providerEntry) {
  if (!route || typeof route !== "object" || Array.isArray(route) ||
      typeof route.id !== "string" || !route.id.startsWith(provider + "/")) {
    throw new Error("Missing or mismatched route id for " + provider);
  }
  const modelId = route.id.slice(provider.length + 1);
  if (!MODEL_ID.test(modelId) || modelId.trim() !== modelId ||
      route.observedIdentity !== modelId || route.toolArtifactVerified !== true ||
      route.syntheticQualificationPassed !== true || !SHA.test(route.receiptSha256 ?? "")) {
    throw new Error("Missing observed identity/tool/adapter qualification evidence for " + route.id);
  }
  requireEvidence(route.run, "native synthetic qualification run");
  if (route.adapterQualificationPassed !== true || route.adapterObservedIdentity !== modelId ||
      !SHA.test(route.adapterReceiptSha256 ?? "") || route.adapterReceiptSha256 === route.receiptSha256) {
    throw new Error("Missing independent actual adapter qualification for " + route.id);
  }
  requireEvidence(route.adapterRun, "actual adapter qualification run");
  if (route.adapterRun === route.run) throw new Error("Native and adapter receipts must be separate evidence for " + route.id);
  const modelFamily = route.modelFamily;
  if (typeof modelFamily !== "string" || !modelFamily.trim() || modelFamily.length > 128) {
    throw new Error("Missing model family for independent review: " + route.id);
  }
  return Object.freeze({
    id: route.id, provider, modelId, modelFamily,
    baseUrl: providerEntry.baseUrl, apiFormat: providerEntry.apiFormat,
    adapter: providerEntry.adapter, adapterArtifactSha256: providerEntry.adapterArtifactSha256,
    apiKeyRequired: providerEntry.apiKeyRequired,
    billingGuard: providerEntry.billingGuard, paidFallback: providerEntry.paidFallback,
    zeroChargeVerified: providerEntry.zeroChargeVerified, termsVerified: providerEntry.termsVerified,
    dataClass: providerEntry.dataClass, privateOrCustomerData: providerEntry.privateOrCustomerData,
    trialOnly: providerEntry.trialOnly === true,
    termsRestrictions: providerEntry.termsRestrictions || "",
    observedIdentity: route.observedIdentity,
    toolCallingQualified: route.toolArtifactVerified && route.syntheticQualificationPassed,
    adapterQualified: route.adapterQualificationPassed,
    adapterObservedIdentity: route.adapterObservedIdentity,
    nativeReceiptSha256: route.receiptSha256, adapterReceiptSha256: route.adapterReceiptSha256,
    run: route.run, adapterRun: route.adapterRun,
    preferenceRank: Number.isSafeInteger(route.preferenceRank) && route.preferenceRank >= 0 ? route.preferenceRank : 1000,
  });
}
function validateProviderEntry(entry, now, seenProviders, seenModels) {
  if (!entry || typeof entry !== "object" || Array.isArray(entry) ||
      typeof entry.provider !== "string" || !PROVIDER_ID.test(entry.provider) || seenProviders.has(entry.provider)) {
    throw new Error("Invalid or duplicate provider identifier in eligibility receipt");
  }
  const provider = entry.provider;
  seenProviders.add(provider);
  if (entry.billingGuard !== "provider-enforced-no-charge" || entry.paidFallback !== false ||
      entry.zeroChargeVerified !== true || entry.termsVerified !== true ||
      entry.dataClass !== "public-source-and-synthetic-only" || entry.privateOrCustomerData !== false) {
    throw new Error("Provider " + provider + " failed billing, terms, fallback or data guard");
  }
  if (entry.trialOnly !== undefined && typeof entry.trialOnly !== "boolean") {
    throw new Error("Provider " + provider + " trialOnly flag must be a boolean");
  }
  if (entry.termsRestrictions !== undefined &&
      (typeof entry.termsRestrictions !== "string" || !entry.termsRestrictions.trim() || entry.termsRestrictions.length > 512)) {
    throw new Error("Provider " + provider + " termsRestrictions must be a bounded non-empty string");
  }
  if (typeof entry.adapter !== "string" || !ADAPTER_PIN.test(entry.adapter) || entry.adapter !== WORKER_ADAPTER_PIN ||
      !SHA.test(entry.adapterArtifactSha256 ?? "") || entry.adapterArtifactSha256 !== WORKER_ADAPTER_SHA256) {
    throw new Error("Provider " + provider + " requires the exact independently qualified FCC adapter version and artifact digest");
  }
  if (!API_FORMATS.has(entry.apiFormat)) throw new Error("Unsupported adapter API format for " + provider);
  const baseUrl = requirePublicHttps(entry.baseUrl, provider + " adapter endpoint");
  if (typeof entry.apiKeyRequired !== "boolean") throw new Error("Provider " + provider + " must explicitly declare apiKeyRequired");
  validateWindow(entry.verifiedAt, entry.expiresAt, now);
  requireEvidence(entry.billingEvidence, provider + " billing guard");
  requireEvidence(entry.termsEvidence, provider + " data permission/terms");
  if (!Array.isArray(entry.routes) || entry.routes.length === 0) throw new Error("Provider " + provider + " requires at least one qualified route");
  const normalizedProvider = { ...entry, baseUrl };
  const routes = entry.routes.map(route => {
    const normalized = validateRouteEvidence(provider, route, normalizedProvider);
    if (seenModels.has(normalized.id)) throw new Error("Duplicate model route: " + normalized.id);
    seenModels.add(normalized.id);
    return normalized;
  });
  return { provider, routes };
}

export function checkEligibility(raw, now = Date.now()) {
  if (typeof raw !== "string" || !raw.trim()) throw new Error("No current free-model eligibility receipt; inference blocked");
  let x;
  try { x = JSON.parse(raw); } catch { throw new Error("Malformed model eligibility receipt"); }
  if (x?.schema === "ai-org-multi-provider-eligibility/v1") return checkMultiProviderEligibility(raw, now);
  if (!x || typeof x !== "object" || Array.isArray(x) || x.scope !== undefined || x.schema !== "course-provider-eligibility/v1" ||
      x.provider !== "groq" || x.adapter !== "free-claude-code@6.19.56") {
    throw new Error("Wrong legacy course receipt schema/provider/adapter");
  }
  if (x.billingGuard !== "provider-enforced-no-charge" || x.paidFallback !== false ||
      x.dataClass !== "public-source-and-synthetic-only" || x.privateOrCustomerData !== false) {
    throw new Error("Billing, fallback or data guard is unverified");
  }
  validateWindow(x.verifiedAt, x.expiresAt, now);
  requireEvidence(x.billingEvidence, "billing guard");
  requireEvidence(x.termsEvidence, "data permission/terms");
  if (!Array.isArray(x.routes) || x.routes.length !== 2) throw new Error("Both exact legacy Groq routes require evidence");
  for (const id of ["groq/openai/gpt-oss-120b", "groq/qwen/qwen3.8-27b"]) {
    const route = x.routes.find(r => r?.id === id);
    if (!route) throw new Error("Missing observed identity/tool/adapter qualification evidence for " + id);
    const modelId = id.slice("groq/".length);
    if (route.observedIdentity !== modelId || route.toolArtifactVerified !== true ||
        route.syntheticQualificationPassed !== true || !SHA.test(route.receiptSha256 ?? "") ||
        route.adapterQualificationPassed !== true || route.adapterObservedIdentity !== modelId ||
        !SHA.test(route.adapterReceiptSha256 ?? "") || route.adapterReceiptSha256 === route.receiptSha256) {
      throw new Error("Missing observed identity/tool/adapter qualification evidence for " + id);
    }
    requireEvidence(route.run, "native synthetic qualification run");
    requireEvidence(route.adapterRun, "actual adapter qualification run");
    if (route.adapterRun === route.run) throw new Error("Native and adapter receipts must be separate evidence for " + id);
  }
  return { schema: x.schema, provider: x.provider, adapter: x.adapter, verifiedAt: x.verifiedAt,
    expiresAt: x.expiresAt, routeIds: x.routes.map(r => r.id), receiptSha256: createHash("sha256").update(raw).digest("hex") };
}

function checkMultiProviderEligibilityForScope(raw, now, qualificationOnly) {
  if (typeof raw !== "string" || !raw.trim()) throw new Error("No current multi-provider eligibility receipt; inference blocked");
  let x;
  try { x = JSON.parse(raw); } catch { throw new Error("Malformed multi-provider eligibility receipt"); }
  if (!x || typeof x !== "object" || Array.isArray(x) || x.schema !== "ai-org-multi-provider-eligibility/v1") {
    throw new Error("Wrong multi-provider receipt schema");
  }
  if (qualificationOnly ? x.scope !== "synthetic-role-qualification-only" : x.scope !== undefined) {
    throw new Error("Provider receipt scope does not permit this execution");
  }
  if (x.paidFallback !== false || !Array.isArray(x.providers) || x.providers.length === 0) {
    throw new Error("Multi-provider eligibility requires at least one zero-charge provider with paidFallback=false");
  }
  const eligibleProviders = {};
  const eligibleModels = [];
  const eligibleRoutes = [];
  const seenProviders = new Set(), seenModels = new Set();
  for (const entry of x.providers) {
    const result = validateProviderEntry(entry, now, seenProviders, seenModels);
    eligibleProviders[result.provider] = true;
    for (const route of result.routes) {
      eligibleModels.push(route.id);
      eligibleRoutes.push(route);
    }
  }
  return { schema: x.schema, eligibleProviders, eligibleModels, routeIds: eligibleModels, eligibleRoutes,
    receiptSha256: createHash("sha256").update(raw).digest("hex") };
}

export function checkMultiProviderEligibility(raw, now = Date.now()) {
  return checkMultiProviderEligibilityForScope(raw, now, false);
}

export function checkQualificationEligibilityReceipt(raw, now = Date.now()) {
  return checkMultiProviderEligibilityForScope(raw, now, true);
}

export function checkWorkerEligibility(raw, now = Date.now()) {
  let schema = "";
  try { schema = JSON.parse(raw || "null")?.schema ?? ""; } catch { throw new Error("Malformed provider eligibility receipt"); }
  if (schema === "ai-org-multi-provider-eligibility/v1") return checkMultiProviderEligibility(raw, now);
  const legacy = checkEligibility(raw, now);
  const providerEntry = {
    provider: "groq", baseUrl: "https://api.groq.com/openai/v1", apiFormat: "openai_chat",
    adapter: "free-claude-code@6.19.56", adapterArtifactSha256: LEGACY_GROQ_ADAPTER_SHA256,
    apiKeyRequired: true, billingGuard: "provider-enforced-no-charge", paidFallback: false,
    zeroChargeVerified: true, termsVerified: true,
    dataClass: "public-source-and-synthetic-only", privateOrCustomerData: false,
    trialOnly: false, termsRestrictions: "",
  };
  const eligibleRoutes = legacy.routeIds.map(id => {
    const modelId = id.slice("groq/".length);
    return Object.freeze({
      id, provider: "groq", modelId, modelFamily: modelId.startsWith("openai/") ? "gpt-oss" : "qwen",
      ...providerEntry, observedIdentity: modelId, toolCallingQualified: true, adapterQualified: true,
      adapterObservedIdentity: modelId, preferenceRank: 1000,
    });
  });
  return { ...legacy, eligibleProviders: { groq: true }, eligibleModels: legacy.routeIds, eligibleRoutes };
}

/**
 * Enforce provider terms and data-class boundaries before any route preparation
 * or execution. Trial-only and qualification-only routes may only receive
 * public-source-and-synthetic-only payloads and cannot enter general/production runtime.
 */
export function assertRouteDataScope(route, { dataClass = "public-source-and-synthetic-only", runtimeMode = "synthetic-qualification" } = {}) {
  if (!route || typeof route !== "object") throw new Error("Qualified route metadata is required");
  if (route.billingGuard !== "provider-enforced-no-charge" || route.paidFallback !== false ||
      route.zeroChargeVerified !== true || route.termsVerified !== true) {
    throw new Error("Route billing or terms verification is incomplete");
  }
  if (route.dataClass !== "public-source-and-synthetic-only" || route.privateOrCustomerData !== false) {
    throw new Error("Route is not restricted to public-source-and-synthetic-only data");
  }
  if (dataClass !== "public-source-and-synthetic-only") {
    throw new Error("Trial-only and zero-charge qualification routes prohibit private, personal or customer data");
  }
  const experimental = route.qualificationOnly === true || route.trialOnly === true || route.provider === "kilo";
  if (experimental && !["synthetic-qualification", "synthetic-smoke", "readonly-synthetic"].includes(runtimeMode)) {
    throw new Error("Experimental or trial-only route cannot be used for production or general runtime");
  }
  return route;
}

/**
 * A new trial-only provider receipt must never become a general worker route.
 * The adopted owner receipt remains mandatory; a separate scoped receipt may
 * add exactly the explicitly requested synthetic qualification candidate.
 * This is receipt validation, not independent proof or role admission.
 */
export function verifyQualificationRouteScope(route) {
  assertRouteDataScope(route, { dataClass: "public-source-and-synthetic-only", runtimeMode: "synthetic-qualification" });
  // Kilo's documented hard no-charge control is anonymous access to exact
  // :free models; an authenticated/BYOK route does not have that guarantee.
  if (route?.provider === "kilo" && (route.apiKeyRequired !== false ||
      route.baseUrl !== "https://ai-gateway.kilo.ai/api/v1" || route.apiFormat !== "openai_chat" ||
      !route.modelId.endsWith(":free"))) {
    throw new Error("Kilo qualification requires the exact anonymous free-only endpoint and model");
  }
  return route;
}

export function checkQualificationWorkerEligibility(raw, qualificationRaw, routeId, now = Date.now()) {
  if (typeof routeId !== "string" || !/^[a-z0-9][a-z0-9._-]{0,63}\/[A-Za-z0-9][A-Za-z0-9._:/+-]{0,255}$/.test(routeId)) {
    throw new Error("Exact synthetic qualification route is required");
  }
  const base = checkWorkerEligibility(raw, now);
  if (base.eligibleModels.includes(routeId)) {
    verifyQualificationRouteScope(base.eligibleRoutes.find(item => item.id === routeId));
    return base;
  }
  let candidate;
  try { candidate = JSON.parse(qualificationRaw || "null"); } catch { throw new Error("Malformed synthetic qualification eligibility receipt"); }
  if (!candidate || candidate.scope !== "synthetic-role-qualification-only") {
    throw new Error("Missing scoped synthetic qualification eligibility receipt");
  }
  const supplemental = checkMultiProviderEligibilityForScope(qualificationRaw, now, true);
  const route = supplemental.eligibleRoutes.find(item => item.id === routeId);
  if (!route) throw new Error("Requested synthetic route lacks current exact eligibility evidence");
  verifyQualificationRouteScope(route);
  return {
    ...base,
    eligibleProviders: { ...base.eligibleProviders, [route.provider]: true },
    eligibleModels: [...base.eligibleModels, routeId],
    routeIds: [...base.routeIds, routeId],
    eligibleRoutes: [...base.eligibleRoutes, Object.freeze({ ...route, qualificationOnly: true })],
    qualificationReceiptSha256: supplemental.receiptSha256,
    qualificationRoute: routeId,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const validate = process.env.AI_ORG_ELIGIBILITY_MODE === "worker" ? checkWorkerEligibility : checkEligibility;
    const raw = process.env.AI_ORG_PROVIDER_ELIGIBILITY ?? process.env.COURSE_PILOT_PROVIDER_ELIGIBILITY;
    const requested = process.env.QUALIFICATION_ROUTE || "";
    if (requested && (process.env.AI_ORG_ELIGIBILITY_MODE !== "worker" ||
        process.env.GITHUB_REPOSITORY !== "appsworld2027/parent-plus-ai-org" ||
        process.env.GITHUB_WORKFLOW !== "Role qualification (synthetic, read only)" ||
        process.env.GITHUB_EVENT_NAME !== "workflow_dispatch" || process.env.TOOL_MODE !== "readonly" ||
        !/^[a-z]+-(?:(?:edge|adversarial)-)?v[1-9][0-9]*$/.test(process.env.QUALIFICATION_FIXTURE || ""))) {
      throw new Error("Exact qualification route is restricted to the canonical synthetic read-only workflow");
    }
    const result = requested
      ? checkQualificationWorkerEligibility(raw, process.env.AI_ORG_QUALIFICATION_PROVIDER_ELIGIBILITY, requested)
      : validate(raw);
    if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result, null, 2) + "\n", { mode: 0o600 });
    console.log("Current owner-supplied eligibility receipt validated; separate observed run receipts still required.");
  } catch (error) {
    console.error("::error::" + error.message);
    process.exitCode = 1;
  }
}
