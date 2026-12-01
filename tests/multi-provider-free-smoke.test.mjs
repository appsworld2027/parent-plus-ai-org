import test from "node:test";
import assert from "node:assert/strict";
import {
  PROVIDERS,
  selectCatalogModels,
  verifyToolResponse,
  runProviderSmoke,
} from "../scripts/free-provider-smoke.mjs";

const catalog = {
  data: [
    { id: "google/gemma-4-31b-it:free", pricing: { prompt: "0", completion: "0" }, supported_parameters: ["tools", "tool_choice"] },
    { id: "baidu/ernie-5.5-flash-preview:free", pricing: { prompt: 0, completion: 0 }, supported_parameters: ["tools", "tool_choice"] },
    { id: "anthropic/claude-opus-4", pricing: { prompt: "0", completion: "0" }, supported_parameters: ["tools", "tool_choice"] },
    { id: "google/gemma-4-31b-it:free", pricing: { prompt: "0.000001", completion: "0" }, supported_parameters: ["tools", "tool_choice"] },
    { id: "z-ai/glm-5:free", pricing: { prompt: "0", completion: "0" }, supported_parameters: ["chat"] },
  ],
};

function toolResponse(model, args = { ready: true, note: "SYNTHETIC_OK" }) {
  return JSON.stringify({
    id: "chatcmpl-synthetic",
    model,
    choices: [{
      index: 0,
      finish_reason: "tool_calls",
      message: {
        role: "assistant",
        content: null,
        tool_calls: [{
          id: "call-synthetic",
          type: "function",
          function: { name: "report_ready", arguments: JSON.stringify(args) },
        }],
      },
    }],
    usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 },
  });
}

test("provider registry uses exact pinned endpoints and no dynamic free routers", () => {
  assert.equal(PROVIDERS.kilo.baseURL, "https://ai-gateway.kilo.ai/api/v1");
  assert.equal(PROVIDERS.openrouter.baseURL, "https://openrouter.ai/api/v1");
  assert.equal(PROVIDERS.nvidia.baseURL, "https://integrate.api.nvidia.com/v1");
  assert.ok(PROVIDERS.kilo.models.every(id => id.endsWith(":free")));
  assert.ok(PROVIDERS.openrouter.models.every(id => id.endsWith(":free")));
  assert.ok(!PROVIDERS.kilo.models.some(id => /auto|free$/i.test(id)));
  assert.ok(!PROVIDERS.openrouter.models.includes("openrouter/free"));
  assert.equal(PROVIDERS.kilo.authEnv, "");
  assert.equal(PROVIDERS.nvidia.authEnv, "NVIDIA_API_KEY");
  assert.equal(PROVIDERS.openrouter.authEnv, "OPENROUTER_API_KEY");
});

test("catalog selection admits only exact allowlisted :free models with zero input and output price and tool support", () => {
  const selected = selectCatalogModels("kilo", catalog);
  assert.deepEqual(selected.map(item => item.id), [
    "google/gemma-4-31b-it:free",
    "baidu/ernie-5.5-flash-preview:free",
  ]);
  const openrouter = selectCatalogModels("openrouter", catalog);
  assert.deepEqual(openrouter.map(item => item.id), [
    "google/gemma-4-31b-it:free",
    "baidu/ernie-5.5-flash-preview:free",
  ]);
  assert.throws(() => selectCatalogModels("nvidia", catalog), /does not use a catalog-price gate/);
});

test("tool-call proof requires exact model identity, exact tool name/arguments and token usage", () => {
  const model = "google/gemma-4-31b-it:free";
  assert.equal(verifyToolResponse(200, toolResponse(model), model), true);
  assert.equal(verifyToolResponse(429, toolResponse(model), model), false);
  assert.equal(verifyToolResponse(200, toolResponse("other/model"), model), false);
  assert.equal(verifyToolResponse(200, toolResponse(model, { ready: true, note: "WRONG" }), model), false);
  assert.equal(verifyToolResponse(200, toolResponse(model, { ready: true, note: "SYNTHETIC_OK", extra: true }), model), false);
  const noUsage = JSON.parse(toolResponse(model)); delete noUsage.usage;
  assert.equal(verifyToolResponse(200, JSON.stringify(noUsage), model), false);
  assert.equal(verifyToolResponse(200, "not json", model), false);
});

test("Kilo smoke makes only exact zero-price requests and sends no credential", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith("/models")) return new Response(JSON.stringify(catalog), { status: 200 });
    const payload = JSON.parse(init.body);
    return new Response(toolResponse(payload.model), { status: 200 });
  };
  const report = await runProviderSmoke({ provider: "kilo", fetchImpl, sourceSha: "a".repeat(40) });
  assert.equal(report.allPassed, true);
  assert.equal(report.results.length, 2);
  assert.equal(report.adapterQualification, false);
  assert.equal(report.roleAdmission, false);
  assert.equal(calls.length, 3);
  assert.ok(calls.every(call => !Object.hasOwn(call.init.headers, "Authorization")));
  assert.ok(calls.slice(1).every(call => JSON.parse(call.init.body).model.endsWith(":free")));
});

test("OpenRouter and NVIDIA fail before network access when their dedicated key is absent", async () => {
  let called = false;
  const fetchImpl = async () => { called = true; throw new Error("must not call"); };
  await assert.rejects(runProviderSmoke({ provider: "openrouter", apiKey: "", fetchImpl }), /Missing required credential/);
  await assert.rejects(runProviderSmoke({ provider: "nvidia", apiKey: "", fetchImpl }), /Missing required credential/);
  assert.equal(called, false);
});

test("NVIDIA uses only the pinned Nemotron 3.5 Lightning free endpoint and exact tool evidence", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const payload = JSON.parse(init.body);
    return new Response(toolResponse(payload.model), { status: 200 });
  };
  const report = await runProviderSmoke({ provider: "nvidia", apiKey: "test-only-not-a-real-key", fetchImpl });
  assert.equal(report.allPassed, true);
  assert.equal(report.results[0].requestedModel, "nvidia/nemotron-3.5-lightning-30b-a3b");
  assert.equal(report.results[0].zeroPriceVerified, false);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://integrate.api.nvidia.com/v1/chat/completions");
  assert.equal(calls[0].init.headers.Authorization, "Bearer test-only-not-a-real-key");
});
