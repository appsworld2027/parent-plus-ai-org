// Compose the existing GitHub Actions receipt verifier and practical artifact
// rubric. Candidate data may reference receipts but cannot select trust pins,
// source/plan adoption, reviewer identity, transport or workflow context.
import { canonicalHash, rubric, rubricHash, assessFrontierAdmission } from "./frontier-admission.mjs";
import { buildVerifiedReceiptIndex } from "./frontier-receipts.mjs";

const REPO="appsworld2027/parent-plus-ai-org";
const sha40=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const sha64=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const provider=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9._-]{0,63}$/.test(x);
const model=x=>typeof x==="string"&&/^[A-Za-z0-9][A-Za-z0-9._:/+-]{0,255}$/.test(x);
const family=x=>typeof x==="string"&&x===x.trim()&&x.length>0&&x.length<=128;
const positive=x=>Number.isSafeInteger(x)&&x>0;
function assert(ok,msg){if(!ok)throw Error(msg);}
function receiptIds(value){
  const m=typeof value==="string"&&/^gh:([1-9]\d{0,15}):([1-9]\d{0,5}):([1-9]\d{0,15})$/.exec(value);
  assert(m,"invalid-github-receipt-id");
  const [run,attempt,artifact]=m.slice(1).map(Number);
  assert([run,attempt,artifact].every(positive),"invalid-github-receipt-id");
  return {run,attempt,artifact};
}
const request=(kind,receiptId,payload)=>({kind,receiptId,subjectHash:canonicalHash(payload)});
function checkPlan(plan,{expectedSourceSha,expectedPlanHash}){
  const p=plan?.payload;
  assert(sha40(expectedSourceSha)&&sha64(expectedPlanHash)&&p?.sourceSha===expectedSourceSha&&
    p.scope===rubric.scope&&p.rubricHash===rubricHash&&canonicalHash(p)===expectedPlanHash,
    "unadopted-source-or-plan");
  receiptIds(plan.receiptId);
}
function verifyExecutionBinding(run,plan){
  const x=run?.execution;
  const ids=receiptIds(run?.executionReceiptId);
  const slot=plan.payload.slots?.find(s=>s.role===x?.role&&s.variant===x?.variant);
  assert(x?.schema===1&&x.kind==="actual-model-artifact"&&x.scope===rubric.scope&&
    x.planHash===canonicalHash(plan.payload)&&x.sourceSha===plan.payload.sourceSha&&
    slot&&x.fixtureHash===slot.fixtureHash&&x.promptHash===slot.promptHash&&
    x.runId==="execution:"+ids.run+":"+ids.attempt&&
    x.agentInstance==="frontier:"+x.role+":"+ids.run&&provider(x.provider)&&model(x.model)&&
    family(x.modelFamily)&&[x.routeReceiptHash,x.toolReceiptHash,x.artifactHash,x.attemptHistoryHash].every(sha64),
    "execution-receipt-run-or-slot-mismatch");
  return ids;
}
function verifyEvaluationBinding(run,policy){
  const x=run.execution,e=run.evaluation, ids=receiptIds(run.evaluationReceiptId);
  const pin=policy?.workflows?.["independent-evaluation"], route=e?.reviewerRoute;
  // Workflow identity is verified by the existing canonical receipt verifier.
  // An arbitrary evaluatorId or distinct display label is not independence.
  assert(e?.schema===1&&e.mode==="independent-free-model"&&
    e.executionHash===canonicalHash(x)&&positive(pin?.workflowId)&&
    e.evaluatorId==="workflow:"+pin.workflowId&&e.evaluatorRunId==="evaluation:"+ids.run+":"+ids.attempt&&
    route&&provider(route.provider)&&model(route.model)&&family(route.modelFamily)&&
    sha64(route.routeReceiptHash)&&route.routeReceiptHash!==x.routeReceiptHash&&
    route.model.toLowerCase()!==x.model.toLowerCase()&&
    route.modelFamily.toLowerCase()!==x.modelFamily.toLowerCase(),
    "independent-evaluator-run-or-route-mismatch");
  return ids;
}
function selectedEvidenceManifest(runs){
  // Stable ASCII role/variant order: the integrated evaluator binds the exact
  // selected independent verdict+receipt, not merely the execution run IDs.
  return runs.map(r=>({role:r.execution.role,variant:r.execution.variant,runId:r.execution.runId,
    executionHash:canonicalHash(r.execution),evaluationHash:canonicalHash(r.evaluation),
    executionReceiptId:r.executionReceiptId,evaluationReceiptId:r.evaluationReceiptId}))
    .sort((a,b)=>{
      const left=a.role+"/"+a.variant,right=b.role+"/"+b.variant;
      return left<right?-1:left>right?1:0;
    });
}
function distinctRequests(requests){
  const seen=new Set(), runs=new Set(), artifacts=new Set();
  for(const r of requests){
    const ids=receiptIds(r.receiptId);
    assert(!seen.has(r.receiptId)&&!runs.has(ids.run)&&!artifacts.has(ids.artifact),
      "duplicate-or-replayed-github-receipt");
    seen.add(r.receiptId);runs.add(ids.run);artifacts.add(ids.artifact);
  }
}
function contextChecked(context,kind,policy,expectedSourceSha){
  const pin=policy?.workflows?.[kind];
  assert(context?.repository===REPO&&context.actorId===policy?.actorId&&
    context.triggeringActorId===policy?.actorId&&context.actor===policy?.actorLogin&&
    context.triggeringActor===policy?.actorLogin&&context.eventName==="workflow_dispatch"&&
    context.ref==="refs/heads/main"&&positive(context.workflowId)&&context.workflowId===pin?.workflowId&&context.workflowPath===pin?.path&&
    context.workflowSha===pin?.workflowSha&&context.sourceSha===expectedSourceSha&&
    sha40(context.workflowSha)&&positive(context.runId)&&positive(context.attempt),
    "untrusted-producer-context");
}
function held(reason){
  return {...assessFrontierAdmission({}),receiptVerification:{status:"blocked",reason,verifiedCount:0}};
}
/**
 * trustedContext is controller-owned: obtain policy pins, adopted frozen source
 * and plan digest, and fixed GitHub transport separately from candidate input.
 * No live provider calls, workflow dispatch, release, or ledger mutation.
 */
