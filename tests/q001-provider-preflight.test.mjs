import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { verifyQ001ProviderPreflight } from "../scripts/q001-provider-preflight.mjs";

function eligibility() {
  const registry = JSON.parse(readFileSync(new URL("../governance/PILOT_PROVIDER_REGISTRY.json", import.meta.url), "utf8"));
  for (const provider of registry.providers) {
    provider.verifiedAt = new Date(Date.now() - 60_000).toISOString();
    provider.expiresAt = new Date(Date.now() + 60_000).toISOString();
  }
  return registry;
}

function catalogFetch({ openrouterPrice = "0", groqStatus = 200, groqModel = "qwen/qwen3.8-27b" } = {}) {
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
    assert.equal(url, "https://api.groq.com/openai/v1/models");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer dedicated-test-key");
    return new Response(JSON.stringify({ data: [{ id: groqModel }] }), { status: groqStatus });
  };
  return { calls, fetchImpl };
}

test("preflight verifies exact no-charge OpenRouter catalogue and Groq credential-scoped model availability", async () => {
  const { calls, fetchImpl } = catalogFetch();
  const result = await verifyQ001ProviderPreflight({ ownerEligibilityRaw: JSON.stringify(eligibility()),
    groqApiKey: "dedicated-test-key", fetchImpl });
  assert.equal(calls.length, 2);
  assert.equal(result.builder.currentZeroPriceCatalog, true);
  assert.equal(result.reviewer.availableForCredential, true);
  assert.equal(result.reviewer.billing, "UNKNOWN");
});

test("missing reviewer credential and expired eligibility stop before network access", async () => {
  const { calls, fetchImpl } = catalogFetch();
  await assert.rejects(verifyQ001ProviderPreflight({ ownerEligibilityRaw: JSON.stringify(eligibility()), groqApiKey: "", fetchImpl }), /credential is missing/);
  const expired = eligibility();
  expired.providers[0].expiresAt = new Date(Date.now() - 1).toISOString();
  await assert.rejects(verifyQ001ProviderPreflight({ ownerEligibilityRaw: JSON.stringify(expired), groqApiKey: "dedicated-test-key", fetchImpl }), /Expired/);
  assert.equal(calls.length, 0);
});

test("paid or priced routes and a missing exact upstream model fail closed", async () => {
  const { calls, fetchImpl } = catalogFetch({ openrouterPrice: "0.01" });
  await assert.rejects(verifyQ001ProviderPreflight({ ownerEligibilityRaw: JSON.stringify(eligibility()), groqApiKey: "dedicated-test-key", fetchImpl }), /zero-price/);
  assert.equal(calls.length, 1);
  const wrong = catalogFetch({ groqModel: "qwen/other-model" });
  await assert.rejects(verifyQ001ProviderPreflight({ ownerEligibilityRaw: JSON.stringify(eligibility()), groqApiKey: "dedicated-test-key", fetchImpl: wrong.fetchImpl }), /not uniquely available/);
});

test("Groq authorization and availability failures are sanitized and block before builder inference", async () => {
  const { calls, fetchImpl } = catalogFetch({ groqStatus: 401 });
  await assert.rejects(verifyQ001ProviderPreflight({ ownerEligibilityRaw: JSON.stringify(eligibility()), groqApiKey: "dedicated-test-key", fetchImpl }), /availability could not be verified/);
  assert.equal(calls.length, 2);
});
