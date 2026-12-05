import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { prepareWorkerProviderFromFiles } from "../scripts/prepare-worker-provider.mjs";
import { verifyCurrentQualificationRoute } from "../scripts/verify-qualification-route-now.mjs";
import {
  route,
  STAGE_ROLE,
  resolveMultiProviderFallbackCatalog,
  chooseMultiProviderFreeRoute,
  workerModelCandidates,
  exactQualificationCandidate,
  onboardingRules,
  buildBrief,
} from "../scripts/agent-router.mjs";
import { checkEligibility, checkMultiProviderEligibility, checkWorkerEligibility, checkQualificationWorkerEligibility, assertRouteDataScope } from "../scripts/course-pilot/eligibility.mjs";
import { fixtures, scoreFixture } from "../scripts/role-qualification.mjs";

const policy = JSON.parse(readFileSync(new URL("../governance/AUTONOMY_POLICY.json", import.meta.url), "utf8"));
const now = Date.parse("2026-11-30T19:00:00Z");
const eligible = Object.keys(policy.execution.providerPolicy.freeFallbackCatalog.modelFamilies);

function makeProviderEntry(provider, models) {
  const link = `https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/${provider.length}01`;
  const adapterLink = `https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/${provider.length}02`;
  return {
    provider,
    adapter: "free-claude-code@6.19.56",
    adapterArtifactSha256: "aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f",
    baseUrl: provider === "kilo" ? "https://ai-gateway.kilo.ai/api/v1" : `https://api.${provider}.example/v1`,
    apiFormat: "openai_chat",
    apiKeyRequired: provider !== "kilo",
    billingGuard: "provider-enforced-no-charge",
    paidFallback: false,
    zeroChargeVerified: true,
    termsVerified: true,
    dataClass: "public-source-and-synthetic-only",
    privateOrCustomerData: false,
    verifiedAt: "2026-11-29T00:00:00Z",
    expiresAt: "2026-12-15T00:00:00Z",
    billingEvidence: link,
    termsEvidence: link,
    routes: models.map((id, i) => ({
      id,
      observedIdentity: id.slice(provider.length + 1),
      toolArtifactVerified: true,
      syntheticQualificationPassed: true,
      receiptSha256: String((i + 1) % 10).repeat(64),
      run: link,
      adapterQualificationPassed: true,
      adapterObservedIdentity: id.slice(provider.length + 1),
      modelFamily: id.includes("gpt-oss") ? "gpt-oss" : id.includes("nemotron") ? "nemotron" : id.includes("mistral") ? "mistral" : id.includes("gemma") ? "gemma" : id.includes("ernie") ? "ernie" : id.includes("deepseek") ? "deepseek" : "family-" + i,
      adapterReceiptSha256: String((i + 5) % 10).repeat(64),
      adapterRun: adapterLink,
    })),
  };
}

test("multi-provider free fallback catalog includes Groq, NVIDIA, OpenCode, OpenRouter, and Kilo with zero-charge invariants", () => {
  const catalog = resolveMultiProviderFallbackCatalog(policy);
  assert.deepEqual(catalog.providers, ["groq", "nvidia", "opencode", "openrouter", "kilo"]);
  assert.equal(catalog.builderFallbackChain[0], "groq/openai/gpt-oss-120b");
  assert.equal(catalog.reviewerFallbackChain[0], "groq/qwen/qwen3.8-27b");
  for (const id of [...catalog.builderFallbackChain, ...catalog.reviewerFallbackChain]) {
    assert.ok(catalog.modelFamilies[id], `missing family for ${id}`);
  }

  const badPaid = structuredClone(policy);
  badPaid.execution.providerPolicy.freeFallbackCatalog.paidFallback = true;
  assert.throws(() => resolveMultiProviderFallbackCatalog(badPaid), /free-only/);

  const badOpenRouter = structuredClone(policy);
  badOpenRouter.execution.providerPolicy.freeFallbackCatalog.builderFallbackChain.push("openrouter/anthropic/claude-opus-4");
  assert.throws(() => resolveMultiProviderFallbackCatalog(badOpenRouter), /Invalid advisory model preferences/);

  const badProvider = structuredClone(policy);
  badProvider.execution.providerPolicy.freeFallbackCatalog.builderFallbackChain.push("openai/gpt-5");
  assert.throws(() => resolveMultiProviderFallbackCatalog(badProvider), /Invalid advisory model preferences/);
});

test("builder seats fall back across Groq -> NVIDIA -> OpenCode -> OpenRouter -> Kilo -> Groq-20B without paid fallback", () => {
  const full = { groq: true, nvidia: true, opencode: true, openrouter: true, kilo: true };
  const first = chooseMultiProviderFreeRoute({ eligibleModels: eligible, eligibleProviders: full });
  assert.equal(first.selected, "groq/openai/gpt-oss-120b");
  assert.equal(first.fallbackUsed, false);

  const noGroq = chooseMultiProviderFreeRoute({ eligibleModels: eligible, eligibleProviders: { ...full, groq: false } });
  assert.equal(noGroq.selected, "nvidia/nvidia/nemotron-3-ultra-550b-a55b");
  assert.equal(noGroq.provider, "nvidia");
  assert.equal(noGroq.fallbackUsed, true);

  const onlyOpenCode = chooseMultiProviderFreeRoute({ eligibleModels: eligible, eligibleProviders: { opencode: true, openrouter: true, kilo: true } });
  assert.equal(onlyOpenCode.selected, "opencode/deepseek-v4.1-flash-free");
  assert.equal(onlyOpenCode.provider, "opencode");
  assert.equal(onlyOpenCode.fallbackUsed, true);

  const onlyOpenRouter = chooseMultiProviderFreeRoute({ eligibleModels: eligible, eligibleProviders: { openrouter: true, kilo: true } });
  assert.equal(onlyOpenRouter.selected, "openrouter/google/gemma-4-31b-it:free");
  assert.equal(onlyOpenRouter.provider, "openrouter");
  assert.equal(onlyOpenRouter.fallbackUsed, true);

  const onlyKilo = chooseMultiProviderFreeRoute({ eligibleModels: eligible, eligibleProviders: { kilo: true } });
  assert.equal(onlyKilo.selected, "kilo/nvidia/nemotron-3.5-super-vl:free");
  assert.equal(onlyKilo.provider, "kilo");
  assert.equal(onlyKilo.fallbackUsed, true);

  const kiloReviewer = chooseMultiProviderFreeRoute({
    reviewerSeat: true,
    eligibleModels: eligible,
    builderModel: "kilo/nvidia/nemotron-3.5-super-vl:free",
    eligibleProviders: { kilo: true },
  });
  assert.equal(kiloReviewer.selected, "kilo/baidu/ernie-5.5-flash-preview:free");
  assert.equal(kiloReviewer.family, "ernie");
  assert.notEqual(kiloReviewer.family, "nemotron");

  const onlyGroq20b = chooseMultiProviderFreeRoute({
    eligibleProviders: { groq: true },
    eligibleModels: ["groq/openai/gpt-oss-20b"],
  });
  assert.equal(onlyGroq20b.selected, "groq/openai/gpt-oss-20b");
  assert.equal(onlyGroq20b.fallbackUsed, true);

  const noneEligible = chooseMultiProviderFreeRoute({ eligibleModels: eligible, eligibleProviders: {} });
  assert.equal(noneEligible.selected, "");
});

