// Controller-owned frozen-plan receipt producer. No model/provider calls.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { canonicalHash, rubric } from "./frontier-admission.mjs";
import { prepareFrontierCasebook } from "./frontier-casebook.mjs";
import { ARTIFACT_PROTOCOL } from "./frontier-artifact-protocol.mjs";

const REPOSITORY="appsworld2027/parent-plus-ai-org";
const ACTOR="appsworld2027";
const WORKFLOW="Frontier frozen plan producer";
const WORKFLOW_REF="refs/heads/main";
const SOURCE_REF="refs/heads/main";
const sha40=value=>typeof value==="string"&&/^[a-f0-9]{40}$/.test(value);
const positiveInteger=value=>/^\d+$/.test(String(value))&&Number.isSafeInteger(Number(value))&&Number(value)>0;

export function validateFrontierPlanProducerContext(context) {
  if(!context||context.repository!==REPOSITORY||context.eventName!=="workflow_dispatch"||
    context.actor!==ACTOR||context.triggeringActor!==ACTOR||context.workflow!==WORKFLOW||context.ref!==WORKFLOW_REF||
    context.sourceRef!==SOURCE_REF||!sha40(context.workflowSha)||!sha40(context.sourceSha)||context.workflowSha!==context.sourceSha||
    !positiveInteger(context.runId)||!positiveInteger(context.attempt))
    throw Error("untrusted frozen-plan producer context");
  const runId=Number(context.runId),attempt=Number(context.attempt);
  const seed="frontier-"+runId+"-"+attempt;
  if(!/^[a-zA-Z0-9_-]{12,80}$/.test(seed))throw Error("invalid controller seed");
  return {repository:REPOSITORY,runId,attempt,workflowSha:context.workflowSha,sourceSha:context.sourceSha,seed};
}

export function createFrontierPlanReceipt({context,roleDefinitions,stageMethods}={}) {
  const run=validateFrontierPlanProducerContext(context);
  if(!roleDefinitions||typeof roleDefinitions!=="object"||Array.isArray(roleDefinitions)||
    Object.keys(roleDefinitions).length!==rubric.roles.length)
    throw Error("all eleven canonical role definitions are required");
  const book=prepareFrontierCasebook({sourceSha:run.sourceSha,seed:run.seed,roleDefinitions,stageMethods,artifactProtocol:ARTIFACT_PROTOCOL});
  if(book.cases.length!==33||book.payload.seed!==run.seed||book.payload.sourceSha!==run.sourceSha)
    throw Error("frozen casebook does not match controller source");
  const payload=book.payload;
  const receipt={schema:1,kind:"frozen-plan",
    source:{repository:run.repository,runId:run.runId,attempt:run.attempt,workflowSha:run.workflowSha},
    subjectHash:canonicalHash(payload),payload};
  return {receipt,planHash:book.planHash,slotCount:book.cases.length,seed:run.seed};
}

async function main() {
  const output=process.argv[2];
  if(!output)throw Error("receipt output path is required");
  const sourceRoot=fileURLToPath(new URL("../",import.meta.url));
  const checkedOutSha=execFileSync("git",["-C",sourceRoot,"rev-parse","HEAD"],{encoding:"utf8",stdio:["ignore","pipe","ignore"]}).trim();
  const context={
    repository:process.env.GITHUB_REPOSITORY,
    eventName:process.env.GITHUB_EVENT_NAME,
    actor:process.env.GITHUB_ACTOR,
    triggeringActor:process.env.GITHUB_TRIGGERING_ACTOR,
    ref:process.env.GITHUB_REF,
    workflow:process.env.GITHUB_WORKFLOW,
    workflowSha:process.env.GITHUB_SHA,
    sourceRef:process.env.FRONTIER_SOURCE_REF,
    sourceSha:process.env.FRONTIER_SOURCE_SHA,
    runId:process.env.GITHUB_RUN_ID,
    attempt:process.env.GITHUB_RUN_ATTEMPT
  };
  if(context.sourceSha!==checkedOutSha)throw Error("source SHA does not match checked-out adopted main commit");
  // Loaded from the exact adopted main checkout; old plans remain reproducible but are not executable.
  const {loadFrontierSourceInputs}=await import("./frontier-stage-inputs.mjs");
  const result=createFrontierPlanReceipt({context,...loadFrontierSourceInputs()});
  const outputPath=resolve(output);
  await mkdir(dirname(outputPath),{recursive:true});
  await writeFile(outputPath,JSON.stringify(result.receipt,null,2)+"\n",{encoding:"utf8",flag:"wx",mode:0o600});
  process.stdout.write(JSON.stringify({status:"frozen-plan-created",runId:result.receipt.source.runId,
    attempt:result.receipt.source.attempt,sourceSha:result.receipt.payload.sourceSha,
    workflowSha:result.receipt.source.workflowSha,planHash:result.planHash,slotCount:result.slotCount,seed:result.seed})+"\n");
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)
  main().catch(error=>{process.stderr.write("frontier plan producer blocked: "+error.message+"\n");process.exitCode=1;});

