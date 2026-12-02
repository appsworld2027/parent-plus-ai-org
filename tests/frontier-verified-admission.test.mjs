import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync,writeFileSync,readFileSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { canonicalHash,rubric,rubricHash } from "../scripts/frontier-admission.mjs";
import { assessVerifiedFrontierAdmission,prepareIndependentFrontierEvaluation,prepareIntegratedFrontierEvaluation } from "../scripts/frontier-verified-admission.mjs";

const H=s=>createHash("sha256").update(s).digest("hex");
const kinds=["frozen-plan","agent-execution","independent-evaluation","integrated-evaluation"];
const checks=keys=>Object.fromEntries(keys.map(k=>[k,{verdict:"pass",reason:"Synthetic unit-test control",evidenceHash:H(k)}]));
function zipRecord(record){
  const dir=mkdtempSync(join(tmpdir(),"frontier-verified-test-"));
  try{
    writeFileSync(join(dir,"receipt.json"),JSON.stringify(record));
    execFileSync("zip",["-q","artifact.zip","receipt.json"],{cwd:dir});
    return readFileSync(join(dir,"artifact.zip"));
  }finally{rmSync(dir,{recursive:true,force:true});}
}
function selectedHash(runs){
  const sorted=[...runs].sort((a,b)=>{
    const left=a.execution.role+"/"+a.execution.variant,right=b.execution.role+"/"+b.execution.variant;
    return left<right?-1:left>right?1:0;
  });
  return canonicalHash(sorted.map(r=>({role:r.execution.role,variant:r.execution.variant,runId:r.execution.runId,
    executionHash:canonicalHash(r.execution),evaluationHash:canonicalHash(r.evaluation),
    executionReceiptId:r.executionReceiptId,evaluationReceiptId:r.evaluationReceiptId})));
}
function fixture(count=33,integrated=true){
  const repository="appsworld2027/parent-plus-ai-org", repo={id:7,full_name:repository},
    actor={id:8,login:"appsworld2027"};
  const policy={repository,repositoryId:repo.id,actorId:actor.id,actorLogin:actor.login,
    workflows:Object.fromEntries(kinds.map((k,i)=>[k,{workflowId:100+i,path:".github/workflows/"+k+".yml",workflowSha:String(i+1).repeat(40)}]))};
  const plan={schema:1,scope:rubric.scope,rubricHash,sourceSha:"a".repeat(40),seed:"verified-frontier-test-20261202",
    slots:rubric.roles.flatMap(r=>rubric.variants.map(v=>({role:r.role,variant:v,
      fixtureHash:H(r.role+"/"+v+"/fixture"),promptHash:H(r.role+"/"+v+"/prompt")})))};
  const planHash=canonicalHash(plan);
  const runMetadata=new Map(),artifacts=new Map(),archiveById=new Map();
  const receipt=(kind,runId,payload)=>{
    const pin=policy.workflows[kind], artifactId=1000+runId;
    const record={schema:1,kind,source:{repository,runId,attempt:1,workflowSha:pin.workflowSha},
      subjectHash:canonicalHash(payload),payload};
    // ZIP and SHA are generated independently from the declared subject reference.
    const zip=zipRecord(record);
    runMetadata.set(runId,{id:runId,run_attempt:1,status:"completed",conclusion:"success",
      event:"workflow_dispatch",head_branch:"main",workflow_id:pin.workflowId,path:pin.path,head_sha:pin.workflowSha,
      repository:repo,head_repository:repo,actor,triggering_actor:actor});
    artifacts.set(artifactId,{id:artifactId,expired:false,name:"frontier-"+kind+"-1-run"+runId,
      size_in_bytes:zip.length,digest:"sha256:"+H(zip),workflow_run:{head_branch:"main",id:runId,head_sha:pin.workflowSha,
        repository_id:repo.id,head_repository_id:repo.id}});
    archiveById.set(artifactId,zip);
    return "gh:"+runId+":1:"+artifactId;
  };
  const bundle={plan:{payload:plan,receiptId:receipt("frozen-plan",1,plan)},runs:[]};
  for(const [i,s] of plan.slots.slice(0,count).entries()){
    const exec=10+i,review=100+i;
    const execution={schema:1,scope:rubric.scope,kind:"actual-model-artifact",planHash,sourceSha:plan.sourceSha,...s,
      runId:"execution:"+exec+":1",agentInstance:"frontier:"+s.role+":"+exec,provider:"fictional-builder",
      model:"vendor/model-a",modelFamily:"builder-family",routeReceiptHash:H("route-"+i),toolReceiptHash:H("tools-"+i),
      artifactHash:H("artifact-"+i),attemptHistoryHash:H("attempt-"+i)};
    const evaluation={schema:1,executionHash:canonicalHash(execution),evaluatorId:"workflow:102",
      evaluatorRunId:"evaluation:"+review+":1",mode:"independent-free-model",
      reviewerRoute:{provider:"fictional-reviewer",model:"other/model-b",modelFamily:"reviewer-family",
        routeReceiptHash:H("review-route-"+i)},
      checks:checks(rubric.roles.find(r=>r.role===s.role).checks.map(c=>c.id)),hardGates:checks(rubric.hardGates)};
    bundle.runs.push({execution,evaluation,executionReceiptId:receipt("agent-execution",exec,execution),
      evaluationReceiptId:receipt("independent-evaluation",review,evaluation)});
  }
  if(integrated){
    const payload={schema:1,scope:rubric.scope,planHash,sourceSha:plan.sourceSha,
      artifactHash:H("integration"),runIds:bundle.runs.map(r=>r.execution.runId),evaluationRunId:"integration:200:1",
      selectedEvidenceHash:selectedHash(bundle.runs),checks:checks(rubric.integratedGates)};
    bundle.integrated={payload,receiptId:receipt("integrated-evaluation",200,payload)};
  }
  const result={bundle,runMetadata,artifacts,archiveById,calls:0,policy,receipt};
  const transport={getRun:async id=>{result.calls++;return runMetadata.get(id);},getArtifact:async id=>artifacts.get(id),
    getArtifactBytes:async id=>archiveById.get(id)};
  result.context={policy,transport,expectedSourceSha:plan.sourceSha,expectedPlanHash:planHash};
  result.producerContext={repository,actor:actor.login,actorId:actor.id,triggeringActor:actor.login,triggeringActorId:actor.id,
    eventName:"workflow_dispatch",ref:"refs/heads/main",workflowId:policy.workflows["independent-evaluation"].workflowId,
    workflowPath:policy.workflows["independent-evaluation"].path,workflowSha:policy.workflows["independent-evaluation"].workflowSha,
    sourceSha:plan.sourceSha,runId:300,attempt:1};
  return result;
}
test("all 68 authoritative receipt doubles and actual rubric compose; never certify production",async()=>{
  const x=fixture();
  const r=await assessVerifiedFrontierAdmission(x.bundle,x.context);
  assert.equal(r.status,"eligible-for-independent-review");
  assert.equal(r.counts.eligible,33);
  assert.equal(r.receiptVerification.verifiedCount,68);
  assert.equal(r.receiptVerification.status,"verified");
  assert.equal(r.productionReady,false);
  assert.equal(r.qualityEquivalence,"not-established");
});
test("unadopted or changed source and plan never fetch receipts",async()=>{
  for(const mutate of [x=>delete x.context.expectedPlanHash,x=>x.context.expectedSourceSha="b".repeat(40),
    x=>x.context.expectedPlanHash=H("other-plan"),x=>x.bundle.plan.payload.sourceSha="c".repeat(40)]){
    const x=fixture(1,false);mutate(x);
    const r=await assessVerifiedFrontierAdmission(x.bundle,x.context);
    assert.equal(r.receiptVerification.status,"blocked");assert.equal(x.calls,0);assert.equal(r.counts.eligible,0);
  }
});
test("exact execution and reviewer run/attempt IDs, source, artifact slot and distinct family enforced",async()=>{
  for(const mutate of [
    x=>x.bundle.runs[0].execution.runId="execution:10:2",
    x=>x.bundle.runs[0].execution.agentInstance="some-other-agent",
    x=>x.bundle.runs[0].execution.fixtureHash=H("other-fixture"),
    x=>x.bundle.runs[0].evaluation.evaluatorRunId="evaluation:100:2",
    x=>x.bundle.runs[0].evaluation.evaluatorId="candidate-claimed-reviewer",
    x=>x.bundle.runs[0].evaluation.reviewerRoute.modelFamily="BUILDER-FAMILY",
    x=>x.bundle.runs[0].evaluation.reviewerRoute.model="VENDOR/MODEL-A",
    x=>x.bundle.runs[0].evaluation.reviewerRoute.routeReceiptHash=x.bundle.runs[0].execution.routeReceiptHash,
    x=>x.bundle.runs[0].evaluation.mode="independent-human"
  ]){
    const x=fixture(1,false);mutate(x);
    x.bundle.runs[0].evaluation.executionHash=canonicalHash(x.bundle.runs[0].execution);
    const r=await assessVerifiedFrontierAdmission(x.bundle,x.context);
    assert.equal(r.receiptVerification.status,"blocked");assert.equal(x.calls,0);assert.equal(r.counts.eligible,0);
  }
});
test("same actual GitHub run/archive cannot be inflated into a second variant",async()=>{
  const x=fixture(2,false);
  x.bundle.runs[1].executionReceiptId=x.bundle.runs[0].executionReceiptId;
  const e=x.bundle.runs[1].execution;e.runId=x.bundle.runs[0].execution.runId;e.agentInstance="frontier:"+e.role+":10";
  x.bundle.runs[1].evaluation.executionHash=canonicalHash(e);
  const r=await assessVerifiedFrontierAdmission(x.bundle,x.context);
  assert.equal(r.receiptVerification.status,"blocked");assert.equal(x.calls,0);assert.equal(r.counts.eligible,0);
});
test("archive digest forgery, reviewer workflow mismatch, and altered assessment cannot admit",async()=>{
  for(const mutate of [
    x=>x.artifacts.get(1100).digest="sha256:"+H("forged"),
    x=>x.runMetadata.get(100).workflow_id=101,
    x=>x.bundle.runs[0].evaluation.checks.c1.reason="candidate tamper"
  ]){
    const x=fixture(1,false);mutate(x);
    const r=await assessVerifiedFrontierAdmission(x.bundle,x.context);
    assert.equal(r.receiptVerification.status,"incomplete");assert.equal(r.counts.eligible,0);
    assert.notEqual(r.status,"eligible-for-independent-review");
  }
});
test("missing independent receipt cannot be replaced by candidate's verified flag or fake policy",async()=>{
  const x=fixture(1,false);
  x.bundle.verified=true;x.bundle.policy=x.policy;x.artifacts.delete(1100);
  const r=await assessVerifiedFrontierAdmission(x.bundle,x.context);
  assert.equal(r.counts.eligible,0);
  const noTrust=await assessVerifiedFrontierAdmission(x.bundle);
  assert.equal(noTrust.receiptVerification.status,"blocked");
});
test("independent producer preflight binds authentic execution and frozen plan, emits no receipt",async()=>{
  const x=fixture(1,false);
  const r=await prepareIndependentFrontierEvaluation({context:x.producerContext,plan:x.bundle.plan,
    run:x.bundle.runs[0],trustedContext:x.context});
  assert.equal(r.status,"independent-evaluation-preflight-only");
  assert.equal(r.executionHash,canonicalHash(x.bundle.runs[0].execution));
  assert.equal(r.artifactHash,x.bundle.runs[0].execution.artifactHash);
  assert.equal(r.requiredCriteria.length,8);assert.equal(r.requiredHardGates.length,10);
  assert.equal(r.qualified,false);assert.equal(r.inferencePerformed,false);assert.equal(r.trustedReceipt,false);
});
test("producer blocks untrusted actor, workflow, source, self-run, and unverified execution before scoring",async()=>{
  for(const mutate of [
    x=>x.producerContext.actorId=999,x=>x.producerContext.triggeringActor="other",
    x=>x.producerContext.workflowId=101,x=>x.producerContext.workflowSha="f".repeat(40),
    x=>x.producerContext.sourceSha="b".repeat(40),x=>x.producerContext.runId=10,
    x=>x.artifacts.get(1010).digest="sha256:"+H("wrong")
  ]){
    const x=fixture(1,false);mutate(x);
    await assert.rejects(prepareIndependentFrontierEvaluation({context:x.producerContext,plan:x.bundle.plan,
      run:x.bundle.runs[0],trustedContext:x.context}));
  }
});