test("independent reviewer fallback strictly excludes the builder's model and model family and pauses when none remain", () => {
  const full = { groq: true, nvidia: true, opencode: true, openrouter: true, kilo: true };

  const r1 = chooseMultiProviderFreeRoute({
    reviewerSeat: true,
    eligibleModels: eligible,
    builderModel: "groq/openai/gpt-oss-120b",
    eligibleProviders: full,
  });
  assert.equal(r1.selected, "groq/qwen/qwen3.8-27b");
  assert.notEqual(r1.family, "gpt-oss");

  const rNoGroq = chooseMultiProviderFreeRoute({
    reviewerSeat: true,
    eligibleModels: eligible,
    builderModel: "nvidia/nvidia/nemotron-3-ultra-550b-a55b",
    eligibleProviders: { ...full, groq: false },
  });
  assert.equal(rNoGroq.selected, "nvidia/mistralai/mistral-large-4-1t-a52b");
  assert.equal(rNoGroq.fallbackUsed, true);
  assert.notEqual(rNoGroq.family, "nemotron");

  const rGemmaCollision = chooseMultiProviderFreeRoute({
    reviewerSeat: true,
    eligibleModels: eligible,
    builderModel: "openrouter/google/gemma-4-31b-it:free",
    eligibleProviders: { openrouter: true, kilo: true },
  });
  assert.equal(rGemmaCollision.selected, "openrouter/baidu/ernie-5.5-flash-preview:free");
  assert.equal(rGemmaCollision.family, "ernie");
  assert.ok(!rGemmaCollision.fallbackChain.includes("openrouter/google/gemma-4-26b-a4b-it:free"));

  const rNoDistinct = chooseMultiProviderFreeRoute({
    reviewerSeat: true,
    builderModel: "openrouter/google/gemma-4-31b-it:free",
    eligibleProviders: { openrouter: true },
    eligibleModels: ["openrouter/google/gemma-4-26b-a4b-it:free"],
  });
  assert.equal(rNoDistinct.selected, "");
});

test("all 11 AI Org roles and 15 active stages route and fall back across eligible free providers without paid leakage", () => {
  const stages = Object.keys(STAGE_ROLE);
  assert.equal(stages.length, 15);
  const rolesSeen = new Set();
  for (const stage of stages) {
    rolesSeen.add(STAGE_ROLE[stage]);
    const r = route({
      labels: [stage, "engine:claude"],
      isPR: stage === "ai:qa" || stage === "ai:review",
      engines: { free: true, claude: true, codex: true },
      freeProviders: { groq: false, nvidia: true, opencode: true, openrouter: true, kilo: true },
      multiProviderFallback: true,
      supervisedTrial: true,
      eligibleModels: eligible,
      builderModel: "nvidia/nvidia/nemotron-3-ultra-550b-a55b",
    });
    assert.equal(r.action, "run", stage);
    assert.equal(r.engine, "free", stage);
    if (["ai:qa", "ai:review", "ai:tests-review"].includes(stage)) {
      assert.equal(r.free_model, "nvidia/mistralai/mistral-large-4-1t-a52b", stage);
      assert.equal(r.free_model_role, "independent-reviewer", stage);
    } else {
      assert.equal(r.free_model, "nvidia/nvidia/nemotron-3-ultra-550b-a55b", stage);
      assert.equal(r.free_model_role, "builder", stage);
    }
    assert.equal(r.free_fallback_used, true, stage);
  }
  assert.equal(rolesSeen.size, 11);

  const paused = route({
    labels: ["ai:build"],
    engines: { free: true },
    freeProviders: {},
    multiProviderFallback: true,
  });
  assert.equal(paused.action, "pause");
});