export async function assessVerifiedFrontierAdmission(input,trustedContext={}){
  try{
    checkPlan(input?.plan,trustedContext);
    const {policy,transport}=trustedContext;
    assert(Array.isArray(input.runs)&&input.runs.length<=33,"invalid-selected-runs");
    const requests=[request("frozen-plan",input.plan.receiptId,input.plan.payload)];
    for(const run of input.runs){
      verifyExecutionBinding(run,input.plan);
      verifyEvaluationBinding(run,policy);
      requests.push(request("agent-execution",run.executionReceiptId,run.execution),
        request("independent-evaluation",run.evaluationReceiptId,run.evaluation));
    }
    if(input.integrated){
      const ids=receiptIds(input.integrated.receiptId), p=input.integrated.payload;
      assert(p?.evaluationRunId==="integration:"+ids.run+":"+ids.attempt,
        "integrated-evaluator-run-mismatch");
      assert(p.selectedEvidenceHash===canonicalHash(selectedEvidenceManifest(input.runs)),
        "integrated-evaluation-not-bound-to-selected-evidence");
      requests.push(request("integrated-evaluation",input.integrated.receiptId,p));
    }
    distinctRequests(requests);
    const index=await buildVerifiedReceiptIndex(requests,{policy,transport});
    const outcome=assessFrontierAdmission(input,{verifyReceipt:index.verifyReceipt});
    return {...outcome,receiptVerification:{status:index.rejected.length?"incomplete":"verified",
      verifiedCount:index.verifiedCount,rejected:index.rejected}};
  }catch{
    // No errors from untrusted input, GitHub, policy or credentials in output.
    return held("invalid-binding-or-unavailable-trusted-receipt-controller");
  }
}

