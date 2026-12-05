import { createHash } from "node:crypto";
import { isIP } from "node:net";

const API_FORMATS = new Set(["openai_chat", "openai_responses", "anthropic_messages"]);
const SHA256 = /^[a-f0-9]{64}$/;
const PROVIDER_ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const MODEL_ID = /^[A-Za-z0-9][A-Za-z0-9._:/+-]{0,255}$/;
const ADAPTER_PIN = /^[a-z0-9][a-z0-9._-]*@[0-9][A-Za-z0-9.+-]*$/;
const FCC_ADAPTER_PIN = "free-claude-code@6.19.56";
const FCC_ADAPTER_SHA256 = "aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f";

function fail(message) {
  throw new Error(message);
}

function publicHttpsBaseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    fail("Provider adapter baseUrl must be a valid HTTPS URL");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
      !host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      isIP(host) !== 0) {
    fail("Provider adapter baseUrl must use a public HTTPS hostname without credentials, query or fragment");
  }
  return url.toString().replace(/\/$/, "");
}

/**
 * Validate a route only after its zero-charge, terms, exact-identity, tool-call
 * and actual-adapter evidence has been checked by the eligibility controller.
 * No provider or model allowlist is used here.
 */
export function validateProviderAdapterRoute(route) {
  if (!route || typeof route !== "object" || Array.isArray(route)) fail("Provider route must be an object");
  const { provider, modelId, id, baseUrl, apiFormat, adapter, adapterArtifactSha256,
    billingGuard, paidFallback, zeroChargeVerified, termsVerified, observedIdentity,
    toolCallingQualified, adapterQualified, adapterObservedIdentity, modelFamily,
    apiKeyRequired } = route;
  if (typeof provider !== "string" || !PROVIDER_ID.test(provider)) fail("Invalid provider identifier");
  if (typeof modelId !== "string" || !MODEL_ID.test(modelId) || modelId.trim() !== modelId) fail("Invalid exact model identifier");
  if (id !== provider + "/" + modelId) fail("Provider route id must bind the exact provider and model id");
  const endpoint = publicHttpsBaseUrl(baseUrl);
  if (!API_FORMATS.has(apiFormat)) fail("Unsupported Free Claude Code custom-provider API format");
  if (typeof adapter !== "string" || !ADAPTER_PIN.test(adapter) || adapter !== FCC_ADAPTER_PIN) fail("Current worker supports only its independently qualified Free Claude Code adapter version");
  if (!SHA256.test(adapterArtifactSha256 ?? "") || adapterArtifactSha256 !== FCC_ADAPTER_SHA256) fail("Adapter artifact SHA-256 does not match the independently pinned FCC wheel");
  if (billingGuard !== "provider-enforced-no-charge" || paidFallback !== false || zeroChargeVerified !== true) {
    fail("Provider route is not verified zero-charge or has a paid fallback");
  }
  if (termsVerified !== true) fail("Provider terms/data permission are not verified");
  if (observedIdentity !== modelId) fail("Observed upstream model identity does not match the exact model id");
  if (toolCallingQualified !== true) fail("Provider route has not passed tool-calling qualification");
  if (adapterQualified !== true || adapterObservedIdentity !== modelId) fail("Actual adapter qualification or observed identity is missing");
  if (typeof modelFamily !== "string" || !modelFamily.trim()) fail("Model family is required for independent review");
  if (typeof apiKeyRequired !== "boolean") fail("apiKeyRequired must be an explicit boolean");
  return Object.freeze({ ...route, baseUrl: endpoint });
}

function customProviderId(provider, baseUrl) {
  return "custom_" + createHash("sha256").update(provider + "\n" + baseUrl).digest("hex").slice(0, 32);
}

/**
 * Build a Free Claude Code custom-provider definition for any qualified
 * OpenAI-compatible Chat, Responses, or Anthropic Messages endpoint.
 * The credential is included only in the adapter's private environment config.
 */
function validateDevelopmentRoute(routeInput) {
  if (!routeInput || typeof routeInput !== "object" || Array.isArray(routeInput)) fail("Provider route must be an object");
  const { provider, modelId, id, baseUrl, apiFormat, adapter, adapterArtifactSha256, apiKeyRequired } = routeInput;
  if (typeof provider !== "string" || !PROVIDER_ID.test(provider)) fail("Invalid provider identifier");
  if (typeof modelId !== "string" || !MODEL_ID.test(modelId) || modelId.trim() !== modelId) fail("Invalid exact model identifier");
  if (id !== provider + "/" + modelId) fail("Provider route id must bind the exact provider and model id");
  const endpoint = publicHttpsBaseUrl(baseUrl);
  if (!API_FORMATS.has(apiFormat)) fail("Unsupported Free Claude Code custom-provider API format");
  if (adapter !== FCC_ADAPTER_PIN || adapterArtifactSha256 !== FCC_ADAPTER_SHA256) fail("Adapter artifact does not match the pinned FCC version");
  if (apiKeyRequired !== true) fail("Unverified development routes must use an API key");
  return Object.freeze({ ...routeInput, baseUrl: endpoint });
}

export function buildFccCustomProvider(routeInput, apiKey = "", { allowUnverified = false } = {}) {
  const route = allowUnverified ? validateDevelopmentRoute(routeInput) : validateProviderAdapterRoute(routeInput);
  if (route.apiKeyRequired && (typeof apiKey !== "string" || !apiKey.trim())) {
    fail("A provider credential is required for the selected route");
  }
  if (!route.apiKeyRequired && apiKey !== "") fail("A credential was supplied for a no-auth provider route");
  const providerId = customProviderId(route.provider, route.baseUrl);
  const definition = {
    provider_id: providerId,
    display_name: "AI Org " + route.provider,
    base_url: route.baseUrl,
    api_keys: apiKey ? [apiKey] : [],
    api_format: route.apiFormat,
    reasoning_format: "provider_default",
    model_ids: [route.modelId],
  };
  return Object.freeze({
    providerId,
    fccModel: providerId + "/" + route.modelId,
    definition: Object.freeze(definition),
  });
}

/**
 * Produce the exact FCC environment values. Callers must write these to a
 * mode-0600 file in a private directory and must never log or artifact them.
 */
export function buildFccEnvironment(route, apiKey = "", options = {}) {
  const custom = buildFccCustomProvider(route, apiKey, options);
  return Object.freeze({
    FCC_CUSTOM_PROVIDERS: JSON.stringify([custom.definition]),
    MODEL: custom.fccModel,
    PROVIDER_MAX_ATTEMPTS: "1",
    FCC_OPEN_BROWSER: "false",
    ENABLE_WEB_SERVER_TOOLS: "false",
    HTTP_READ_TIMEOUT: "600",
  });
}

/** Public metadata deliberately excludes credentials and adapter config secrets. */
export function safeProviderRouteMetadata(route) {
  const checked = validateProviderAdapterRoute(route);
  return Object.freeze({
    id: checked.id,
    provider: checked.provider,
    modelId: checked.modelId,
    modelFamily: checked.modelFamily,
    adapter: checked.adapter,
    adapterArtifactSha256: checked.adapterArtifactSha256,
    apiFormat: checked.apiFormat,
    baseUrl: checked.baseUrl,
    zeroChargeVerified: checked.zeroChargeVerified,
    toolCallingQualified: checked.toolCallingQualified,
    adapterQualified: checked.adapterQualified,
  });
}
