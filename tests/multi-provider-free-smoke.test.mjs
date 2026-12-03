import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseDocument } from "yaml";
import { discoverCatalogCandidates, fetchFreeCatalogCandidates, inspectExactFreeCatalogModel } from "../scripts/free-model-catalog.mjs";
import {
  PROVIDERS,
  selectCatalogModels,
  verifyToolResponse,
  inspectToolResponse,
  runProviderSmoke,
} from "../scripts/free-provider-smoke.mjs";

const catalog = {
  data: [
    { id: "nvidia/nemotron-3.5-super-vl:free", pricing: { prompt: "0", completion: "0" }, supported_parameters: ["tools", "tool_choice"] },
    { id: "recursive/flint-v1.0:free", name:"Recursive: Flint (free)", context_length:262144, top_provider:{max_completion_tokens:235929}, pricing:{prompt:"0",completion:"0"}, supported_parameters:["tools","tool_choice"] },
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
  assert.deepEqual(PROVIDERS.kilo.models, []);
  assert.deepEqual(PROVIDERS.openrouter.models, []);
  assert.equal(PROVIDERS.kilo.anonymousFreeOnly, true);
  assert.ok(!PROVIDERS.openrouter.models.includes("openrouter/free"));
  assert.equal(PROVIDERS.kilo.authEnv, "");
  assert.equal(PROVIDERS.nvidia.authEnv, "NVIDIA_API_KEY");
  assert.equal(PROVIDERS.openrouter.authEnv, "OPENROUTER_API_KEY");
});