/**
 * Producer preflight for independently evaluating one authenticated execution.
 * Returns only a controller packet, not a verdict/receipt or permission to
 * infer. An actual producer must load the exact artifact and independently
 * assess the locked criteria using current eligible reviewer-route evidence.
 */
export async function prepareIndependentFrontierEvaluation({context,plan,run,trustedContext}={}){
  checkPlan(plan,trustedContext||{});
  const {policy,transport,expectedSourceSha}=trustedContext;
  contextChecked(context,"independent-evaluation",policy,expectedSourceSha);
  const execIds=verifyExecutionBinding(run,plan);
  assert(context.runId!==execIds.run&&context.runId!==receiptIds(plan.receiptId).run,"self-evaluation-run");
  const requests=[request("frozen-plan",plan.receiptId,plan.payload),
    request("agent-execution",run.executionReceiptId,run.execution)];
  distinctRequests(requests);
  const index=await buildVerifiedReceiptIndex(requests,{policy,transport});
  assert(index.verifiedCount===2&&requests.every(r=>index.verifyReceipt(r)),"unverified-plan-or-execution");
  const x=run.execution;
  return {schema:1,status:"independent-evaluation-preflight-only",qualified:false,inferencePerformed:false,
    trustedReceipt:false,sourceSha:x.sourceSha,planHash:x.planHash,executionHash:canonicalHash(x),
    executionReceiptId:run.executionReceiptId,role:x.role,variant:x.variant,fixtureHash:x.fixtureHash,
    promptHash:x.promptHash,artifactHash:x.artifactHash,evaluatorId:"workflow:"+context.workflowId,
    evaluatorRunId:"evaluation:"+context.runId+":"+context.attempt,
    builderRoute:{provider:x.provider,model:x.model,modelFamily:x.modelFamily,routeReceiptHash:x.routeReceiptHash},
    requiredCriteria:rubric.roles.find(r=>r.role===x.role).checks.map(c=>c.id),
    requiredHardGates:[...rubric.hardGates],policy:{separateEligibleReviewerFamily:true,externalWrites:false}};
}

/**
 * Integrated evaluator preflight: only 33 fully eligible practical slots with
 * independently verified plan+execution+evaluation receipts enter the separate
 * integrated assessment. Its actual fault/recovery evidence is not generated
 * here; the packet cannot serve as a receipt or release verdict.
 */
export async function prepareIntegratedFrontierEvaluation({context,plan,runs,trustedContext}={}){
  checkPlan(plan,trustedContext||{});
  contextChecked(context,"integrated-evaluation",trustedContext.policy,trustedContext.expectedSourceSha);
  assert(Array.isArray(runs)&&runs.length===33,"all-33-selected-runs-required");
  const ids=[plan.receiptId,...runs.flatMap(r=>[r.executionReceiptId,r.evaluationReceiptId])].map(receiptIds);
  assert(ids.every(x=>x.run!==context.runId),"integrated-evaluator-reuses-role-run");
  const result=await assessVerifiedFrontierAdmission({plan,runs},trustedContext);
  assert(result.status==="incomplete"&&result.counts.eligible===33&&result.integrated?.status==="missing"&&
    result.receiptVerification?.verifiedCount===67&&result.receiptVerification.status==="verified",
    "unverified-or-ineligible-role-evidence");
  const selected=selectedEvidenceManifest(runs);
  return {schema:1,status:"integrated-evaluation-preflight-only",qualified:false,inferencePerformed:false,
    trustedReceipt:false,sourceSha:plan.payload.sourceSha,planHash:canonicalHash(plan.payload),
    evaluationRunId:"integration:"+context.runId+":"+context.attempt,
    selected,selectedEvidenceHash:canonicalHash(selected),
    requiredIntegratedGates:[...rubric.integratedGates],productionReady:false};
}