test("integrated producer preflight needs all 33 exact independently evaluated roles and emits no receipt",async()=>{
  const x=fixture(33,false), pin=x.policy.workflows["integrated-evaluation"];
  const context={...x.producerContext,workflowId:pin.workflowId,workflowPath:pin.path,workflowSha:pin.workflowSha};
  const args={context,plan:x.bundle.plan,runs:x.bundle.runs,trustedContext:x.context};
  const result=await prepareIntegratedFrontierEvaluation(args);
  assert.equal(result.status,"integrated-evaluation-preflight-only");
  assert.equal(result.selected.length,33);assert.equal(result.requiredIntegratedGates.length,15);
  assert.equal(result.trustedReceipt,false);assert.equal(result.productionReady,false);
  assert.equal(result.selected.find(r=>r.runId===x.bundle.runs[0].execution.runId).executionHash,
    canonicalHash(x.bundle.runs[0].execution));
  assert.equal(result.selectedEvidenceHash,selectedHash(x.bundle.runs));
  await assert.rejects(prepareIntegratedFrontierEvaluation({...args,runs:args.runs.slice(0,32)}),/all-33/);
  await assert.rejects(prepareIntegratedFrontierEvaluation({...args,context:{...context,runId:10}}),/reuses-role-run/);
  x.artifacts.get(1100).digest="sha256:"+H("forged");
  await assert.rejects(prepareIntegratedFrontierEvaluation(args),/unverified-or-ineligible/);
});