test("catalog selection admits one exact caller-selected :free model only when live price and tool capabilities qualify", () => {
  const flint = "recursive/flint-v1.0:free";
  const selected = selectCatalogModels("kilo", catalog, [flint]);
  assert.equal(selected[0].id, flint);
  assert.equal(selected[0].pricing.prompt, "0");
  assert.equal(selected[0].toolsListed, true);
  assert.equal(selected[0].contextLength, 262144);
  assert.equal(selected[0].maxCompletionTokens, 235929);
  const openrouter = selectCatalogModels("openrouter", catalog, ["baidu/ernie-5.5-flash-preview:free"]);
  assert.deepEqual(openrouter.map(item => item.id), ["baidu/ernie-5.5-flash-preview:free"]);
  assert.throws(()=>selectCatalogModels("openrouter",catalog,["google/gemma-4-31b-it:free"]),/duplicated/);
  assert.throws(() => selectCatalogModels("kilo", catalog, ["anthropic/claude-opus-4"]), /explicit.*:free/);
  assert.throws(() => selectCatalogModels("kilo", catalog, ["z-ai/glm-5:free"]), /tool calling/);
  assert.throws(() => selectCatalogModels("kilo", catalog, ["not-in-catalog/model:free"]), /absent/);
  assert.throws(() => selectCatalogModels("kilo", catalog, ["recursive/flint-v1.0"]), /explicit.*:free/);
  assert.throws(() => selectCatalogModels("kilo", catalog, ["recursive/flint-v1.0:free","nvidia/nemotron-3.5-super-vl:free"]), /exactly one/);
  assert.throws(() => selectCatalogModels("nvidia", catalog, ["nvidia/nemotron-3.5-super-vl:free"]), /does not use a catalog-price gate/);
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
  const flint = "recursive/flint-v1.0:free";
  const report = await runProviderSmoke({ provider: "kilo", modelIds:[flint], fetchImpl, sourceSha: "a".repeat(40) });
  assert.equal(report.allPassed, true);
  assert.equal(report.results.length, 1);
  assert.equal(report.results[0].requestedModel, flint);
  assert.equal(report.results[0].toolSupportVerified, true);
  assert.equal(report.results[0].catalogContextLength, 262144);
  assert.equal(report.adapterQualification, false);
  assert.equal(report.roleAdmission, false);
  assert.equal(calls.length, 2);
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

test("manual smoke workflow is owner-only, main-only, read-only and credential-isolated by provider", () => {
  const raw = readFileSync(new URL("../.github/workflows/multi-provider-smoke.yml", import.meta.url), "utf8");
  const workflow = parseDocument(raw).toJS();
  assert.deepEqual(workflow.permissions, { contents: "read" });
  assert.deepEqual(workflow.on.workflow_dispatch.inputs.provider.options, ["kilo", "nvidia", "openrouter"]);
  assert.equal(workflow.on.workflow_dispatch.inputs.model_id.default, "recursive/flint-v1.0:free");
  assert.equal(workflow.on.workflow_dispatch.inputs.model_id.type, "string");
  assert.equal(workflow.on.schedule, undefined);
  assert.match(raw, /github\.repository == 'appsworld2027\/parent-plus-ai-org'/);
  assert.match(raw, /github\.ref == 'refs\/heads\/main'/);
  assert.match(raw, /github\.actor == github\.repository_owner/);
  assert.match(raw, /github\.triggering_actor == github\.repository_owner/);
  assert.doesNotMatch(raw, /GROQ_API_KEY|ANTHROPIC_API_KEY|OPENAI_API_KEY/);
  const kilo = workflow.jobs.kilo.steps.find(step => step.name === "Run anonymous exact :free Kilo tool-call probes");
  const nvidia = workflow.jobs.nvidia.steps.find(step => step.name === "Run synthetic NVIDIA Nemotron tool-call probe");
  const openrouter = workflow.jobs.openrouter.steps.find(step => step.name === "Run exact zero-price OpenRouter tool-call probes");
  assert.equal(kilo.env.NVIDIA_API_KEY, undefined);
  assert.equal(kilo.env.OPENROUTER_API_KEY, undefined);
  assert.equal(kilo.env.PROVIDER, "kilo");
  assert.equal(kilo.env.MODEL_ID, "${{ inputs.model_id }}");
  assert.equal(nvidia.env.NVIDIA_API_KEY, "${{ secrets.NVIDIA_NIM_API_KEY }}");
  assert.equal(openrouter.env.OPENROUTER_API_KEY, "${{ secrets.OPEN_ROUTER_KEY }}");
});

test("large provider catalogues are accepted within the 10 MiB cap and still filter exact free models", async () => {
  const largeCatalog = {
    data: [
      { id: "nvidia/nemotron-3.5-super-vl:free", pricing: { prompt: "0", completion: "0" }, supported_parameters:["tools","tool_choice"], description: "x".repeat(300000) },
      { id: "baidu/ernie-5.5-flash-preview:free", pricing: { prompt: "0", completion: "0" } },
    ],
  };
  const fetchImpl = async (url, init) => {
    if (url.endsWith("/models")) return new Response(JSON.stringify(largeCatalog), { status: 200 });
    const payload = JSON.parse(init.body);
    return new Response(toolResponse(payload.model), { status: 200 });
  };
  const report = await runProviderSmoke({ provider: "kilo", modelIds:["nvidia/nemotron-3.5-super-vl:free"], fetchImpl });
  assert.equal(report.allPassed, true);
  assert.equal(report.results.length, 1);
});

test("tool-call diagnostics expose only safe structural failure details", () => {
  const model = "google/gemma-4-31b-it:free";
  const noCall = JSON.stringify({
    model,
    choices: [{ finish_reason: "stop", message: { role: "assistant", content: "synthetic text only" } }],
    usage: { prompt_tokens: 2, completion_tokens: 2, total_tokens: 4 },
  });
  const result = inspectToolResponse(200, noCall, model);
  assert.equal(result.passed, false);
  assert.equal(result.reason, "required_tool_call_not_emitted");
  assert.equal(result.finishReason, "stop");
  assert.equal(result.toolCallCount, 0);
  assert.equal(Object.hasOwn(result, "raw"), false);
  assert.equal(Object.hasOwn(result, "content"), false);
});

test("FCC adapter workflow scopes the OpenRouter credential to its owner-only live probe", () => {
  const raw = readFileSync(new URL("../.github/workflows/kilo-fcc-smoke.yml", import.meta.url), "utf8");
  const workflow = parseDocument(raw).toJS();
  assert.deepEqual(workflow.permissions, { contents: "read" });
  assert.equal(workflow.on.workflow_dispatch.inputs.model.type, "string");
  assert.equal(workflow.on.workflow_dispatch.inputs.model.default, "recursive/flint-v1.0:free");
  assert.equal(workflow.on.workflow_dispatch.inputs.model.options, undefined);
  assert.equal(workflow.on.schedule, undefined);
  assert.match(raw, /github\.repository == 'appsworld2027\/parent-plus-ai-org'/);
  assert.match(raw, /github\.ref == 'refs\/heads\/main'/);
  assert.match(raw, /github\.actor == github\.repository_owner/);
  assert.match(raw, /github\.triggering_actor == github\.repository_owner/);
  assert.deepEqual(workflow.on.workflow_dispatch.inputs.provider.options, ["kilo", "openrouter"]);
  assert.equal(workflow.on.workflow_dispatch.inputs.provider.default, "kilo");
  const [, offline, live] = workflow.jobs["controlled-adapter"].steps;
  assert.equal(Object.hasOwn(offline.env, "OPEN_ROUTER_KEY"), false);
  assert.match(live.env.OPEN_ROUTER_KEY, /inputs.provider == 'openrouter' && secrets.OPEN_ROUTER_KEY/);
  assert.match(live.run, /actual "\$FREE_PROVIDER" "\$FREE_MODEL"/);
});


test("Kilo smoke can qualify one exact builder model without invoking a rate-limited reviewer model", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith("/models")) return new Response(JSON.stringify(catalog), { status: 200 });
    const payload = JSON.parse(init.body);
    return new Response(toolResponse(payload.model), { status: 200 });
  };
  const builder = "nvidia/nemotron-3.5-super-vl:free";
  const report = await runProviderSmoke({ provider: "kilo", modelIds: [builder], fetchImpl });
  assert.equal(report.allPassed, true);
  assert.deepEqual(report.results.map(x => x.requestedModel), [builder]);
  const modelCalls = calls.filter(call => call.url.endsWith("/chat/completions"));
  assert.equal(modelCalls.length, 1);
  assert.equal(JSON.parse(modelCalls[0].init.body).model, builder);
});

