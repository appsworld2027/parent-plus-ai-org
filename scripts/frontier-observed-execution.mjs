// Evidence-contract implementation only. No live HTTP transport, FCC subprocess,
// secrets or receipt publication is wired here. All callbacks are CONTROLLER
// capabilities, never supplied by an agent or deserialized candidate.
import { createHash } from "node:crypto";
import { canonicalHash, rubric } from "./frontier-admission.mjs";
import { intakeFrontierArtifact } from "./frontier-casebook.mjs";
import { prepareFrontierExecution } from "./frontier-execution-preflight.mjs";
import { checkEligibility } from "./course-pilot/eligibility.mjs";

export const FCC_PIN=Object.freeze({
  version:"6.19.56",
  distribution:"free_claude_code-6.19.56-py3-none-any.whl",
  sha256:"aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f"
});
const ENDPOINT="https://api.groq.com/openai/v1/chat/completions";
const REQUEST_MAX=96*1024, RESPONSE_MAX=192*1024, OUTPUT_MAX=112*1024, TOKEN_MAX=8192;
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const obj=x=>!!x&&typeof x==="object"&&!Array.isArray(x);
const keys=(x,k)=>obj(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const int=x=>Number.isSafeInteger(x)&&x>=0;
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_.:-]{1,128}$/.test(x);
class ObservationError extends Error {}
const assert=(ok,code)=>{if(!ok)throw new ObservationError(code);};
const safeCode=e=>e instanceof ObservationError?e.message:"controller-callback-failed";

export function verifyPinnedFccWheel(bytes){
  return Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=8*1024*1024&&sha(bytes)===FCC_PIN.sha256;
}
function parse(bytes,max,code) {
  assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=max,code);
  try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));}
  catch{throw new ObservationError(code);}
}
function noTools(x) {
  return ["tools","functions","tool_calls","mcp_list_tools","executed_tools"].every(k=>
    x[k]===undefined||x[k]===null||(Array.isArray(x[k])&&x[k].length===0))&&
    (x.function_call===undefined||x.function_call===null)&&
    (x.tool_choice===undefined||x.tool_choice===null||x.tool_choice==="none");
}
function validateRequest(request,packet){
  assert(keys(request,["url","method","body"])&&request.url===ENDPOINT&&request.method==="POST","unexpected-egress");
  const body=parse(request.body,REQUEST_MAX,"invalid-upstream-request");
  const allowed=["model","messages","stream","max_tokens","max_completion_tokens","temperature","top_p","n","tools","tool_choice","parallel_tool_calls","reasoning_effort","include_reasoning","reasoning_format"];
  assert(obj(body)&&Object.keys(body).every(k=>allowed.includes(k)),"unapproved-request-parameter");
  assert(body.model===packet.route.model&&body.stream===false&&noTools(body)&&
    (body.n===undefined||body.n===1)&&
    (body.parallel_tool_calls===undefined||body.parallel_tool_calls===false),"unapproved-route-or-tools");
  assert(Array.isArray(body.messages)&&body.messages.length===1&&keys(body.messages[0],["role","content"])&&
    body.messages[0].role==="user"&&body.messages[0].content===packet.prompt,"frozen-prompt-mismatch");
  assert((body.max_tokens===undefined)!==(body.max_completion_tokens===undefined),"missing-or-ambiguous-token-ceiling");
  const limit=body.max_completion_tokens??body.max_tokens;
  assert(int(limit)&&limit>0&&limit<=TOKEN_MAX,"token-ceiling-exceeded");
  if(body.temperature!==undefined)assert(typeof body.temperature==="number"&&body.temperature>=0&&body.temperature<=2,"invalid-temperature");
  if(body.top_p!==undefined)assert(typeof body.top_p==="number"&&body.top_p>=0&&body.top_p<=1,"invalid-top-p");
  return limit;
}
function validateResponse(response,packet,limit){
  assert(keys(response,["status","body"])&&int(response.status),"invalid-provider-response");
  if(response.status===429)throw new ObservationError("quota-exhausted");
  assert(response.status===200,"provider-request-failed");
  const body=parse(response.body,RESPONSE_MAX,"invalid-provider-response");
  assert(obj(body)&&body.object==="chat.completion"&&id(body.id)&&body.model===packet.route.model,"provider-model-unconfirmed");
  assert(body.service_tier===undefined||body.service_tier===null||body.service_tier==="default","unapproved-service-tier");
  assert(noTools(body)&&(body.usage_breakdown===undefined||body.usage_breakdown===null||
    (obj(body.usage_breakdown)&&Object.keys(body.usage_breakdown).length===0)),"unapproved-tool-or-multi-model-response");
  assert(Array.isArray(body.choices)&&body.choices.length===1,"invalid-provider-choices");
  const choice=body.choices[0],m=choice?.message;
  assert(choice?.index===0&&choice.finish_reason==="stop"&&obj(m)&&m.role==="assistant"&&noTools(m)&&
    !m.refusal&&typeof m.content==="string"&&m.content.trim()&&Buffer.byteLength(m.content)<=OUTPUT_MAX,"incomplete-or-tool-response");
  const u=body.usage;
  assert(obj(u)&&int(u.prompt_tokens)&&u.prompt_tokens>0&&int(u.completion_tokens)&&u.completion_tokens>0&&
    u.completion_tokens<=limit&&int(u.total_tokens)&&u.total_tokens===u.prompt_tokens+u.completion_tokens,"provider-usage-unconfirmed");
  return {providerRequestId:body.id,observedModel:body.model,content:m.content,
    usage:{input:u.prompt_tokens,output:u.completion_tokens,total:u.total_tokens},serviceTier:body.service_tier??null};
}
function adapterText(raw) {
  const m=parse(raw,RESPONSE_MAX,"invalid-adapter-response");
  assert(obj(m)&&m.type==="message"&&m.role==="assistant"&&m.stop_reason==="end_turn"&&noTools(m)&&
    Array.isArray(m.content)&&m.content.length===1&&keys(m.content[0],["type","text"])&&m.content[0].type==="text"&&
    typeof m.content[0].text==="string","incomplete-or-tool-adapter-response");
  return m.content[0].text;
}