test("receipt validator accepts any provider/model only with immutable adapter and exact model evidence", () => {
  const receipt = {
    schema: "ai-org-multi-provider-eligibility/v1",
    paidFallback: false,
    providers: [
      makeProviderEntry("groq", ["groq/openai/gpt-oss-120b", "groq/qwen/qwen3.8-27b"]),
      makeProviderEntry("nvidia", ["nvidia/nvidia/nemotron-3-ultra-550b-a55b"]),
      makeProviderEntry("openrouter", ["openrouter/google/gemma-4-31b-it:free"]),
      makeProviderEntry("kilo", ["kilo/baidu/ernie-5.5-flash-preview:free"]),
      makeProviderEntry("opencode", ["opencode/deepseek-v4.1-flash-free"]),
    ],
  };
  const verified = checkMultiProviderEligibility(JSON.stringify(receipt), now);
  assert.deepEqual(verified.eligibleProviders, {
    groq: true,
    nvidia: true,
    opencode: true,
    openrouter: true,
    kilo: true,
  });
  assert.equal(verified.eligibleModels.length, 6);

  const newlyDiscoveredModel = structuredClone(receipt);
  newlyDiscoveredModel.providers[2].routes[0].id = "openrouter/new-vendor/new-free-model";
  newlyDiscoveredModel.providers[2].routes[0].observedIdentity = "new-vendor/new-free-model";
  newlyDiscoveredModel.providers[2].routes[0].adapterObservedIdentity = "new-vendor/new-free-model";
  const discovered = checkMultiProviderEligibility(JSON.stringify(newlyDiscoveredModel), now);
  assert.ok(discovered.eligibleModels.includes("openrouter/new-vendor/new-free-model"));

  const paidFallback = structuredClone(receipt);
  paidFallback.paidFallback = true;
  assert.throws(() => checkMultiProviderEligibility(JSON.stringify(paidFallback), now), /paidFallback=false/);

  const expired = structuredClone(receipt);
  expired.providers[1].expiresAt = "2026-11-30T18:00:00Z";
  assert.throws(() => checkMultiProviderEligibility(JSON.stringify(expired), now), /Expired/);
});

test("all 33 synthetic role fixtures score exact role-specific worker candidates and reject routes outside the seat", () => {
  const catalog=resolveMultiProviderFallbackCatalog(policy);
  assert.equal(fixtures.length, 33);
  for (const f of fixtures) {
    const report = "QUALIFICATION_JSON: " + JSON.stringify(f.expected);
    const reviewer=["quinn-qa","rex-reviewer"].includes(f.role);
    const allowed=reviewer?catalog.reviewerFallbackChain:catalog.builderFallbackChain;
    const other=reviewer?catalog.builderFallbackChain:catalog.reviewerFallbackChain;
    const check=(model)=>scoreFixture(f.id,report,{action:"run",engine:"free",role:f.role,stage:f.stage,free_provider:model.split("/")[0],free_model:model,free_worker_candidates:allowed});
    for(const model of allowed){const result=check(model);assert.equal(result.passed,true,f.id+" via "+model);assert.equal(result.trustedQualification,false);}
    for(const model of other)assert.equal(check(model).passed,false,f.id+" rejects wrong seat "+model);
    assert.equal(check("openai/gpt-5").passed,false,f.id+" rejects paid");
  }
});

test("no exact model receipt or unknown builder family never enables fallback", () => {
  assert.equal(chooseMultiProviderFreeRoute({eligibleProviders:{groq:true}}).selected,"");
  for(const builderModel of ["","unapproved/model","groq/unknown"]) {
    assert.equal(chooseMultiProviderFreeRoute({reviewerSeat:true,builderModel,eligibleProviders:{groq:true},eligibleModels:["groq/qwen/qwen3.8-27b"]}).selected,"");
  }
  assert.equal(chooseMultiProviderFreeRoute({eligibleProviders:{groq:true},eligibleModels:["groq/unapproved"]}).selected,"");
});
test("receipts reject unpinned adapters, unknown exact models and duplicate models", () => {
  const p=makeProviderEntry("groq",["groq/openai/gpt-oss-120b"]);
  const wrap=entry=>JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[entry]});
  assert.throws(()=>checkMultiProviderEligibility(wrap({...p,adapter:"free-claude-code@latest"}),now),/exact independently qualified FCC adapter/);
  assert.throws(()=>checkMultiProviderEligibility(wrap({...p,adapterArtifactSha256:"not-a-sha"}),now),/artifact digest/);
  assert.throws(()=>checkMultiProviderEligibility(wrap({...p,routes:[p.routes[0],p.routes[0]]}),now),/Duplicate model route/);
  const unknownModel=makeProviderEntry("future-provider",["future-provider/vendor/new-model"]);
  assert.ok(checkMultiProviderEligibility(wrap(unknownModel),now).eligibleModels.includes("future-provider/vendor/new-model"));
});

test("worker settings order qualified fallbacks, honour stage precedence and support disabling failover", () => {
  const primary="groq/openai/gpt-oss-120b", backup="groq/openai/gpt-oss-20b";
  const params={stage:"ai:build",role:"dev-coder",eligibleModels:[primary,backup]};
  assert.deepEqual(workerModelCandidates(params).candidates,[primary,backup]);
  assert.deepEqual(workerModelCandidates({...params,settings:{models:{"dev-coder":primary,"ai:build":backup}}}).candidates,[backup,primary]);
  assert.deepEqual(workerModelCandidates({...params,settings:{enabled:false}}).candidates,[primary]);
  assert.deepEqual(workerModelCandidates({...params,settings:false}).candidates,[primary]);
  assert.deepEqual(workerModelCandidates({...params,eligibleModels:[backup],settings:{enabled:false}}).candidates,[]);
  assert.deepEqual(workerModelCandidates({...params,settings:{models:{"ai:build":"future-provider/vendor/new-model"}}}).candidates,[primary,backup]);
  assert.deepEqual(workerModelCandidates({...params,reviewerSeat:true,settings:{models:{"ai:build":backup}}}).candidates,[]);
});

test("builderModel preference is applied and anchors a distinct-family reviewer when no observed builderModel is supplied",()=>{
  const builder="future-builder/vendor/model-a", reviewer="future-reviewer/vendor/model-b";
  const eligibleModels=[builder,reviewer];
  const eligibleRoutes=[
    {id:builder,provider:"future-builder",modelId:"vendor/model-a",modelFamily:"family-a",preferenceRank:0},
    {id:reviewer,provider:"future-reviewer",modelId:"vendor/model-b",modelFamily:"family-b",preferenceRank:1},
  ];
  const build=workerModelCandidates({stage:"ai:build",role:"dev-coder",eligibleModels,eligibleRoutes,settings:{builderModel:builder}});
  assert.deepEqual(build.candidates,[builder,reviewer]);
  const review=workerModelCandidates({stage:"ai:review",role:"rex-reviewer",reviewerSeat:true,eligibleModels,eligibleRoutes,settings:{builderModel:builder}});
  assert.deepEqual(review.candidates,[reviewer]);
  const effort=workerModelCandidates({stage:"ai:build",role:"dev-coder",eligibleModels,eligibleRoutes,settings:{builderModel:builder+"@high"}});
  assert.equal(effort.candidates[0],builder+"@high");
  assert.deepEqual(workerModelCandidates({stage:"ai:build",role:"dev-coder",eligibleModels,eligibleRoutes,settings:{enabled:false,builderModel:"openai/paid-model"}}).candidates,[]);
});

