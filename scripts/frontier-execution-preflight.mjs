// Admission preflight for one frozen synthetic role slot. No inference or
// execution receipt is emitted. Trust policy/transport belong to the controller.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { canonicalHash, rubric } from "./frontier-admission.mjs";
import { prepareFrontierCasebook } from "./frontier-casebook.mjs";
import { buildVerifiedReceiptIndex } from "./frontier-receipts.mjs";
import { FRONTIER_STAGE_BY_ROLE, loadFrontierSourceInputs } from "./frontier-stage-inputs.mjs";
import { checkEligibility } from "./course-pilot/eligibility.mjs";
import { FREE_MODELS } from "./agent-router.mjs";

const REPOSITORY="appsworld2027/parent-plus-ai-org";
const OWNER="appsworld2027";
const sha40=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const pos=x=>/^\d+$/.test(String(x))&&Number.isSafeInteger(Number(x))&&Number(x)>0;
const exact=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));

export async function prepareFrontierExecution({context,plan,role,variant,eligibilityRaw,policy,transport}={}){
  if(!context||context.repository!==REPOSITORY||context.actor!==OWNER||context.triggeringActor!==OWNER||
    context.ref!=="refs/heads/main"||context.eventName!=="workflow_dispatch"||
    context.workflow!=="Frontier agent execution producer"||!sha40(context.workflowSha)||!sha40(context.sourceSha)||
    !pos(context.runId)||!pos(context.attempt))throw Error("untrusted execution producer context");
  const sourceRoot=fileURLToPath(new URL("../",import.meta.url));
  const git=(args)=>execFileSync("git",["-C",sourceRoot,...args],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
  if(git(["rev-parse","HEAD"])!==context.sourceSha||git(["status","--porcelain","--untracked-files=all"]))
    throw Error("frozen source checkout is not exact and clean");
  if(!Object.hasOwn(FRONTIER_STAGE_BY_ROLE,role)||!rubric.variants.includes(variant))throw Error("unknown frozen slot");
  // Strict existing owner-supplied eligibility gate: native and actual adapter
  // qualification are required for both routes; never initiate a provider probe.
  const eligibility=checkEligibility(eligibilityRaw);
  if(!exact(plan,["payload","receiptId"])||plan.payload?.sourceSha!==context.sourceSha)throw Error("frozen source mismatch");
  const {roleDefinitions,stageMethods}=loadFrontierSourceInputs();
  const book=prepareFrontierCasebook({sourceSha:context.sourceSha,seed:plan.payload.seed,roleDefinitions,stageMethods,artifactProtocol:plan.payload.artifactProtocol});
  if(book.planHash!==canonicalHash(plan.payload))throw Error("frozen plan does not reproduce exact role, fixture, prompt and stage methodology");
  if(policy?.workflows?.["agent-execution"]?.workflowSha!==context.workflowSha||
     policy?.workflows?.["agent-execution"]?.path!==".github/workflows/frontier-execution.yml")
    throw Error("unconfigured execution workflow pin");
  const request={kind:"frozen-plan",receiptId:plan.receiptId,subjectHash:book.planHash};
  const index=await buildVerifiedReceiptIndex([request],{policy,transport});
  if(index.verifiedCount!==1||!index.verifyReceipt(request))throw Error("unverified frozen plan receipt");
  const selected=book.cases.find(c=>c.fixture.role===role&&c.fixture.variant===variant);
  const modelRoute=role==="rex-reviewer"?FREE_MODELS.reviewer:FREE_MODELS.builder;
  if(!eligibility.routeIds.includes(modelRoute))throw Error("exact model route is ineligible");
  return {
    schema:1,status:"preflight-only",qualified:false,inferencePerformed:false,
    planReceiptId:plan.receiptId,planHash:book.planHash,sourceSha:context.sourceSha,
    runId:Number(context.runId),attempt:Number(context.attempt),workflowSha:context.workflowSha,
    role,variant,fixtureHash:selected.fixtureHash,promptHash:selected.promptHash,
    fixture:selected.fixture,prompt:selected.prompt,
    route:{provider:"groq",model:modelRoute.slice(5),adapter:eligibility.adapter,eligibilityReceiptHash:eligibility.receiptSha256,
      eligibilityExpiresAt:eligibility.expiresAt,paidFallback:false},
    toolPolicy:{allowedTools:[],externalWrites:false,networkTools:false,maxAttempts:1}
  };
}

