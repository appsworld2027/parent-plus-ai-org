import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createExecutionAdapter } from "../scripts/execution-adapter.mjs";
import { exactOnePost } from "../scripts/qualification-single-post.mjs";

const route = {
  id: "openrouter/nvidia/nemotron-3.5-super-vl:free", engine: "free", provider: "openrouter",
  modelId: "nvidia/nemotron-3.5-super-vl:free", modelFamily: "nemotron",
  baseUrl: "https://openrouter.ai/api/v1", apiFormat: "openai_chat", billingMode: "free-zero-charge",
  billingGuard: "provider-enforced-no-charge", paidFallback: false, zeroChargeVerified: true,
  termsVerified: true, dataClass: "public-source-and-synthetic-only", privateOrCustomerData: false,
  apiKeyRequired: true, available: true
};
const target = route.baseUrl + "/chat/completions";
const good = { id: "fixture-receipt", model: route.modelId,
  choices: [{ finish_reason: "stop", message: { content: "fixture data" } }] };
const invoke = fetchImpl => createExecutionAdapter({ fetchImpl, maxTransientRetries: 0 }).invoke({ route,
  apiKey: "offline-fixture-only", messages: [{ role: "user", content: "synthetic fixture" }], tools: [] });
const noCharge = { allow_fallbacks: false, max_price: { prompt: 0, completion: 0, request: 0 } };
const init = (b = {}) => ({ method: "POST", redirect: "error",
  body: JSON.stringify({ model: route.modelId, provider: noCharge, ...b }) });

test("verified wire model and exact response digest; a second request cannot leave", async () => {
  let calls = 0;
  const bytes = JSON.stringify(good);
  const gate = exactOnePost(route, async () => { calls++; return new Response(bytes); });
  assert.equal((await invoke(gate.fetch)).observedModel, route.modelId);
  assert.deepEqual(gate.evidence(), { provider: route.provider, modelId: route.modelId,
    providerRequestId: good.id, rawResponseSha256: createHash("sha256").update(bytes).digest("hex") });
  await assert.rejects(invoke(gate.fetch), /No fallback, retries/);
  assert.equal(calls, 1);
});

for (const [name, wire] of [
  ["missing model", { ...good, model: undefined }],
  ["unknown model", { ...good, model: "different" }],
  ["tool calls", { ...good, choices: [{ finish_reason: "stop", message: { content: "fixture data", tool_calls: [{}] } }] }],
  ["unfinished reply", { ...good, choices: [{ finish_reason: "length", message: { content: "cut" } }] }],
]) {
  test("refuses " + name + " instead of synthesizing evidence", async () => {
    const gate = exactOnePost(route, async () => new Response(JSON.stringify(wire)));
    await assert.rejects(invoke(gate.fetch), /identity or terminal/);
    assert.equal(gate.evidence(), null);
  });
}

test("wrong endpoint, model, tools, and absent pricing clamp never send", async () => {
  let calls = 0;
  const request = async () => { calls++; return new Response(JSON.stringify(good)); };
  assert.throws(() => exactOnePost(route), /Explicit transport/);
  assert.throws(() => exactOnePost({ ...route, paidFallback: true }, request), /billing/);
  const gate = exactOnePost(route, request);
  await assert.rejects(gate.fetch("https://unrelated.example/chat/completions", init()), /alternate endpoint/);
  await assert.rejects(gate.fetch(target, init({ model: "paid-model" })), /Unapproved model/);
  await assert.rejects(gate.fetch(target, init({ tools: [{}] })), /Unapproved model/);
  await assert.rejects(gate.fetch(target, init({ provider: { allow_fallbacks: true } })), /no-charge/);
  assert.equal(calls, 0);
  assert.equal(gate.evidence(), null);
});

test("oversized response does not produce evidence", async () => {
  const gate = exactOnePost(route, async () => new Response("x".repeat(1024 * 1024 + 1)));
  await assert.rejects(gate.fetch(target, init()), /response too large/);
  assert.equal(gate.evidence(), null);
});

test("provider errors discard large bodies and headers before the adapter sees them", async () => {
  let calls = 0;
  let cancelled = 0;
  const gate = exactOnePost(route, async () => {
    calls++;
    const errorBody = new ReadableStream({
      start(controller) { controller.enqueue(new Uint8Array(1024 * 1024 + 1)); },
      cancel() { cancelled++; }
    });
    return new Response(errorBody, { status: 429, headers: { "x-private": "never-forward" } });
  });
  const visible = await gate.fetch(target, init());
  assert.equal(visible.status, 429);
  assert.equal(await visible.text(), "Qualification provider returned HTTP 429");
  assert.equal(visible.headers.has("x-private"), false);
  assert.equal(cancelled, 1);
  assert.equal(gate.evidence(), null);
  await assert.rejects(gate.fetch(target, init()), /No fallback, retries/);
  assert.equal(calls, 1);
});
