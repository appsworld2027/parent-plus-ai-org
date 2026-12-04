import test from "node:test";
import assert from "node:assert/strict";
import {
  buildFccCustomProvider,
  buildFccEnvironment,
  safeProviderRouteMetadata,
  validateProviderAdapterRoute,
} from "../scripts/provider-adapter.mjs";

const route = (overrides = {}) => ({
  provider: "future-provider",
  modelId: "vendor/reasoning-model-v9",
  id: "future-provider/vendor/reasoning-model-v9",
  baseUrl: "https://api.future-provider.example/v1",
  apiFormat: "openai_chat",
  adapter: "free-claude-code@6.19.56",
  adapterArtifactSha256: "aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f",
  billingGuard: "provider-enforced-no-charge",
  paidFallback: false,
  zeroChargeVerified: true,
  termsVerified: true,
  observedIdentity: "vendor/reasoning-model-v9",
  toolCallingQualified: true,
  adapterQualified: true,
  adapterObservedIdentity: "vendor/reasoning-model-v9",
  modelFamily: "reasoning-v9",
  apiKeyRequired: true,
  ...overrides,
});

test("provider-neutral adapter accepts arbitrary provider and model identifiers without an allowlist", () => {
  const checked = validateProviderAdapterRoute(route());
  assert.equal(checked.provider, "future-provider");
  assert.equal(checked.id, "future-provider/vendor/reasoning-model-v9");
  assert.equal(validateProviderAdapterRoute(route({
    provider: "deepseek",
    modelId: "deepseek-v4.1-flash-free",
    id: "deepseek/deepseek-v4.1-flash-free",
    observedIdentity: "deepseek-v4.1-flash-free",
    adapterObservedIdentity: "deepseek-v4.1-flash-free",
    modelFamily: "deepseek",
  })).provider, "deepseek");
});

test("FCC custom provider uses a deterministic custom id and preserves exact upstream model", () => {
  const built = buildFccCustomProvider(route(), "test-secret-never-log");
  assert.match(built.providerId, /^custom_[a-f0-9]{32}$/);
  assert.equal(built.definition.model_ids[0], "vendor/reasoning-model-v9");
  assert.equal(built.definition.base_url, "https://api.future-provider.example/v1");
  assert.deepEqual(built.definition.api_keys, ["test-secret-never-log"]);
  assert.equal(built.fccModel, built.providerId + "/vendor/reasoning-model-v9");
  assert.equal(buildFccCustomProvider(route(), "another-key").providerId, built.providerId);
});

test("FCC environment disables adapter-level provider retries and browser/web tools", () => {
  const env = buildFccEnvironment(route(), "test-secret");
  assert.equal(env.MODEL, "custom_" + env.FCC_CUSTOM_PROVIDERS.match(/custom_([a-f0-9]{32})/)[1] + "/vendor/reasoning-model-v9");
  assert.equal(env.PROVIDER_MAX_ATTEMPTS, "1");
  assert.equal(env.FCC_OPEN_BROWSER, "false");
  assert.equal(env.ENABLE_WEB_SERVER_TOOLS, "false");
  assert.equal(env.HTTP_READ_TIMEOUT, "600");
  const parsed = JSON.parse(env.FCC_CUSTOM_PROVIDERS);
  assert.equal(parsed[0].api_format, "openai_chat");
});

test("custom provider supports all API formats supported by FCC", () => {
  for (const apiFormat of ["openai_chat", "openai_responses", "anthropic_messages"]) {
    assert.equal(buildFccCustomProvider(route({ apiFormat }), "key").definition.api_format, apiFormat);
  }
});

test("pre-launch development can configure an exact public endpoint without an eligibility receipt", () => {
  const unverified = { ...route(), billingGuard: "unknown", zeroChargeVerified: false, termsVerified: false,
    observedIdentity: "unknown", toolCallingQualified: false, adapterQualified: false, adapterObservedIdentity: "unknown" };
  const built = buildFccCustomProvider(unverified, "test-secret", { allowUnverified: true });
  assert.equal(built.definition.model_ids[0], unverified.modelId);
  assert.equal(built.definition.api_keys[0], "test-secret");
  assert.throws(() => buildFccCustomProvider({ ...unverified, baseUrl: "http://localhost" }, "test-secret", { allowUnverified: true }), /baseUrl/);
});

test("no-auth providers do not require or accept credentials", () => {
  const noAuth = route({ apiKeyRequired: false });
  assert.deepEqual(buildFccCustomProvider(noAuth).definition.api_keys, []);
  assert.throws(() => buildFccCustomProvider(noAuth, "unexpected-key"), /no-auth/);
  assert.throws(() => buildFccCustomProvider(route(), ""), /credential is required/);
});

test("paid, unverified, mismatched or unqualified routes are rejected before adapter config", () => {
  for (const bad of [
    route({ paidFallback: true }),
    route({ zeroChargeVerified: false }),
    route({ billingGuard: "free-label-only" }),
    route({ termsVerified: false }),
    route({ observedIdentity: "different-model" }),
    route({ toolCallingQualified: false }),
    route({ adapterQualified: false }),
    route({ adapterObservedIdentity: "different-model" }),
    route({ adapter: "free-claude-code@latest" }),
    route({ adapterArtifactSha256: "not-a-sha" }),
  ]) assert.throws(() => buildFccCustomProvider(bad, "key"));
});

test("adapter refuses unsafe endpoints and malformed route identity", () => {
  for (const baseUrl of [
    "http://api.example.com/v1",
    "https://localhost/v1",
    "https://127.0.0.1/v1",
    "https://10.0.0.1/v1",
    "https://service.local/v1",
    "https://user:pass@api.example.com/v1",
    "https://api.example.com/v1?token=x",
  ]) assert.throws(() => validateProviderAdapterRoute(route({ baseUrl })), /baseUrl/);
  assert.throws(() => validateProviderAdapterRoute(route({ id: "other/model" })), /bind the exact/);
  assert.throws(() => validateProviderAdapterRoute(route({ apiFormat: "gemini-native" })), /API format/);
});

test("safe route metadata never contains credentials or FCC private provider config", () => {
  const metadata = safeProviderRouteMetadata(route());
  assert.equal(Object.hasOwn(metadata, "apiKey"), false);
  assert.equal(Object.hasOwn(metadata, "api_keys"), false);
  assert.equal(Object.hasOwn(metadata, "FCC_CUSTOM_PROVIDERS"), false);
  assert.equal(metadata.provider, "future-provider");
});