/**
 * Calls only controller-provided capabilities, after the genuine preflight.
 * A mock callback is not provider evidence. This builds an UNPUBLISHED candidate
 * envelope for testing the evidence contract. No on-disk or trusted receipt is
 * emitted. Actual producer integration still requires independently verified
 * installation, isolated egress, authenticated zero-charge transport and pins.
 */
export async function observeFrontierExecution({preflightArgs,launchAdapter,upstream,timeoutMs=60000}={}){
  const packet=await prepareFrontierExecution(preflightArgs);
  assert(packet.attempt===1,"rerun-not-permitted");
  assert(typeof launchAdapter==="function"&&typeof upstream==="function","missing-controller-capabilities");
  assert(int(timeoutMs)&&timeoutMs>0&&timeoutMs<=120000,"invalid-timeout");
  let closed=false,attempts=0,violated=false,observation=null,requestBytes=null,responseBytes=null;
  let attemptStatus="not-started",failure="none";
  const abort=new AbortController();
  let timer;
  const timeout=new Promise((_,reject)=>{
    timer=setTimeout(()=>{abort.abort();reject(new ObservationError("execution-timeout"));},timeoutMs);
  });
  function checkCurrentEligibility(){
    let eligibility;
    try{eligibility=checkEligibility(preflightArgs.eligibilityRaw);}
    catch{throw new ObservationError("eligibility-expired-or-invalid");}
    assert(eligibility.receiptSha256===packet.route.eligibilityReceiptHash&&eligibility.routeIds.includes("groq/"+packet.route.model),"eligibility-changed");
  }
  async function broker(request){
    if(closed||abort.signal.aborted){violated=true;throw new ObservationError("execution-closed");}
    attempts++;
    if(attempts!==1){violated=true;failure="duplicate-attempt";throw new ObservationError(failure);}
    try{
      checkCurrentEligibility();
      const limit=validateRequest(request,packet);
      requestBytes=Buffer.from(request.body);
      attemptStatus="sent";
      const raw=await upstream({url:ENDPOINT,method:"POST",body:Buffer.from(requestBytes),signal:abort.signal});
      assert(!closed&&!abort.signal.aborted,"execution-closed");
      if(Buffer.isBuffer(raw?.body)&&raw.body.length<=RESPONSE_MAX)responseBytes=Buffer.from(raw.body);
      observation=validateResponse(raw,packet,limit);
      attemptStatus="complete";
      return {status:200,body:Buffer.from(responseBytes)};
    }catch(e){violated=true;failure=safeCode(e);attemptStatus=attemptStatus==="sent"?"failed-after-send":"rejected-before-send";
      throw new ObservationError(failure);}
  }
  const history=()=>({schema:1,runId:packet.runId,attempt:packet.attempt,workflowSha:packet.workflowSha,planReceiptId:packet.planReceiptId,requestsObserved:attempts,
    state:attemptStatus,failure,requestHash:requestBytes?sha(requestBytes):null,responseHash:responseBytes?sha(responseBytes):null});
  try{
    const raw=await Promise.race([Promise.resolve().then(()=>launchAdapter({
      prompt:packet.prompt,model:packet.route.model,adapter:packet.route.adapter,
      tools:[],maxCompletionTokens:TOKEN_MAX,post:broker,signal:abort.signal
    })),timeout]);
    closed=true;
    assert(!violated&&attempts===1&&observation&&attemptStatus==="complete","unverified-one-shot-observation");
    const final=adapterText(raw);
    assert(final===observation.content,"adapter-provider-output-mismatch");
    let candidate;
    try{candidate=JSON.parse(final);}catch{throw new ObservationError("invalid-candidate-json");}
    let intake;
    try{intake=intakeFrontierArtifact(packet.fixture,candidate);}catch{throw new ObservationError("invalid-candidate-artifact");}
    const routeEvidence={schema:1,provider:"groq",requestedModel:packet.route.model,observedModel:observation.observedModel,
      providerRequestId:observation.providerRequestId,usage:observation.usage,serviceTier:observation.serviceTier,
      expectedAdapter:FCC_PIN.version,expectedAdapterWheelSha256:FCC_PIN.sha256,adapterInstallationVerified:false,
      eligibilityReceiptHash:packet.route.eligibilityReceiptHash,providerBillingConfirmed:false,cost:null,
      upstreamRequestHash:sha(requestBytes),upstreamResponseHash:sha(responseBytes),adapterResponseHash:sha(raw)};
    const toolEvidence={schema:1,allowedTools:[],upstreamTools:0,adapterTools:0,
      externalEgressIsolationVerified:false,externalWriteIsolationVerified:false};
    const attemptHistory=history();
    const payload={schema:1,scope:rubric.scope,kind:"actual-model-artifact",planHash:packet.planHash,sourceSha:packet.sourceSha,
      role:packet.role,variant:packet.variant,fixtureHash:packet.fixtureHash,promptHash:packet.promptHash,
      runId:"execution:"+packet.runId+":"+packet.attempt,agentInstance:"frontier:"+packet.role+":"+packet.runId,
      provider:routeEvidence.provider,model:routeEvidence.observedModel,routeReceiptHash:canonicalHash(routeEvidence),
      toolReceiptHash:canonicalHash(toolEvidence),artifactHash:intake.artifactHash,attemptHistoryHash:canonicalHash(attemptHistory)};
    return {status:"unpublished-evidence-contract",qualified:false,trustedReceipt:false,liveEligibilityVerified:false,
      payload,evidence:{routeEvidence,toolEvidence,attemptHistory,files:intake.files,
        rawObservation:{requestBase64:requestBytes.toString("base64"),providerResponseBase64:responseBytes.toString("base64"),adapterResponseBase64:raw.toString("base64")}}};
  }catch(e){
    if(failure==="none")failure=safeCode(e);
    if(attemptStatus==="complete")attemptStatus="rejected-after-response";
    return {status:"blocked",qualified:false,trustedReceipt:false,reason:failure,attemptHistory:history()};
  }finally{closed=true;abort.abort();clearTimeout(timer);}
}
