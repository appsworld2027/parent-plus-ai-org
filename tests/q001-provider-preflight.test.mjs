import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createQ001SigningProof, deriveQ001ControllerKey, verifyQ001SigningProof } from "../scripts/q001-signing.mjs";
import { verifyQ001ProviderPreflight } from "../scripts/q001-provider-preflight.mjs";

const rootKey = "synthetic-test-signing-root-key-never-use-live";
const signingBinding = { runId: "123456789", sourceSha: "a".repeat(40), attempt: 1 };
function eligibility() {
  const registry = JSON.parse(readFileSync(new URL("../governance/PILOT_PROVIDER_REGISTRY.json", import.meta.url), "utf8"));
  for (const provider of registry.providers) {
    provider.verifiedAt = new Date(Date.now() - 60_000).toISOString();
    provider.expiresAt = new Date(Date.now() + 60_000).toISOString();
  }
  return registry;
}

function catalogFetch({ openrouterPrice = "0", groqStatus = 200, groqModel = "qwen/qwen3.8-27b", openrouterKeyStatus = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "error");
    if (url === "https://openrouter.ai/api/v1/models") {
      assert.equal(new Headers(init.headers).has("authorization"), false);
      return new Response(JSON.stringify({ data: [{
        id: "nvidia/nemotron-3.5-super-vl:free",
        pricing: { prompt: openrouterPrice, completion: "0" },
        supported_parameters: ["tools", "tool_choice"],
      }] }));
    }
    if (url === "https://openrouter.ai/api/v1/key") {
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer dedicated-openrouter-test-key");
      return new Response(JSON.stringify({ data: { label: "synthetic-test" } }), { status: openrouterKeyStatus });
    }
    assert.equal(url, "https://api.groq.com/openai/v1/models");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer dedicated-groq-test-key");
    return new Response(JSON.stringify({ data: [{ id: groqModel }] }), { status: groqStatus });
  };
  return { calls, fetchImpl };
}

const common = () => ({ ownerEligibilityRaw: JSON.stringify(eligibility()), controllerRootKey: rootKey });

test("Q-001 derives a domain-separated controller key and proves per-run parity without disclosing it", () => {
  const derived = deriveQ001ControllerKey(rootKey);
  assert.equal(derived.length, 32);
  assert.notDeepEqual(derived, Buffer.from(rootKey));
  const proof = createQ001SigningProof(rootKey, signingBinding);
  assert.equal(proof.length, 64);
  assert.equal(verifyQ001SigningProof(rootKey, proof, signingBinding), true);
  assert.equal(verifyQ001SigningProof(rootKey + "-different", proof, signingBinding), false);
  assert.equal(verifyQ001SigningProof(rootKey, proof, { ...signingBinding, runId: "123456790" }), false);
  assert.throws(() => deriveQ001ControllerKey("too-short"), /at least 32 bytes/);
  assert.throws(() => createQ001SigningProof(rootKey, { ...signingBinding, attempt: 2 }), /context is invalid/);
});

test("builder preflight checks the exact free model and authenticates OpenRouter without inference", async () => {
  const { calls, fetchImpl } = catalogFetch();
  const result = await verifyQ001ProviderPreflight({ ...common(), mode: "builder",
    openRouterApiKey: "dedicated-openrouter-test-key", signingBinding, fetchImpl });
  assert.deepEqual(calls.map(call => call.url), ["https://openrouter.ai/api/v1/models", "https://openrouter.ai/api/v1/key"]);
  assert.equal(result.builder.currentZeroPriceCatalog, true);
  assert.equal(result.builder.toolCallingListed, true);
  assert.equal(result.builder.credentialAvailable, true);
  assert.equal(verifyQ001SigningProof(rootKey, result.signingProof, signingBinding), true);
  assert.equal(JSON.stringify(result).includes("dedicated-openrouter-test-key"), false);
});