test("Kilo 429 responses preserve only numeric Retry-After capacity metadata", async () => {
  const fetchImpl = async (url, init) => {
    if (url.endsWith("/models")) return new Response(JSON.stringify(catalog), { status: 200 });
    return new Response(JSON.stringify({ error: "rate limited" }), {
      status: 429,
      headers: { "retry-after": "23" },
    });
  };
  const report = await runProviderSmoke({
    provider: "kilo",
    modelIds: ["baidu/ernie-5.5-flash-preview:free"],
    fetchImpl,
  });
  assert.equal(report.allPassed, false);
  assert.equal(report.results.length, 1);
  assert.equal(report.results[0].httpStatus, 429);
  assert.equal(report.results[0].retryAfterSeconds, 23);
  assert.equal(report.results[0].diagnostic.reason, "http_status");
  assert.equal(Object.hasOwn(report.results[0], "raw"), false);
});
test("catalog price evidence rejects coerced zero, nonzero ancillary fees, duplicate IDs and invalid tool declarations", () => {
  const model = "nvidia/nemotron-3.5-super-vl:free";
  const good = {id:model,pricing:{prompt:0,completion:"0.000",request:"0",internal_reasoning:0},supported_parameters:["tools","tool_choice"]};
  assert.ok(inspectExactFreeCatalogModel({data:[good]},model));
  for (const badPrice of [null,""," ","0e0",false,[],{},-1,"0.00001"]) {
    for (const key of ["prompt","completion","request","internal_reasoning","input_cache_read","input_cache_write"]) {
      const wrong = {...good,pricing:{...good.pricing,[key]:badPrice}};
      assert.equal(inspectExactFreeCatalogModel({data:[wrong]},model),null,`${key} unexpectedly accepted ${JSON.stringify(badPrice)}`);
    }
  }
  assert.equal(inspectExactFreeCatalogModel({data:[good,good]},model),null);
  assert.equal(inspectExactFreeCatalogModel({data:[good,{...good,pricing:{prompt:"1",completion:"0"}}]},model),null);
  for (const params of [null,"tools",{},["tools"],["tool_choice"]]) {
    assert.equal(inspectExactFreeCatalogModel({data:[{...good,supported_parameters:params}]},model),null);
  }
  const {supported_parameters,...unknownTools} = good;
  assert.equal(inspectExactFreeCatalogModel({data:[unknownTools]},model).toolsListed,null);
});

test("read-only discovery lists new exact zero-price candidates without promoting or dispatching them", async () => {
  const future = {id:"example/new-free-model:free",pricing:{prompt:"0",completion:"0"},supported_parameters:["tools","tool_choice"]};
  const dynamic = {...future,id:"openrouter/free"};
  const priced = {...future,id:"example/charged-model:free",pricing:{prompt:0,completion:0,request:"0.05"}};
  const ambiguous = {...future,id:"example/ambiguous:free"};
  const catalog = {data:[future,dynamic,priced,ambiguous,ambiguous]};
  const discovered = discoverCatalogCandidates("kilo",catalog);
  assert.deepEqual(discovered.candidates.map(x=>x.id),[future.id]);
  for (const flag of ["inferenceAuthorized","adapterQualified","roleAdmission"]) assert.equal(discovered[flag],false);
  assert.deepEqual(selectCatalogModels("kilo",catalog),[]); // owner-approved smoke defaults unchanged
  let requests=0;
  const fetched = await fetchFreeCatalogCandidates("openrouter",async(url,options)=>{
    requests++;
    assert.equal(url,"https://openrouter.ai/api/v1/models");
    assert.equal(options.method,"GET");
    assert.equal(options.redirect,"error");
    assert.equal(options.headers.Authorization,undefined);
    assert.equal(options.body,undefined);
    return {ok:true,json:async()=>catalog};
  });
  assert.equal(requests,1);
  assert.deepEqual(fetched.candidates,discovered.candidates);
  await assert.rejects(fetchFreeCatalogCandidates("unknown",async()=>{throw Error("must not call")}),/no configured/);
});

test("existing authorized two-model Kilo pilot keeps its exact pinned pair",async()=>{
  const modelIds=["nvidia/nemotron-3.5-super-vl:free","baidu/ernie-5.5-flash-preview:free"];
  const report=await runProviderSmoke({provider:"kilo",modelIds,fetchImpl:async(url,options)=>url.endsWith("/models")?new Response(JSON.stringify(catalog)):new Response(toolResponse(JSON.parse(options.body).model))});
  assert.equal(report.allPassed,true);
  assert.deepEqual(report.results.map(r=>r.requestedModel),modelIds);
});