test("authentic new independent verdict on the same execution cannot replay old integrated receipt",async()=>{
  const x=fixture(), oldRunIds=[...x.bundle.integrated.payload.runIds], first=x.bundle.runs[0];
  // Produce a separately authenticated later independent evaluation, not merely
  // an altered candidate object. The execution and every integrated runId stays unchanged.
  first.evaluation.evaluatorRunId="evaluation:500:1";
  first.evaluation.checks.c1.reason="Later independent evaluation with new evidence";
  first.evaluation.checks.c1.evidenceHash=H("new independent evidence");
  first.evaluationReceiptId=x.receipt("independent-evaluation",500,first.evaluation);
  assert.deepEqual(x.bundle.runs.map(r=>r.execution.runId),oldRunIds);
  const held=await assessVerifiedFrontierAdmission(x.bundle,x.context);
  assert.equal(held.receiptVerification.status,"blocked");assert.equal(held.counts.eligible,0);
  assert.equal(x.calls,0);
  // Recompute and independently publish a fresh integrated receipt bound to
  // all selected evidence; reordering the input must not change the digest.
  x.bundle.integrated.payload.selectedEvidenceHash=selectedHash(x.bundle.runs);
  x.bundle.integrated.payload.evaluationRunId="integration:600:1";
  x.bundle.integrated.receiptId=x.receipt("integrated-evaluation",600,x.bundle.integrated.payload);
  x.bundle.runs.reverse();
  const refreshed=await assessVerifiedFrontierAdmission(x.bundle,x.context);
  assert.equal(refreshed.status,"eligible-for-independent-review");
  assert.equal(refreshed.receiptVerification.verifiedCount,68);
  assert.equal(refreshed.productionReady,false);
});