test("disabling fallback never lets an independent reviewer use the builder family", () => {
  const reviewer = "groq/qwen/qwen3.8-27b";
  const builder = "groq/openai/gpt-oss-120b";
  const params = { stage:"ai:review", role:"rex-reviewer", reviewerSeat:true,
    eligibleModels:[reviewer,builder], eligibleRoutes:[{id:reviewer,modelFamily:"qwen"},{id:builder,modelFamily:"gpt-oss"}], settings:{enabled:false} };
  assert.deepEqual(workerModelCandidates({...params,builderModel:reviewer}).candidates, []);
  assert.deepEqual(workerModelCandidates({...params,builderModel:builder}).candidates, [reviewer]);
});

test("task-class preferences and receipt ranking choose eligible routes without a fixed provider default",()=>{
  const a={id:"future-a/vendor/model-a",provider:"future-a",modelFamily:"family-a",preferenceRank:2};
  const b={id:"future-b/vendor/model-b",provider:"future-b",modelFamily:"family-b",preferenceRank:0};
  const c={id:"future-c/vendor/model-c",provider:"future-c",modelFamily:"family-c",preferenceRank:1};
  const routes=[a,b,c],ids=routes.map(x=>x.id);
  const ranked=workerModelCandidates({stage:"ai:build",role:"dev-coder",reviewerSeat:false,eligibleModels:ids,eligibleRoutes:routes,settings:{}});
  assert.deepEqual(ranked.candidates,[b.id,c.id,a.id]);
  const task=workerModelCandidates({stage:"ai:build",role:"dev-coder",reviewerSeat:false,eligibleModels:ids,eligibleRoutes:routes,settings:{taskClasses:{"software-engineering":[a.id,b.id]}}});
  assert.deepEqual(task.candidates,[a.id,b.id,c.id]);
  assert.equal(task.taskClass,"software-engineering");
  assert.equal(task.selectionSource,"user-task-class-preference");
  const explicit=workerModelCandidates({stage:"ai:build",role:"dev-coder",reviewerSeat:false,eligibleModels:ids,eligibleRoutes:routes,settings:{models:{"dev-coder":[c.id,a.id]}}});
  assert.deepEqual(explicit.candidates,[c.id,a.id,b.id]);
  const pinned=workerModelCandidates({stage:"ai:build",role:"dev-coder",reviewerSeat:false,eligibleModels:ids,eligibleRoutes:routes,settings:{enabled:false,taskClasses:{"software-engineering":[a.id,b.id]}}});
  assert.deepEqual(pinned.candidates,[a.id]);
});

test("configured actual builder route is used to enforce reviewer family independence",()=>{
  const builder={id:"future-builder/vendor/build-model",provider:"future-builder",modelFamily:"family-build",preferenceRank:0};
  const reviewer={id:"future-reviewer/vendor/review-model",provider:"future-reviewer",modelFamily:"family-review",preferenceRank:1};
  const eligibleModels=[builder.id,reviewer.id],eligibleRoutes=[builder,reviewer];
  const selected=workerModelCandidates({stage:"ai:review",role:"rex-reviewer",reviewerSeat:true,eligibleModels,eligibleRoutes,settings:{builderModel:builder.id,models:{"ai:review":reviewer.id}}});
  assert.deepEqual(selected.candidates,[reviewer.id]);
  const blocked=workerModelCandidates({stage:"ai:review",role:"rex-reviewer",reviewerSeat:true,eligibleModels,eligibleRoutes,settings:{builderModel:"future-builder/vendor/not-in-receipt",models:{"ai:review":reviewer.id}}});
  assert.deepEqual(blocked.candidates,[]);
  assert.match(blocked.reason,/exact actual builder route/);
});

test("router dynamically selects newly discovered providers and keeps reviewer families independent",()=>{
  const builder={id:"future-builder/vendor/model-a",provider:"future-builder",modelFamily:"family-a",preferenceRank:0};
  const reviewer={id:"future-reviewer/vendor/model-b",provider:"future-reviewer",modelFamily:"family-b",preferenceRank:1};
  const eligibleModels=[builder.id,reviewer.id];
  const eligibleRoutes=[builder,reviewer];
  const settings={models:{"ai:build":"groq/openai/gpt-oss-120b","ai:review":"groq/qwen/qwen3.8-27b"}};
  const build=workerModelCandidates({stage:"ai:build",role:"dev-coder",reviewerSeat:false,settings,eligibleModels,eligibleRoutes});
  assert.deepEqual(build.candidates,[builder.id,reviewer.id]);
  const review=workerModelCandidates({stage:"ai:review",role:"rex-reviewer",reviewerSeat:true,settings,eligibleModels,eligibleRoutes,builderModel:builder.id});
  assert.deepEqual(review.candidates,[reviewer.id]);
  const selected=chooseMultiProviderFreeRoute({eligibleProviders:{"future-builder":true,"future-reviewer":true},eligibleModels,eligibleRoutes});
  assert.equal(selected.selected,builder.id);
  const routed=route({labels:["ai:build"],engines:{free:true},freeProviders:{"future-builder":true},workerRouting:{eligibleModels,eligibleRoutes,settings:{}}});
  assert.equal(routed.action,"run");
  assert.equal(routed.free_provider,"future-builder");
  assert.equal(routed.free_model,builder.id);
});