test("reviewer preflight checks its dedicated Groq credential and signing-key parity without inference", async () => {
  const { calls, fetchImpl } = catalogFetch();
  const result = await verifyQ001ProviderPreflight({ ...common(), mode: "reviewer",
    groqApiKey: "dedicated-groq-test-key", builderSigningProof: createQ001SigningProof(rootKey, signingBinding), signingBinding, fetchImpl });
  assert.deepEqual(calls.map(call => call.url), ["https://api.groq.com/openai/v1/models"]);
  assert.equal(result.reviewer.availableForCredential, true);
  assert.equal(result.reviewer.billing, "UNKNOWN");
  assert.equal(result.signingKeyParityVerified, true);
});

test("missing or short credentials and signing roots stop before network access", async () => {
  const { calls, fetchImpl } = catalogFetch();
  await assert.rejects(verifyQ001ProviderPreflight({ ...common(), mode: "builder", openRouterApiKey: "", fetchImpl }), /builder credential is missing/);
  await assert.rejects(verifyQ001ProviderPreflight({ ...common(), mode: "reviewer", groqApiKey: "", fetchImpl }), /reviewer credential is missing/);
  await assert.rejects(verifyQ001ProviderPreflight({ ...common(), mode: "builder", openRouterApiKey: "key", controllerRootKey: "short", fetchImpl }), /at least 32 bytes/);
  const expired = eligibility();
  expired.providers[0].expiresAt = new Date(Date.now() - 1).toISOString();
  await assert.rejects(verifyQ001ProviderPreflight({ ...common(), ownerEligibilityRaw: JSON.stringify(expired), mode: "reviewer",
    groqApiKey: "dedicated-groq-test-key", builderSigningProof: createQ001SigningProof(rootKey, signingBinding), signingBinding, fetchImpl }), /Expired/);
  assert.equal(calls.length, 0);
});

test("builder rejects paid catalogue prices and invalid OpenRouter credentials", async () => {
  const priced = catalogFetch({ openrouterPrice: "0.01" });
  await assert.rejects(verifyQ001ProviderPreflight({ ...common(), mode: "builder",
    openRouterApiKey: "dedicated-openrouter-test-key", fetchImpl: priced.fetchImpl }), /zero-price/);
  assert.equal(priced.calls.length, 1);
  const unauthorized = catalogFetch({ openrouterKeyStatus: 401 });
  await assert.rejects(verifyQ001ProviderPreflight({ ...common(), mode: "builder",
    openRouterApiKey: "dedicated-openrouter-test-key", fetchImpl: unauthorized.fetchImpl }), /credential could not be verified/);
});

test("reviewer rejects mismatched signing roots, paid routes, unauthorized keys, and wrong model identity", async () => {
  const mismatch = catalogFetch();
  await assert.rejects(verifyQ001ProviderPreflight({ ...common(), mode: "reviewer", groqApiKey: "dedicated-groq-test-key",
    builderSigningProof: createQ001SigningProof(rootKey + "-different", signingBinding), signingBinding, fetchImpl: mismatch.fetchImpl }), /signing keys do not match/);
  assert.equal(mismatch.calls.length, 0);
  const unauthorized = catalogFetch({ groqStatus: 401 });
  await assert.rejects(verifyQ001ProviderPreflight({ ...common(), mode: "reviewer", groqApiKey: "dedicated-groq-test-key",
    builderSigningProof: createQ001SigningProof(rootKey, signingBinding), signingBinding, fetchImpl: unauthorized.fetchImpl }), /availability could not be verified/);
  const wrong = catalogFetch({ groqModel: "qwen/other-model" });
  await assert.rejects(verifyQ001ProviderPreflight({ ...common(), mode: "reviewer", groqApiKey: "dedicated-groq-test-key",
    builderSigningProof: createQ001SigningProof(rootKey, signingBinding), signingBinding, fetchImpl: wrong.fetchImpl }), /not uniquely available/);
});
