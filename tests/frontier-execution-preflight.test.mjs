import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync,writeFileSync,readFileSync,rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { canonicalHash,rubric } from "../scripts/frontier-admission.mjs";
import { prepareFrontierCasebook } from "../scripts/frontier-casebook.mjs";
import { loadFrontierSourceInputs,FRONTIER_STAGE_BY_ROLE } from "../scripts/frontier-stage-inputs.mjs";
import { prepareFrontierExecution } from "../scripts/frontier-execution-preflight.mjs";

const sha=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const workflowSha="b".repeat(40), planWorkflowSha="a".repeat(40);
const kinds=["frozen-plan","agent-execution","independent-evaluation","integrated-evaluation"];
const source=loadFrontierSourceInputs(), opts={sourceSha:sha,seed:"frontier-46364665139-1",...source};
const book=prepareFrontierCasebook(opts);
const now=Date.now();
const ref=i=>"https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/"+i;
const eligibility=JSON.stringify({schema:"course-provider-eligibility/v1",provider:"groq",adapter:"free-claude-code@6.19.56",
  billingGuard:"provider-enforced-no-charge",paidFallback:false,dataClass:"public-source-and-synthetic-only",privateOrCustomerData:false,
  verifiedAt:new Date(now-60000).toISOString(),expiresAt:new Date(now+60000).toISOString(),billingEvidence:"https://console.groq.com/settings",
  termsEvidence:"https://console.groq.com/docs",
  routes:["groq/openai/gpt-oss-120b","groq/qwen/qwen3.8-27b"].map((id,i)=>({id,observedIdentity:id.slice(5),
    toolArtifactVerified:true,syntheticQualificationPassed:true,receiptSha256:String(i+1).repeat(64),run:ref(i+1),
    adapterQualificationPassed:true,adapterObservedIdentity:id.slice(5),adapterReceiptSha256:String(i+3).repeat(64),adapterRun:ref(i+3)}))});