test("a worker receipt exposes every independently qualified provider route", () => {
  const groq="groq/openai/gpt-oss-20b", kilo="kilo/nvidia/nemotron-3.5-super-vl:free";
  const raw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,
    providers:[makeProviderEntry("groq",[groq]),makeProviderEntry("kilo",[kilo])]});
  const worker=checkWorkerEligibility(raw,now);
  assert.deepEqual(worker.eligibleModels,[groq,kilo]);
  assert.deepEqual(worker.eligibleProviders,{groq:true,kilo:true});
  assert.deepEqual(worker.routeIds,[groq,kilo]);
  assert.equal(worker.eligibleRoutes.find(x=>x.id===kilo).apiKeyRequired,false);
  assert.deepEqual(checkEligibility(raw,now).routeIds,[groq,kilo]);
});

test("a synthetic-only supplemental receipt exposes exactly one requested route without mutating the general registry", () => {
  const groq="groq/openai/gpt-oss-120b", kilo="kilo/nvidia/nemotron-3.5-super-vl:free", ernie="kilo/baidu/ernie-5.5-flash-preview:free";
  const wrap=providers=>({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers});
  const base=JSON.stringify(wrap([makeProviderEntry("groq",[groq])]));
  const scoped={...wrap([makeProviderEntry("kilo",[kilo,ernie])]),scope:"synthetic-role-qualification-only"};
  const result=checkQualificationWorkerEligibility(base,JSON.stringify(scoped),kilo,now);
  assert.deepEqual(result.eligibleModels,[groq,kilo]);
  assert.equal(result.qualificationRoute,kilo);
  assert.equal(result.eligibleRoutes.find(x=>x.id===kilo).qualificationOnly,true);
  assert.equal(result.eligibleRoutes.find(x=>x.id===groq).qualificationOnly,undefined);
  assert.equal(result.qualificationReceiptSha256.length,64);
  assert.deepEqual(checkWorkerEligibility(base,now).eligibleModels,[groq]);
  assert.deepEqual(checkQualificationWorkerEligibility(base,"",groq,now).eligibleModels,[groq]);
  assert.throws(()=>checkWorkerEligibility(JSON.stringify(scoped),now),/scope/);
  assert.throws(()=>checkEligibility(JSON.stringify(scoped),now),/scope/);
  assert.throws(()=>checkQualificationWorkerEligibility("",JSON.stringify(scoped),kilo,now),/No current/);
  assert.throws(()=>checkQualificationWorkerEligibility(base,JSON.stringify(wrap(scoped.providers)),kilo,now),/Missing scoped/);
  assert.throws(()=>checkQualificationWorkerEligibility(base,JSON.stringify(scoped),"kilo/unverified/model",now),/lacks current exact/);
  assert.throws(()=>checkQualificationWorkerEligibility(base,JSON.stringify(scoped),kilo+"@high",now),/Exact synthetic/);
  for (const patch of [{paidFallback:true},{zeroChargeVerified:false},{termsVerified:false},{expiresAt:"2026-11-30T18:00:00Z"}]) {
    const bad=structuredClone(scoped); Object.assign(bad.providers[0],patch);
    assert.throws(()=>checkQualificationWorkerEligibility(base,JSON.stringify(bad),kilo,now));
  }
  const wrong=structuredClone(scoped);wrong.providers[0].routes[0].adapterObservedIdentity="wrong/model";
  assert.throws(()=>checkQualificationWorkerEligibility(base,JSON.stringify(wrong),kilo,now),/adapter qualification/);
});

test("an exact qualification override is fail-closed and cannot leak into ordinary fallback",()=>{
  const groq="groq/openai/gpt-oss-120b", kilo="kilo/nvidia/nemotron-3.5-super-vl:free";
  const raw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[makeProviderEntry("groq",[groq])]});
  const supplemental=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,scope:"synthetic-role-qualification-only",providers:[makeProviderEntry("kilo",[kilo])]});
  const receipt=checkQualificationWorkerEligibility(raw,supplemental,kilo,now);
  const input={labels:["ai:build"],engines:{free:true},freeProviders:{groq:true,kilo:true},workerRouting:{...receipt,settings:{models:{"ai:build":groq}}}};
  const exact=route({...input,syntheticQualification:true,qualificationRoute:kilo});
  assert.equal(exact.action,"run");
  assert.equal(exact.free_model,kilo);
  assert.deepEqual(exact.free_worker_candidates,[kilo]);
  for(const attempted of ["kilo/missing","openai/gpt-5",kilo+"@high"]) {
    assert.equal(route({...input,syntheticQualification:true,qualificationRoute:attempted}).action,"pause");
  }
  assert.equal(route({...input,qualificationRoute:kilo}).action,"pause");
  assert.equal(route({...input,syntheticQualification:true,qualificationRoute:kilo,freeProviders:{groq:true}}).action,"pause");
  assert.equal(route({...input,syntheticQualification:true,qualificationRoute:kilo,workerRouting:null}).action,"pause");
  assert.deepEqual(route(input).free_worker_candidates,[groq]);
  assert.equal(route({...input,freeProviders:{kilo:true}}).action,"pause");
  const forged={...receipt,eligibleRoutes:receipt.eligibleRoutes.map(r=>r.id===kilo?{...r,observedIdentity:"wrong-model"}:r)};
  assert.equal(route({...input,workerRouting:forged,syntheticQualification:true,qualificationRoute:kilo}).action,"pause");
});

test("the exact software build smoke prefers qualified OpenRouter free and retains Groq Qwen fallback",()=>{
  const groq="groq/qwen/qwen3.8-27b", openrouter="openrouter/nvidia/nemotron-3.5-super-vl:free";
  const selected=workerModelCandidates({
    stage:"ai:build", role:"dev-coder", reviewerSeat:false,
    settings:{enabled:true,taskClasses:{"software-engineering":[openrouter,groq]}},
    eligibleModels:[groq,openrouter],
    eligibleRoutes:[
      {id:openrouter,modelFamily:"nemotron",preferenceRank:1},
      {id:groq,modelFamily:"qwen",preferenceRank:2},
    ],
  });
  assert.deepEqual(selected.candidates,[openrouter,groq]);
});

