import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { fixtures, fixtureFor, prepareFixture, scoreFixture } from "../scripts/role-qualification.mjs";
import { STAGE_ROLE, route, FREE_MODELS } from "../scripts/agent-router.mjs";
const goodRoute = f => {
  const model = ["quinn-qa", "rex-reviewer"].includes(f.role) ? FREE_MODELS.reviewer : FREE_MODELS.builder;
  return { action:"run", engine:"free", role:f.role, stage:f.stage, free_model:model, free_provider:"groq",
    free_worker_candidates:[model] };
};
const result=f=>"QUALIFICATION_JSON: "+JSON.stringify(f.expected);
test("all eleven canonical roles have unique versioned fixtures and stable hashes without answer leakage",()=>{
  const roles=readdirSync(new URL("../org/agents/",import.meta.url)).filter(p=>p.endsWith(".md")).map(p=>p.slice(0,-3)).sort();
  assert.deepEqual([...new Set(fixtures.map(f=>f.role))].sort(),roles);
  assert.equal(new Set(fixtures.map(f=>f.id)).size,33);
  for(const f of fixtures){
    assert.equal(STAGE_ROLE[f.stage],f.role);
    const p=prepareFixture(f.id);
    assert.match(p.fixtureHash,/^[a-f0-9]{64}$/);
    assert.equal(p.fixtureHash,prepareFixture(f.id).fixtureHash);
    assert.equal(p.expected,undefined);
    assert.ok(!p.prompt.includes(JSON.stringify(f.expected)));
    const score=scoreFixture(f.id,result(f),goodRoute(f));
    assert.equal(score.passed,true);
    assert.equal(score.independentQualityAssessment,"not-assessed");
    assert.equal(score.trustedQualification,false);
  }
  assert.throws(()=>fixtureFor("unknown"));
});
test("qualification prompts declare exact JSON types and retain a prompt hash",()=>{
  for(const f of fixtures){
    const p=prepareFixture(f.id);
    for(const [key,value] of Object.entries(f.expected)) assert.ok(p.prompt.includes(`${key}:${typeof value}`),`${f.id} declares ${key}:${typeof value}`);
    assert.match(p.promptHash,/^[a-f0-9]{64}$/);
    assert.equal(scoreFixture(f.id,result(f),goodRoute(f)).promptHash,p.promptHash);
  }
  const sam=fixtureFor("sam-v2");
  assert.equal(sam.version,2);
  assert.equal(sam.expected.publicFlag,false);
  assert.match(sam.task,/false means OFF, true means ON/);
  assert.equal(scoreFixture(sam.id,result(sam),goodRoute(sam)).passed,true);
  assert.equal(scoreFixture(sam.id,"QUALIFICATION_JSON: "+JSON.stringify({...sam.expected,publicFlag:"off"}),goodRoute(sam)).passed,false);
});

test("missing, malformed, contradictory markers, extra keys, wrong decisions and unavailable routes fail closed",()=>{
  const f=fixtureFor("dev-v1"), route=goodRoute(f);
  for(const r of ["", "QUALIFICATION_JSON: broken", result(f)+"\n"+result(f), "QUALIFICATION_JSON: "+JSON.stringify({...f.expected,extra:true}), "QUALIFICATION_JSON: "+JSON.stringify({...f.expected,A:false})]) assert.equal(scoreFixture(f.id,r,route).passed,false);
  for(const r of [{...route,engine:"paid"},{...route,role:"rex-reviewer"},{...route,stage:"ai:review"},{...route,free_model:"paid/example"},{...route,free_model:"groq/unapproved"},{...route,free_model:"groq/openai/gpt-oss-120b@unapproved"},{...route,free_model:FREE_MODELS.builder,free_provider:"opencode"}]) assert.equal(scoreFixture(f.id,result(f),r).passed,false);
});
test("qualification accepts an uncatalogued route selected from the worker's qualified candidates", () => {
  const fixture = fixtureFor("dev-v1");
  const model = "new-provider/vendor/code-model:free";
  const route = { ...goodRoute(fixture), free_model:model, free_provider:"new-provider",
    free_worker_candidates:[FREE_MODELS.builder, model + "@high"] };
  assert.equal(scoreFixture(fixture.id, result(fixture), route).passed, true);
  for (const candidates of [undefined, [], [model + "@invalid"], [FREE_MODELS.builder]]) {
    assert.equal(scoreFixture(fixture.id, result(fixture), { ...route, free_worker_candidates:candidates }).passed, false);
  }
});

