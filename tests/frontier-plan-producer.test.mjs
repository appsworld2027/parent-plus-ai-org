import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalHash, rubric } from "../scripts/frontier-admission.mjs";
import { createFrontierPlanReceipt, validateFrontierPlanProducerContext } from "../scripts/frontier-plan-producer.mjs";

const exec=promisify(execFile);
const shaA="a".repeat(40),shaB="b".repeat(40);
const context=(overrides={})=>({repository:"appsworld2027/parent-plus-ai-org",eventName:"workflow_dispatch",
  actor:"appsworld2027",ref:"refs/heads/main",workflow:"Frontier frozen plan producer",
  workflowSha:shaB,sourceRef:"refs/heads/integration/all-branches-20261130",sourceSha:shaA,
  runId:"46362236234",attempt:"1",...overrides});
const roles=()=>Object.fromEntries(rubric.roles.map(({role})=>[role,"Synthetic role definition for "+role]));

test("frozen plan receipt binds separate workflow/source SHAs, unique run seed and all 33 slots",()=>{
  const result=createFrontierPlanReceipt({context:context(),roleDefinitions:roles()});
  const r=result.receipt;
  assert.deepEqual(Object.keys(r).sort(),["kind","payload","schema","source","subjectHash"].sort());
  assert.deepEqual(Object.keys(r.source).sort(),["repository","runId","attempt","workflowSha"].sort());
  assert.equal(r.schema,1);assert.equal(r.kind,"frozen-plan");
  assert.equal(r.source.repository,"appsworld2027/parent-plus-ai-org");
  assert.equal(r.source.runId,46362236234);assert.equal(r.source.attempt,1);
  assert.equal(r.source.workflowSha,shaB);
  assert.equal(r.payload.sourceSha,shaA);assert.equal(r.payload.seed,"frontier-46362236234-1");
  assert.equal(r.subjectHash,canonicalHash(r.payload));assert.equal(result.planHash,r.subjectHash);
  assert.equal(result.slotCount,33);
  assert.equal(new Set(r.payload.slots.map(x=>x.fixtureHash)).size,33);
  assert.equal(new Set(r.payload.slots.map(x=>x.promptHash)).size,33);
});
test("same run context is deterministic; a new run attempt creates a new seed and plan",()=>{
  const a=createFrontierPlanReceipt({context:context(),roleDefinitions:roles()});
  const b=createFrontierPlanReceipt({context:context(),roleDefinitions:roles()});
  const c=createFrontierPlanReceipt({context:context({attempt:"2"}),roleDefinitions:roles()});
  assert.equal(a.planHash,b.planHash);assert.notEqual(a.planHash,c.planHash);
  assert.notEqual(a.seed,c.seed);
});
test("producer fails closed for pull requests, unauthorized actors, refs, workflow or malformed identities",()=>{
  const invalid=[
    {eventName:"pull_request"},{actor:"someone-else"},{repository:"other/repo"},
    {ref:"refs/heads/feature"},{sourceRef:"refs/heads/main"},{workflow:"wrong workflow"},
    {workflowSha:"bad"},{sourceSha:"bad"},{runId:"0"},{runId:"not-a-number"},{attempt:"0"},{attempt:"1.5"}
  ];
  for(const change of invalid)assert.throws(()=>validateFrontierPlanProducerContext(context(change)),/untrusted frozen-plan producer context/);
});
test("producer requires all eleven canonical role definitions",()=>{
  const incomplete=roles();delete incomplete["sam-release"];
  assert.throws(()=>createFrontierPlanReceipt({context:context(),roleDefinitions:incomplete}),/all eleven canonical role definitions/);
  assert.throws(()=>createFrontierPlanReceipt({context:context()}),/all eleven canonical role definitions/);
});
test("CLI writes exactly one canonical receipt from the checked-out source and never invokes a model",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"frontier-plan-producer-"));
  try{
    const output=join(dir,"receipt.json");
    const {stdout:sourceHead}=await exec("git",["rev-parse","HEAD"]);
    const sourceSha=sourceHead.trim();
    const {stdout}=await exec(process.execPath,["scripts/frontier-plan-producer.mjs",output],{
      env:{...process.env,GITHUB_REPOSITORY:"appsworld2027/parent-plus-ai-org",GITHUB_EVENT_NAME:"workflow_dispatch",
        GITHUB_ACTOR:"appsworld2027",GITHUB_REF:"refs/heads/main",GITHUB_WORKFLOW:"Frontier frozen plan producer",
        GITHUB_SHA:shaB,FRONTIER_SOURCE_REF:"refs/heads/integration/all-branches-20261130",
        FRONTIER_SOURCE_SHA:sourceSha,GITHUB_RUN_ID:"46362236234",GITHUB_RUN_ATTEMPT:"1"}
    });
    const receipt=JSON.parse(await readFile(output,"utf8"));
    assert.equal(receipt.kind,"frozen-plan");assert.equal(receipt.source.workflowSha,shaB);
    assert.equal(receipt.payload.sourceSha,sourceSha);assert.equal(receipt.payload.slots.length,33);
    assert.match(stdout,/frozen-plan-created/);
  } finally {await rm(dir,{recursive:true,force:true});}
});
test("manual workflow is owner-only, main-only and uploads one receipt without secrets or inference",async()=>{
  const workflow=await readFile(new URL("../.github/workflows/frontier-plan.yml",import.meta.url),"utf8");
  assert.match(workflow,/^name: Frontier frozen plan producer/m);
  assert.match(workflow,/workflow_dispatch:/);
  assert.doesNotMatch(workflow,/^\\s*(pull_request|push|schedule):/m);
  assert.ok(workflow.includes("github.repository == 'appsworld2027/parent-plus-ai-org'"));
  assert.ok(workflow.includes("github.actor == 'appsworld2027'"));
  assert.ok(workflow.includes("github.ref == 'refs/heads/main'"));
  assert.ok(workflow.includes("integration/all-branches-20261130"));
  assert.ok(workflow.includes("frontier-frozen-plan-${{ github.run_attempt }}-${{ github.run_id }}"));
  assert.ok(workflow.includes("path: ${{ runner.temp }}/frontier-plan/receipt.json"));
  assert.ok(workflow.includes("actions/upload-artifact@v4"));
  assert.ok(workflow.includes("retention-days: 30"));
  assert.ok(workflow.includes("persist-credentials: false"));
  assert.doesNotMatch(workflow,/secrets\\./i);
});
function execFileSyncGitHead(){
  return process.env.GITHUB_SHA_FOR_TEST_SOURCE??"a".repeat(40);
}