test("OpenRouter credential is routed only to the exact build-smoke task and wiped from shell scope",()=>{
  const worker=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
  const caller=readFileSync(new URL("../.github/workflows/ai-agents.yml",import.meta.url),"utf8");
  assert.match(worker,/OPEN_ROUTER_KEY:\s*\$\{\{ steps\.item\.outputs\.build_smoke == 'true' && secrets\.OPEN_ROUTER_KEY \|\| '' \}\}/);
  assert.match(worker,/process\.env\.OPEN_ROUTER_KEY\) credentials\.openrouter = process\.env\.OPEN_ROUTER_KEY/);
  assert.match(worker,/unset OPEN_ROUTER_KEY/);
  assert.match(worker,/"software-engineering":\["openrouter\/nvidia\/nemotron-3\.5-super-vl:free","groq\/qwen\/qwen3\.8-27b"\]/);
  assert.match(caller,/OPEN_ROUTER_KEY: \$\{\{ secrets\.OPEN_ROUTER_KEY \}\}/);
});

test("the exact build smoke omits the full onboarding pack from repeated model context",()=>{
  const worker=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
  const promptScript=fileURLToPath(new URL("../scripts/compact-build-smoke-prompt.mjs",import.meta.url));
  const prompt=[onboardingRules(1,{toolMode:"standard",stage:"ai:build",role:"dev-coder"}),buildBrief(1),"1. Read the onboarding pack first. It contains your role card and RACI.","Task files: scripts/qualification-q001.mjs and tests/qualification-q001.test.mjs."].join("\n");
  const compact=execFileSync(process.execPath,[promptScript],{input:prompt,encoding:"utf8"});
  assert.doesNotMatch(compact,/Read the onboarding pack first|compact onboarding pack is embedded below/);
  assert.doesNotMatch(compact,/locked acceptance tests pass|locked spec|Playwright test|commit and push to your build branch/);
  assert.match(compact,/Use only the current task body and its explicitly listed source, test, and workflow files/);
  assert.match(compact,/No product UI acceptance spec is assigned/);
  assert.match(worker,/PROMPT=.*node scripts\/compact-build-smoke-prompt\.mjs/);
  const promptBranch=worker.slice(worker.indexOf('# Load only the pinned stage-specific Superpowers excerpt'));
  assert.match(promptBranch,/if \[ "\$BUILD_SMOKE" = "true" \]; then[\s\S]*?compact-build-smoke-prompt\.mjs[\s\S]*?else[\s\S]*?cat \.ai-org-runtime\/onboarding\.md/);
  assert.match(worker,/BUILD_SMOKE: \$\{\{ steps\.item\.outputs\.build_smoke \}\}/);
});

test("exact reviewer qualification still requires a known distinct builder family",()=>{
  const groq="groq/openai/gpt-oss-120b", kilo="kilo/nvidia/nemotron-3.5-super-vl:free";
  const raw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[makeProviderEntry("groq",[groq])]});
  const supplementary=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,scope:"synthetic-role-qualification-only",providers:[makeProviderEntry("kilo",[kilo])]});
  const receipt=checkQualificationWorkerEligibility(raw,supplementary,kilo,now);
  const args={requested:kilo,reviewerSeat:true,eligibleModels:receipt.eligibleModels,eligibleRoutes:receipt.eligibleRoutes,freeProviders:{groq:true,kilo:true}};
  assert.equal(exactQualificationCandidate({...args,builderModel:groq}),kilo);
  assert.equal(exactQualificationCandidate({...args,builderModel:kilo}),"");
  assert.equal(exactQualificationCandidate({...args,builderModel:""}),"");
  assert.equal(exactQualificationCandidate({...args,builderModel:"nvidia/nvidia/nemotron-3-ultra-550b-a55b"}),"");
  assert.equal(exactQualificationCandidate({...args,builderModel:groq,eligibleRoutes:args.eligibleRoutes.map(r=>r.id===kilo?{...r,modelFamily:"forged"}:r)}),"");
});

test("trial-only Kilo admission requires anonymous exact free-only endpoint",()=>{
  const groq="groq/openai/gpt-oss-120b", kilo="kilo/nvidia/nemotron-3.5-super-vl:free";
  const raw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[makeProviderEntry("groq",[groq])]});
  const scoped={schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,scope:"synthetic-role-qualification-only",providers:[makeProviderEntry("kilo",[kilo])]};
  for(const patch of [{apiKeyRequired:true},{baseUrl:"https://api.example.com/v1"},{apiFormat:"openai_responses"}]) {
    const bad=structuredClone(scoped);Object.assign(bad.providers[0],patch);
    assert.throws(()=>checkQualificationWorkerEligibility(raw,JSON.stringify(bad),kilo,now),/anonymous free-only/);
  }
  const legacy=JSON.stringify({schema:"course-provider-eligibility/v1",provider:"groq",adapter:"free-claude-code@6.19.56",scope:"synthetic-role-qualification-only"});
  assert.throws(()=>checkWorkerEligibility(legacy,now),/Wrong legacy/);
});