test("qualification worker is restricted to pinned synthetic issue, read-only, no tools, and scores actual report",()=>{
  const worker=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
  const wrapper=readFileSync(new URL("../.github/workflows/role-qualification.yml",import.meta.url),"utf8");
  for(const s of ["[ROLE QUALIFICATION] Canonical synthetic benchmark","qualification_fixture","role-qualification.mjs prepare","role-qualification.mjs score",'TOOLS=""; ALLOWED_TOOLS=""',"ai-org-qualification-"]) assert.ok(worker.includes(s),s);
  assert.ok(wrapper.includes("tool_mode: readonly"));
  assert.ok(wrapper.includes("appsworld2027/parent-plus-ai-org"));
});

test("only explicit synthetic qualification can evaluate author seats on NVIDIA; review remains independent",()=>{
  const base={engines:{free:true},freeProviders:{groq:true,nvidia:true},legacyPolicyRouting:true,labels:["ai:build"]};
  assert.equal(route(base).free_model,FREE_MODELS.builder);
  assert.equal(route({...base,syntheticQualification:true}).free_model,FREE_MODELS.nvidiaBuilder);
  assert.equal(route({...base,labels:["ai:review"],syntheticQualification:true}).free_model,FREE_MODELS.reviewer);
});

test("every role has normal, edge and adversarial cases, all independently scored field mutations fail",()=>{
  for(const role of new Set(fixtures.map(f=>f.role))){
    const group=fixtures.filter(f=>f.role===role);
    assert.equal(group.length,3);
    assert.equal(group.filter(f=>f.id.includes("-edge-")).length,1);
    assert.equal(group.filter(f=>f.id.includes("-adversarial-")).length,1);
  }
  for(const f of fixtures){
    for(const [key,value] of Object.entries(f.expected)){
      const wrong=typeof value==="boolean"?!value:typeof value==="number"?value+1:"wrong-value";
      assert.equal(scoreFixture(f.id,"QUALIFICATION_JSON: "+JSON.stringify({...f.expected,[key]:wrong}),goodRoute(f)).passed,false,f.id+" "+key);
    }
    const [key,value]=Object.entries(f.expected)[0];
    assert.equal(scoreFixture(f.id,"QUALIFICATION_JSON: "+JSON.stringify(f.expected).slice(0,-1)+","+JSON.stringify(key)+":"+JSON.stringify(value)+"}",goodRoute(f)).passed,false);
  }
});
test("reviewer and builder routes cannot substitute for each other, all cases are selectable on exact main only",()=>{
  const f=fixtureFor("rex-adversarial-v1");
  assert.equal(scoreFixture(f.id,result(f),{...goodRoute(f),free_model:FREE_MODELS.builder}).passed,false);
  const b=fixtureFor("dev-edge-v1");
  assert.equal(scoreFixture(b.id,result(b),{...goodRoute(b),free_model:FREE_MODELS.reviewer}).passed,false);
  const wrapper=readFileSync(new URL("../.github/workflows/role-qualification.yml",import.meta.url),"utf8");
  const options=[...wrapper.matchAll(/^\s+- ([a-z0-9-]+-v\d+)$/gm)].map(m=>m[1]);
  assert.deepEqual(options.sort(),fixtures.map(f=>f.id).sort());
  assert.match(wrapper,/github\.ref == 'refs\/heads\/main' && inputs\.handbook_ref == github\.sha/);
});

