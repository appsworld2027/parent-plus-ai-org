// First executable controller integration: canonical owner-only workflow
// preflights. Do not accept dispatch payload hashes, policy, arbitrary local
// paths, callbacks or model verdicts from candidate data. No inference,
// qualifying receipt, release or promotion is performed at this milestone.
import { execFileSync } from "node:child_process";
import { fileURLToPath,pathToFileURL } from "node:url";
import { mkdir,writeFile } from "node:fs/promises";
import { dirname,resolve } from "node:path";
import { canonicalHash } from "./frontier-admission.mjs";
import { createGitHubReceiptTransport,loadVerifiedFrontierReceipt,loadVerifiedFrontierExecutionEvidence } from "./frontier-receipts.mjs";
import { prepareFrontierCasebook,intakeFrontierArtifact } from "./frontier-casebook.mjs";
import { ARTIFACT_PROTOCOL } from "./frontier-artifact-protocol.mjs";
import { loadFrontierSourceInputs } from "./frontier-stage-inputs.mjs";
import { prepareFrontierExecution } from "./frontier-execution-preflight.mjs";
import { prepareIndependentFrontierEvaluation,prepareIntegratedFrontierEvaluation } from "./frontier-verified-admission.mjs";

const repo="appsworld2027/parent-plus-ai-org", owner="appsworld2027";
const workflows={
  "frozen-plan":"frontier-plan.yml",
  "agent-execution":"frontier-execution.yml",
  "independent-evaluation":"frontier-independent-evaluation.yml",
  "integrated-evaluation":"frontier-integrated-evaluation.yml"
};
const positive=x=>Number.isSafeInteger(x)&&x>0;
const sha40=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const sha64=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const assert=(ok,error)=>{if(!ok)throw Error(error);};

export function validateControllerAdoption(config,kind,runId){
  assert(exact(config,["policy","expectedSourceSha","expectedPlanHash"])&&sha40(config.expectedSourceSha)&&sha64(config.expectedPlanHash),"missing-controller-adoption");
  const p=config.policy;
  assert(p?.repository===repo&&p.actorLogin===owner&&positive(p.actorId)&&positive(p.repositoryId)&&
    exact(p.workflows,Object.keys(workflows))&&
    Object.entries(workflows).every(([k,path])=>positive(p.workflows[k]?.workflowId)&&sha40(p.workflows[k]?.workflowSha)&&
      p.workflows[k]?.path===".github/workflows/"+path)&&
    new Set(Object.values(p.workflows).map(x=>x.workflowId)).size===4&&
    p.workflows["frozen-plan"].workflowSha===config.expectedSourceSha&&
    Object.hasOwn(workflows,kind)&&kind!=="frozen-plan"&&positive(runId),
    "unconfigured-controller-policy");
  return structuredClone(config);
}
export async function prepareProducerContext({config,kind,runId,attempt,workflowSha,sourceSha,transport}){
  const adopted=validateControllerAdoption(config,kind,runId),p=adopted.policy,pin=p.workflows[kind];
  assert(attempt===1&&workflowSha===pin.workflowSha&&sourceSha===adopted.expectedSourceSha&&
    typeof transport?.getRun==="function","invalid-current-producer");
  const run=await transport.getRun(runId);
  assert(run?.id===runId&&run.run_attempt===attempt&&run.event==="workflow_dispatch"&&run.status==="in_progress"&&
    run.head_branch==="main"&&run.head_sha===workflowSha&&run.workflow_id===pin.workflowId&&run.path===pin.path&&
    run.repository?.id===p.repositoryId&&run.head_repository?.id===p.repositoryId&&
    run.repository?.full_name===repo&&run.head_repository?.full_name===repo&&
    run.actor?.login===owner&&run.actor?.id===p.actorId&&run.triggering_actor?.login===owner&&run.triggering_actor?.id===p.actorId,
    "untrusted-current-producer");
  return {repository:repo,actor:owner,actorId:p.actorId,triggeringActor:owner,triggeringActorId:p.actorId,eventName:run.event,
    ref:"refs/heads/main",workflowId:run.workflow_id,workflowPath:run.path,workflowSha,sourceSha,runId,attempt};
}
function checkExactPlan(plan,book,adopted){
  assert(plan.payload.sourceSha===adopted.expectedSourceSha&&plan.payload.artifactProtocol===ARTIFACT_PROTOCOL&&
    canonicalHash(plan.payload)===adopted.expectedPlanHash&&book.planHash===adopted.expectedPlanHash,
    "plan-adoption-or-protocol-mismatch");
}
export function prepareExactCandidateArtifact(book,execution,evidence){
  const item=book.cases.find(c=>c.fixture.role===execution.role&&c.fixture.variant===execution.variant);
  assert(item&&execution.fixtureHash===item.fixtureHash&&execution.promptHash===item.promptHash,"execution-fixture-mismatch");
  const actual=intakeFrontierArtifact(item.fixture,{files:evidence.files});
  assert(actual.artifactHash===execution.artifactHash,"execution-artifact-mismatch");
  return actual.files;
}