test("provider preparation rechecks exact qualification-only workflow before writing credentials",()=>{
  const groq="groq/openai/gpt-oss-120b", kilo="kilo/nvidia/nemotron-3.5-super-vl:free";
  const raw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[makeProviderEntry("groq",[groq])]});
  const supplemental=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,scope:"synthetic-role-qualification-only",providers:[makeProviderEntry("kilo",[kilo])]});
  const receipt=checkQualificationWorkerEligibility(raw,supplemental,kilo,now);
  const dir=mkdtempSync(join(tmpdir(),"qualification-route-test-"));
  const eligibility=join(dir,"eligibility.json"), output=join(dir,"private.env");
  const env={QUALIFICATION_ROUTE:kilo,QUALIFICATION_FIXTURE:"kiran-v1",TOOL_MODE:"readonly",GITHUB_REPOSITORY:"appsworld2027/parent-plus-ai-org",GITHUB_WORKFLOW:"Role qualification (synthetic, read only)",GITHUB_EVENT_NAME:"workflow_dispatch"};
  try {
    writeFileSync(eligibility,JSON.stringify(receipt));
    for(const bad of [{},{...env,TOOL_MODE:"standard"},{...env,QUALIFICATION_ROUTE:groq},{...env,GITHUB_WORKFLOW:"ordinary workflow"},{...env,QUALIFICATION_FIXTURE:""}]) {
      assert.throws(()=>prepareWorkerProviderFromFiles(kilo,eligibility,output,bad),/cannot run outside/);
      assert.equal(existsSync(output),false);
    }
    const metadata=prepareWorkerProviderFromFiles(kilo,eligibility,output,env);
    assert.equal(metadata.id,kilo);
    assert.ok(readFileSync(output,"utf8").includes("api_keys"));
    assert.throws(()=>prepareWorkerProviderFromFiles("kilo/unknown",eligibility,output,env),/absent/);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test("current anonymous Kilo catalog must contain one exact route at zero price, without redirects or credentials",async()=>{
  const groq="groq/openai/gpt-oss-120b", kilo="kilo/nvidia/nemotron-3.5-super-vl:free", model=kilo.slice(5);
  const raw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[makeProviderEntry("groq",[groq])]});
  const supplemental=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,scope:"synthetic-role-qualification-only",providers:[makeProviderEntry("kilo",[kilo])]});
  const receipt=checkQualificationWorkerEligibility(raw,supplemental,kilo,now);
  const good={id:model,pricing:{prompt:"0",completion:"0.000"}};
  const response=entries=>async(url,options)=>{
    assert.equal(url,"https://ai-gateway.kilo.ai/api/v1/models");
    assert.equal(options.redirect,"error");
    assert.equal(options.headers.Authorization,undefined);
    return {ok:true,json:async()=>({data:entries})};
  };
  assert.equal((await verifyCurrentQualificationRoute(kilo,receipt,response([good]))).currentCatalogZero,true);
  for(const entries of [[],[good,good],[{...good,pricing:{prompt:"",completion:0}}],[{...good,pricing:{prompt:0,completion:"0.001"}}],[{...good,id:model+"-other"}]]) {
    await assert.rejects(verifyCurrentQualificationRoute(kilo,receipt,response(entries)),/catalog/i);
  }
  await assert.rejects(verifyCurrentQualificationRoute(kilo,receipt,async()=>{throw Error("network unavailable");}));
  await assert.rejects(verifyCurrentQualificationRoute("kilo/unknown",receipt,response([good])),/eligible/);
  await assert.rejects(verifyCurrentQualificationRoute(kilo,receipt,response([{...good,supported_parameters:["temperature"]}])),/tool calling/i);
  assert.equal((await verifyCurrentQualificationRoute(kilo,receipt,response([{...good,supported_parameters:["tools","tool_choice"]}]))).toolsListed,true);
});

test("reviewer seats fail closed without actual builderModel",()=>{
  const groqBuilder="groq/openai/gpt-oss-120b", groqReviewer="groq/qwen/qwen3.8-27b";
  const ernie="kilo/baidu/ernie-5.5-flash-preview:free", nemotron="kilo/nvidia/nemotron-3.5-super-vl:free";
  const raw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[makeProviderEntry("groq",[groqBuilder,groqReviewer])]});
  const supplemental=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,scope:"synthetic-role-qualification-only",providers:[makeProviderEntry("kilo",[nemotron,ernie])]});
  const base=checkWorkerEligibility(raw,now);
  const withErnie=checkQualificationWorkerEligibility(raw,supplemental,ernie,now);
  const normalReview=route({labels:["ai:review"],engines:{free:true},freeProviders:{groq:true},workerRouting:{...base,settings:false}});
  assert.equal(normalReview.action,"pause");
  const qualReview=route({labels:["ai:review"],engines:{free:true},freeProviders:{groq:true,kilo:true},workerRouting:{...withErnie,settings:false},syntheticQualification:true,qualificationRoute:ernie});
  assert.equal(qualReview.action,"pause");

  // When only Kilo Nemotron+ERNIE are present, Nemotron is inferred as builder and rejected as reviewer.
  const kiloOnlyRaw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[makeProviderEntry("kilo",[nemotron,ernie])]});
  const kiloOnly=checkWorkerEligibility(kiloOnlyRaw,now);
  const sameFamilyReview=route({labels:["ai:review"],engines:{free:true},freeProviders:{kilo:true},workerRouting:{...kiloOnly,settings:false},syntheticQualification:true,qualificationRoute:nemotron});
  assert.equal(sameFamilyReview.action,"pause");
  const validKiloReview=route({labels:["ai:review"],engines:{free:true},freeProviders:{kilo:true},workerRouting:{...kiloOnly,settings:false},syntheticQualification:true,qualificationRoute:ernie});
  assert.equal(validKiloReview.action,"pause");

  // Reviewer-only eligibility receipts must fail closed rather than assuming a missing builder family.
  const reviewerOnlyRaw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[makeProviderEntry("groq",[groqReviewer]),makeProviderEntry("kilo",[ernie])]});
  const reviewerOnly=checkWorkerEligibility(reviewerOnlyRaw,now);
  assert.equal(route({labels:["ai:review"],engines:{free:true},freeProviders:{groq:true,kilo:true},workerRouting:{...reviewerOnly,settings:false}}).action,"pause");
  assert.equal(route({labels:["ai:review"],engines:{free:true},freeProviders:{groq:true,kilo:true},workerRouting:{...reviewerOnly,settings:false},syntheticQualification:true,qualificationRoute:ernie}).action,"pause");
});