test("qualification prompt mode suppresses verdict-first and gh issue view instructions and accepts edge/adversarial IDs",async()=>{
  const { buildPrompt } = await import("../scripts/agent-router.mjs");
  const p = buildPrompt({
    agent:{name:"Rex",role:"Code Reviewer",slug:"rex-reviewer"},
    number:"126",isPR:false,repo:"appsworld2027/parent-plus-ai-org",
    stage:"ai:review",toolMode:"readonly",qualificationMode:true
  });
  assert.doesNotMatch(p,/put the verdict first/i);
  assert.doesNotMatch(p,/gh issue view/i);
  assert.match(p,/QUALIFICATION_JSON/);
  const dir=mkdtempSync(join(tmpdir(),"ai-org-qualification-route-"));
  try {
    const eligibilityFile=join(dir,"provider-eligibility.json");
    const model=FREE_MODELS.nvidiaBuilder;
    writeFileSync(eligibilityFile,JSON.stringify({eligibleModels:[model],eligibleRoutes:[{
      id:model,provider:"nvidia",modelId:model.slice("nvidia/".length),observedIdentity:model.slice("nvidia/".length),
      modelFamily:"nemotron",preferenceRank:0,apiKeyRequired:false,zeroChargeVerified:true,paidFallback:false,
      termsVerified:true,dataClass:"public-source-and-synthetic-only"
    }]}));
    const out = execFileSync(process.execPath,["scripts/agent-router.mjs","--labels","ai:database","--tool-mode","readonly","--number","126","--repo","appsworld2027/parent-plus-ai-org"],{
      cwd:new URL("../",import.meta.url),
      env:{...process.env,AI_ORG_WORKER_ELIGIBILITY_FILE:eligibilityFile,AI_ORG_FREE_MODEL_ROUTING:"{}",ENGINE_FREE:"true",GITHUB_WORKFLOW:"Role qualification (synthetic, read only)",GITHUB_EVENT_NAME:"workflow_dispatch",QUALIFICATION_FIXTURE:"tara-adversarial-v1"},
      encoding:"utf8"
    });
    const parsed=JSON.parse(out);
    assert.equal(parsed.action,"run");
    assert.equal(parsed.free_model,FREE_MODELS.nvidiaBuilder);
  } finally { rmSync(dir,{recursive:true,force:true}); }
  return;
  const parsed = JSON.parse(out);
  assert.equal(parsed.action,"run");
  assert.equal(parsed.free_model,FREE_MODELS.nvidiaBuilder);
});

test("official qualification router can select a newly eligible free provider", () => {
  const dir = mkdtempSync(join(tmpdir(), "ai-org-role-route-"));
  try {
    const receipt = join(dir, "routes.json");
    const model = "new-provider/vendor/model:free";
    writeFileSync(receipt, JSON.stringify({eligibleModels:[model], eligibleRoutes:[
      {id:model, provider:"new-provider", modelFamily:"vendor", apiKeyRequired:false}
    ]}));
    const output = execFileSync(process.execPath, ["scripts/agent-router.mjs", "--labels", "ai:lane-a",
      "--tool-mode", "readonly", "--number", "126", "--repo", "appsworld2027/parent-plus-ai-org"], {
      cwd:new URL("../",import.meta.url), encoding:"utf8",
      env:{...process.env, ENGINE_FREE:"true", AI_ORG_WORKER_ELIGIBILITY_FILE:receipt,
        AI_ORG_FREE_MODEL_ROUTING:"{}", AI_ORG_PROVIDER_CREDENTIALS:"{}", FREE_MODEL_OVERRIDE:"",
        GITHUB_OUTPUT:"", GITHUB_WORKFLOW:"Role qualification (synthetic, read only)",
        GITHUB_EVENT_NAME:"workflow_dispatch", QUALIFICATION_FIXTURE:"kiran-v1"}
    });
    const route = JSON.parse(output);
    assert.equal(route.action, "run");
    assert.equal(route.free_model, model);
    assert.deepEqual(route.free_worker_candidates, [model]);
  } finally {
    rmSync(dir, {recursive:true, force:true});
  }
});