async function main(){
  const [kind,out]=process.argv.slice(2);
  assert(out&&Object.hasOwn(workflows,kind)&&kind!=="frozen-plan","invalid-producer-mode");
  const env=process.env, root=fileURLToPath(new URL("../",import.meta.url));
  // Current reviewed workflow checkout, not a caller-selected executable
  // revision. Do not adopt another source until separate workflow/source
  // code loading is explicitly reviewed; re-freeze after changing main.
  const sha=execFileSync("git",["-C",root,"rev-parse","HEAD"],{encoding:"utf8"}).trim();
  assert(sha===env.GITHUB_SHA&&sha===env.FRONTIER_ADOPTED_SOURCE_SHA&&env.GITHUB_EVENT_NAME==="workflow_dispatch"&&
    env.GITHUB_REPOSITORY===repo&&env.GITHUB_REF==="refs/heads/main"&&env.GITHUB_ACTOR===owner&&env.GITHUB_TRIGGERING_ACTOR===owner,
    "wrong-producer-checkout");
  const adoption=JSON.parse(env.FRONTIER_CONTROLLER_ADOPTION||"null");
  const direct=createGitHubReceiptTransport(),cache=new Map();
  // Repeated verification in admission and producer preflight uses the same
  // immutable observation within this invocation; no stale cross-run cache.
  const transport=Object.fromEntries(["getRun","getArtifact","getArtifactBytes"].map(method=>[method,async id=>{
    const key=method+":"+id;
    if(!cache.has(key))cache.set(key,direct[method](id));
    const value=await cache.get(key);
    return Buffer.isBuffer(value)?Buffer.from(value):structuredClone(value);
  }]));
  const context=await prepareProducerContext({config:adoption,kind,runId:Number(env.GITHUB_RUN_ID),
    attempt:Number(env.GITHUB_RUN_ATTEMPT),workflowSha:sha,sourceSha:sha,transport});
  const trust={...adoption,transport};
  const loaded=await loadVerifiedFrontierReceipt({kind:"frozen-plan",receiptId:env.FRONTIER_PLAN_RECEIPT_ID},trust);
  const plan={receiptId:loaded.receiptId,payload:loaded.payload};
  const book=prepareFrontierCasebook({sourceSha:sha,seed:plan.payload.seed,...loadFrontierSourceInputs(),artifactProtocol:ARTIFACT_PROTOCOL});
  checkExactPlan(plan,book,adoption);
  let packet;
  if(kind==="agent-execution"){
    const input={...context,workflow:"Frontier agent execution producer"};
    const preflight=await prepareFrontierExecution({context:input,plan,role:env.FRONTIER_ROLE,variant:env.FRONTIER_VARIANT,
      eligibilityRaw:env.AI_ORG_PROVIDER_ELIGIBILITY,policy:adoption.policy,transport});
    // Deliberately omit prompt and role files from uploaded staging evidence.
    const {prompt,fixture,...safe}=preflight;
    packet=safe;
  }else if(kind==="independent-evaluation"){
    const loadedExecution=await loadVerifiedFrontierExecutionEvidence({receiptId:env.FRONTIER_EXECUTION_RECEIPT_ID,
      evidenceArtifactId:Number(env.FRONTIER_EXECUTION_EVIDENCE_ID)},trust);
    const run={execution:loadedExecution.execution,executionReceiptId:loadedExecution.executionReceiptId};
    prepareExactCandidateArtifact(book,run.execution,loadedExecution.evidence);
    packet=await prepareIndependentFrontierEvaluation({context,plan,run,trustedContext:trust});
  }else{
    const selected=JSON.parse(env.FRONTIER_SELECTED_RECEIPTS||"null");
    assert(Array.isArray(selected)&&selected.length===33&&selected.every(s=>exact(s,["executionReceiptId","evaluationReceiptId"])),"all-33-receipt-pairs-required");
    const runs=[];
    for(const row of selected){
      const execution=await loadVerifiedFrontierReceipt({kind:"agent-execution",receiptId:row.executionReceiptId},trust);
      const evaluation=await loadVerifiedFrontierReceipt({kind:"independent-evaluation",receiptId:row.evaluationReceiptId},trust);
      runs.push({...row,execution:execution.payload,evaluation:evaluation.payload});
    }
    packet=await prepareIntegratedFrontierEvaluation({context,plan,runs,trustedContext:trust});
  }
  const path=resolve(out);
  await mkdir(dirname(path),{recursive:true});
  await writeFile(path,JSON.stringify({...packet,trustedReceipt:false,qualified:false,productionReady:false},null,2)+"\n",{flag:"wx",mode:0o600});
  console.log("Frontier staging preflight completed; no trusted receipt or admission.");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  main().catch(()=>{console.error("Frontier preflight blocked: missing or invalid authenticated inputs, source, evidence or eligibility.");process.exitCode=1;});