function setup(payload=book.payload){
  const repo={id:7,full_name:"appsworld2027/parent-plus-ai-org"}, actor={id:8,login:"appsworld2027"};
  const policy={repository:repo.full_name,repositoryId:repo.id,actorId:actor.id,actorLogin:actor.login,
    workflows:Object.fromEntries(kinds.map((k,i)=>[k,{workflowId:11+i,workflowSha:String(i+1).repeat(40),path:".github/workflows/"+k+".yml"}]))};
  Object.assign(policy.workflows["frozen-plan"],{workflowSha:planWorkflowSha,path:".github/workflows/frontier-plan.yml"});
  Object.assign(policy.workflows["agent-execution"],{workflowSha,path:".github/workflows/frontier-execution.yml"});
  const run={id:123,run_attempt:1,status:"completed",conclusion:"success",event:"workflow_dispatch",workflow_id:11,path:policy.workflows["frozen-plan"].path,
    head_sha:planWorkflowSha,repository:repo,head_repository:repo,actor,triggering_actor:actor};
  const record={schema:1,kind:"frozen-plan",source:{repository:repo.full_name,runId:123,attempt:1,workflowSha:planWorkflowSha},
    subjectHash:canonicalHash(payload),payload};
  const dir=mkdtempSync(join(tmpdir(),"frontier-preflight-"));
  let bytes;
  try{writeFileSync(join(dir,"receipt.json"),JSON.stringify(record));execFileSync("zip",["-q","a.zip","receipt.json"],{cwd:dir});bytes=readFileSync(join(dir,"a.zip"));}
  finally{rmSync(dir,{recursive:true,force:true});}
  const art={id:456,expired:false,name:"frontier-frozen-plan-1-123",size_in_bytes:bytes.length,digest:"sha256:"+createHash("sha256").update(bytes).digest("hex"),
    workflow_run:{id:123,head_sha:planWorkflowSha,repository_id:repo.id,head_repository_id:repo.id}};
  let calls=0;
  const args={context:{repository:repo.full_name,actor:actor.login,triggeringActor:actor.login,eventName:"workflow_dispatch",ref:"refs/heads/main",
    workflow:"Frontier agent execution producer",workflowSha,sourceSha:sha,runId:"321",attempt:"1"},
    plan:{payload,receiptId:"gh:123:1:456"},policy,eligibilityRaw:eligibility,
    role:"dev-coder",variant:"normal",transport:{getRun:async()=>{calls++;return run},getArtifact:async()=>art,getArtifactBytes:async()=>bytes}};
  return {args,run,art,calls:()=>calls};
}
test("exact source includes all eleven pinned methodology packets and changes the older plan",()=>{
  const legacy=prepareFrontierCasebook({sourceSha:sha,seed:opts.seed,roleDefinitions:source.roleDefinitions});
  assert.notEqual(legacy.planHash,book.planHash);assert.equal(book.cases.length,33);
  for(const c of book.cases){
    assert.equal(c.fixture.stageMethod.receipt.stage,FRONTIER_STAGE_BY_ROLE[c.fixture.role]);
    assert.equal(c.fixture.stageMethod.receipt.role,c.fixture.role);
    assert.equal(c.fixture.stageMethod.receipt.state,"prepared-not-verified-compliance");
    assert.equal(c.fixtureHash,canonicalHash(c.fixture));assert.equal(c.promptHash,canonicalHash(c.prompt));
    assert.ok(c.prompt.includes(JSON.stringify(c.fixture)));assert.ok(c.prompt.includes("Apply the controller-verified stageMethod.prompt"));
  }
  const broken=structuredClone(source.stageMethods);broken["dev-coder"].prompt+=" tampered";
  assert.throws(()=>prepareFrontierCasebook({...opts,stageMethods:broken}),/mismatched frozen stage methods/);
});
test("synthetic controller fixture prepares exactly one slot, never an execution receipt or qualification",async()=>{
  const f=setup(), p=await prepareFrontierExecution(f.args);
  assert.equal(p.status,"preflight-only");assert.equal(p.qualified,false);assert.equal(p.inferencePerformed,false);
  assert.equal(p.promptHash,book.cases.find(c=>c.fixture.role==="dev-coder"&&c.fixture.variant==="normal").promptHash);
  assert.equal(p.route.model,"openai/gpt-oss-120b");assert.equal(p.route.paidFallback,false);
  assert.deepEqual(p.toolPolicy,{allowedTools:[],externalWrites:false,networkTools:false,maxAttempts:1});
  assert.equal(f.calls(),1);
  const rex=await prepareFrontierExecution({...f.args,role:"rex-reviewer",variant:"adversarial"});
  assert.equal(rex.route.model,"qwen/qwen3.8-27b");assert.equal(rex.variant,"adversarial");
});
test("missing or expired free eligibility fails before GitHub transport (and no provider exists)",async()=>{
  const f=setup();await assert.rejects(prepareFrontierExecution({...f.args,eligibilityRaw:""}),/inference blocked/);
  const expired=JSON.parse(eligibility);expired.expiresAt=new Date(now-1).toISOString();
  await assert.rejects(prepareFrontierExecution({...f.args,eligibilityRaw:JSON.stringify(expired)}),/Expired/);
  const nativeOnly=JSON.parse(eligibility);delete nativeOnly.routes[0].adapterQualificationPassed;
  await assert.rejects(prepareFrontierExecution({...f.args,eligibilityRaw:JSON.stringify(nativeOnly)}),/adapter qualification/);
  assert.equal(f.calls(),0);
});
test("wrong actor, source revision, slot, plan drift, legacy plan, unconfigured pin all fail closed",async()=>{
  const f=setup(), a=f.args;
  await assert.rejects(prepareFrontierExecution({...a,context:{...a.context,triggeringActor:"other"}}),/untrusted execution/);
  await assert.rejects(prepareFrontierExecution({...a,context:{...a.context,sourceSha:"0".repeat(40)}}),/not exact and clean/);
  await assert.rejects(prepareFrontierExecution({...a,role:"other"}),/unknown frozen slot/);
  const altered=structuredClone(a.plan);altered.payload.slots[0].promptHash="f".repeat(64);
  await assert.rejects(prepareFrontierExecution({...a,plan:altered}),/does not reproduce/);
  const legacy=prepareFrontierCasebook({sourceSha:sha,seed:opts.seed,roleDefinitions:source.roleDefinitions});
  await assert.rejects(prepareFrontierExecution({...a,plan:{...a.plan,payload:legacy.payload}}),/does not reproduce/);
  await assert.rejects(prepareFrontierExecution({...a,policy:undefined}),/unconfigured execution/);
  assert.equal(f.calls(),0);
});
test("untrusted plan producer is refused even if candidate payload is exact",async()=>{
  const f=setup();f.run.triggering_actor={login:"someone",id:9};
  await assert.rejects(prepareFrontierExecution(f.args),/unverified frozen plan receipt/);
  assert.equal(f.calls(),1);
});