test("trial-only and qualification routes enforce synthetic-only data class and reject production runtime",()=>{
  const groq="groq/openai/gpt-oss-120b", kilo="kilo/nvidia/nemotron-3.5-super-vl:free";
  const raw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[makeProviderEntry("groq",[groq])]});
  const supplemental=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,scope:"synthetic-role-qualification-only",providers:[{...makeProviderEntry("kilo",[kilo]),trialOnly:true,termsRestrictions:"Trial use only; no personal or confidential data."}]});
  const receipt=checkQualificationWorkerEligibility(raw,supplemental,kilo,now);
  const kiloRoute=receipt.eligibleRoutes.find(x=>x.id===kilo);
  assert.equal(kiloRoute.trialOnly,true);
  assert.equal(assertRouteDataScope(kiloRoute,{dataClass:"public-source-and-synthetic-only",runtimeMode:"synthetic-qualification"}).id,kilo);
  assert.throws(()=>assertRouteDataScope(kiloRoute,{dataClass:"private-or-confidential",runtimeMode:"synthetic-qualification"}),/prohibit private/);
  assert.throws(()=>assertRouteDataScope(kiloRoute,{dataClass:"public-source-and-synthetic-only",runtimeMode:"production-runtime"}),/Experimental or trial-only/);

  const dir=mkdtempSync(join(tmpdir(),"ai-org-scope-test-"));
  try {
    const eligFile=join(dir,"elig.json"), outFile=join(dir,".env");
    writeFileSync(eligFile,JSON.stringify(receipt));
    assert.throws(()=>prepareWorkerProviderFromFiles(kilo,eligFile,outFile,{
      QUALIFICATION_ROUTE:kilo,QUALIFICATION_FIXTURE:"kiran-v1",TOOL_MODE:"readonly",
      GITHUB_REPOSITORY:"appsworld2027/parent-plus-ai-org",GITHUB_WORKFLOW:"Role qualification (synthetic, read only)",
      GITHUB_EVENT_NAME:"workflow_dispatch",AI_ORG_DATA_CLASS:"private-or-confidential"
    }),/prohibit private/);

    // Missing/unknown TOOL_MODE and bare kilo routes without dataClass must also fail closed.
    const bareKiloFile=join(dir,"bare-kilo.json");
    writeFileSync(bareKiloFile,JSON.stringify({eligibleRoutes:[{
      id:kilo,provider:"kilo",modelId:kilo.slice(5),modelFamily:"nemotron",
      baseUrl:"https://ai-gateway.kilo.ai/api/v1",apiFormat:"openai_chat",
      adapter:"free-claude-code@6.19.56",adapterArtifactSha256:"aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f",
      billingGuard:"provider-enforced-no-charge",paidFallback:false,zeroChargeVerified:true,termsVerified:true,
      observedIdentity:kilo.slice(5),toolCallingQualified:true,adapterQualified:true,
      adapterObservedIdentity:kilo.slice(5),apiKeyRequired:false
    }]}));
    assert.throws(()=>prepareWorkerProviderFromFiles(kilo,bareKiloFile,outFile,{}),/synthetic-only/);
    const trialKiloFile=join(dir,"trial-kilo.json");
    writeFileSync(trialKiloFile,JSON.stringify({eligibleRoutes:[{...kiloRoute,qualificationOnly:false}]}));
    assert.throws(()=>prepareWorkerProviderFromFiles(kilo,trialKiloFile,outFile,{}),/Experimental or trial-only/);
    assert.throws(()=>prepareWorkerProviderFromFiles(kilo,trialKiloFile,outFile,{TOOL_MODE:"unknown"}),/Experimental or trial-only/);
  } finally { rmSync(dir,{recursive:true,force:true}); }

  const pausedPrivate=route({labels:["ai:build"],engines:{free:true},freeProviders:{groq:true,kilo:true},workerRouting:{...receipt,settings:{}},syntheticQualification:true,qualificationRoute:kilo,dataClass:"private-or-confidential"});
  assert.equal(pausedPrivate.action,"pause");
  const forgedPrivateRoute={...receipt,eligibleRoutes:receipt.eligibleRoutes.map(r=>r.id===kilo?{...r,privateOrCustomerData:true}:r)};
  assert.equal(route({labels:["ai:build"],engines:{free:true},freeProviders:{groq:true,kilo:true},workerRouting:{...forgedPrivateRoute,settings:{}},syntheticQualification:true,qualificationRoute:kilo}).action,"pause");
  assert.equal(route({labels:["ai:build"],engines:{free:true},freeProviders:{kilo:true},workerRouting:{eligibleModels:[kilo],eligibleRoutes:[{...kiloRoute,qualificationOnly:false,privateOrCustomerData:true}],settings:{}}}).action,"pause");
});

test("OpenRouter explicit qualification rechecks the fixed public catalog and rejects priced, malformed or redirected routes", async ()=>{
  const model="google/gemma-4-31b-it:free", routeId="openrouter/"+model;
  const groq="groq/openai/gpt-oss-120b";
  const raw=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,providers:[makeProviderEntry("groq",[groq])]});
  const entry={...makeProviderEntry("openrouter",[routeId]),baseUrl:"https://openrouter.ai/api/v1"};
  const scoped=JSON.stringify({schema:"ai-org-multi-provider-eligibility/v1",paidFallback:false,scope:"synthetic-role-qualification-only",providers:[entry]});
  const receipt=checkQualificationWorkerEligibility(raw,scoped,routeId,now);
  const tokenless={id:model,pricing:{prompt:"0",completion:"0",request:"0"},supported_parameters:["tools","tool_choice"]};
  const response=entries=>async(url,init)=>{
    assert.equal(url,"https://openrouter.ai/api/v1/models");
    assert.equal(init.method,"GET");assert.equal(init.headers.Authorization,undefined);assert.equal(init.redirect,"error");
    return {ok:true,json:async()=>({data:entries})};
  };
  assert.equal((await verifyCurrentQualificationRoute(routeId,receipt,response([tokenless]))).currentCatalogZero,true);
  for(const entries of [[],[tokenless,tokenless],[{...tokenless,pricing:{...tokenless.pricing,request:"0.05"}}],[{...tokenless,supported_parameters:["tools"]}]]) {
    await assert.rejects(verifyCurrentQualificationRoute(routeId,receipt,response(entries)),/catalog/i);
  }
  const bad={...receipt,eligibleRoutes:receipt.eligibleRoutes.map(r=>r.id===routeId?{...r,baseUrl:"https://api.openrouter.example/v1"}:r)};
  await assert.rejects(verifyCurrentQualificationRoute(routeId,bad,async()=>{throw Error("must not call")}),/fixed/);
});
