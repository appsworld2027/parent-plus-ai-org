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
import { observeFrontierExecution,verifyPinnedFccWheel,FCC_PIN } from "../scripts/frontier-observed-execution.mjs";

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
  const run={id:123,run_attempt:1,status:"completed",conclusion:"success",event:"workflow_dispatch",head_branch:"main",workflow_id:11,path:policy.workflows["frozen-plan"].path,
    head_sha:planWorkflowSha,repository:repo,head_repository:repo,actor,triggering_actor:actor};
  const record={schema:1,kind:"frozen-plan",source:{repository:repo.full_name,runId:123,attempt:1,workflowSha:planWorkflowSha},
    subjectHash:canonicalHash(payload),payload};
  const dir=mkdtempSync(join(tmpdir(),"frontier-preflight-"));
  let bytes;
  try{writeFileSync(join(dir,"receipt.json"),JSON.stringify(record));execFileSync("zip",["-q","a.zip","receipt.json"],{cwd:dir});bytes=readFileSync(join(dir,"a.zip"));}
  finally{rmSync(dir,{recursive:true,force:true});}
  const art={id:456,expired:false,name:"frontier-frozen-plan-1-123",size_in_bytes:bytes.length,digest:"sha256:"+createHash("sha256").update(bytes).digest("hex"),
    workflow_run:{head_branch:"main",id:123,head_sha:planWorkflowSha,repository_id:repo.id,head_repository_id:repo.id}};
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

 
// Synthetic transport doubles only, never a real model, FCC installation,
// credentials, provider billing event or qualifying execution receipt.
const json=x=>Buffer.from(JSON.stringify(x));
const scope=book.cases.find(c=>c.fixture.role==="dev-coder"&&c.fixture.variant==="normal");
const output=JSON.stringify({files:scope.fixture.requiredFiles.map(path=>({path,content:"synthetic fixture, not model output"}))});
const endpoint="https://api.groq.com/openai/v1/chat/completions";
function observedFixture({changeRequest,changeResponse,changeAdapter,mode,timeoutMs}={}){
  const {args}=setup();
  let calls=0,launches=0;
  const config={preflightArgs:args,timeoutMs,
    upstream:async({url,method,body,signal})=>{
      calls++;assert.equal(url,endpoint);assert.equal(method,"POST");assert.equal(signal.aborted,false);
      const msg=JSON.parse(body);
      let response={status:200,body:{id:"fixture-completion-123",object:"chat.completion",model:msg.model,
        choices:[{index:0,finish_reason:"stop",message:{role:"assistant",content:output}}],
        usage:{prompt_tokens:100,completion_tokens:50,total_tokens:150}}};
      if(changeResponse)changeResponse(response);
      return {status:response.status,body:Buffer.isBuffer(response.body)?response.body:json(response.body)};
    },
    launchAdapter:async({prompt,model,post,signal,tools,maxCompletionTokens})=>{
      launches++;
      assert.deepEqual(tools,[]);
      if(mode==="no-request")return json({type:"message",role:"assistant",stop_reason:"end_turn",content:[{type:"text",text:output}]});
      if(mode==="timeout")return new Promise(resolve=>signal.addEventListener("abort",()=>resolve(Buffer.from("timeout")),{once:true}));
      let req={url:endpoint,method:"POST",body:{model,messages:[{role:"user",content:prompt}],stream:false,max_completion_tokens:maxCompletionTokens}};
      if(changeRequest)changeRequest(req,args);
      try{
        const raw={url:req.url,method:req.method,body:json(req.body)};
        await post(raw);
        if(mode==="retry")try{await post(raw);}catch{}
      }catch(e){if(mode!=="swallow")throw e;}
      let reply={type:"message",role:"assistant",stop_reason:"end_turn",content:[{type:"text",text:output}]};
      if(changeAdapter)changeAdapter(reply);
      return json(reply);
    }};
  return {config,calls:()=>calls,launches:()=>launches};
}
test("one-shot observation binds provider model, usage, raw hashes, exact file manifest and attempts but is never trusted",async()=>{
  const f=observedFixture(),r=await observeFrontierExecution(f.config);
  assert.equal(r.status,"unpublished-evidence-contract");
  assert.equal(r.qualified,false);assert.equal(r.trustedReceipt,false);assert.equal(r.liveEligibilityVerified,false);
  assert.equal(r.payload.model,"openai/gpt-oss-120b");assert.equal(f.calls(),1);assert.equal(f.launches(),1);
  assert.equal(r.payload.promptHash,scope.promptHash);assert.equal(r.payload.fixtureHash,scope.fixtureHash);
  const e=r.evidence;
  assert.deepEqual(e.routeEvidence.usage,{input:100,output:50,total:150});
  assert.equal(e.routeEvidence.providerBillingConfirmed,false);assert.equal(e.routeEvidence.cost,null);
  assert.equal(e.routeEvidence.adapterInstallationVerified,false);
  assert.equal(e.toolEvidence.externalEgressIsolationVerified,false);
  assert.equal(e.attemptHistory.requestsObserved,1);
  assert.equal(r.payload.routeReceiptHash,canonicalHash(e.routeEvidence));
  assert.equal(r.payload.toolReceiptHash,canonicalHash(e.toolEvidence));
  assert.equal(r.payload.attemptHistoryHash,canonicalHash(e.attemptHistory));
  assert.equal(r.payload.artifactHash,canonicalHash(e.files));
  for(const [field,target] of [["requestBase64","upstreamRequestHash"],["providerResponseBase64","upstreamResponseHash"],["adapterResponseBase64","adapterResponseHash"]])
    assert.equal(createHash("sha256").update(Buffer.from(e.rawObservation[field],"base64")).digest("hex"),e.routeEvidence[target]);
  assert.equal(Object.hasOwn(r,"receipt"),false);
});
for(const [name,change] of [
  ["wrong endpoint",r=>r.url="https://example.invalid/v1/chat/completions"],
  ["fallback model",r=>r.body.model="another-model"],
  ["tool declaration",r=>r.body.tools=[{type:"function",function:{name:"write"}}]],
  ["extra message",r=>r.body.messages.push({role:"user",content:"extra"})],
  ["modified prompt",r=>r.body.messages[0].content+=" altered"],
  ["streaming",r=>r.body.stream=true],
  ["over budget",r=>r.body.max_completion_tokens=999999],
  ["paid tier",r=>r.body.service_tier="performance"],
  ["eligibility changed before egress",(r,args)=>args.eligibilityRaw=""]
])test("request boundary blocks "+name+" before any upstream call",async()=>{
  const f=observedFixture({changeRequest:change,mode:"swallow"}),r=await observeFrontierExecution(f.config);
  assert.equal(r.status,"blocked");assert.equal(r.trustedReceipt,false);assert.equal(f.calls(),0);
  assert.equal(r.attemptHistory.state,"rejected-before-send");
  assert.equal(Object.hasOwn(r,"payload"),false);
});
for(const [name,change,reason] of [
  ["HTTP 429",r=>r.status=429,"quota-exhausted"],
  ["HTTP 500",r=>r.status=500,"provider-request-failed"],
  ["wrong observed model",r=>r.body.model="router-only-alias","provider-model-unconfirmed"],
  ["missing provider usage",r=>delete r.body.usage,"provider-usage-unconfirmed"],
  ["inconsistent usage",r=>r.body.usage.total_tokens=999,"provider-usage-unconfirmed"],
  ["truncated model answer",r=>r.body.choices[0].finish_reason="length","incomplete-or-tool-response"],
  ["tool output",r=>r.body.choices[0].message.tool_calls=[{id:"write"}],"incomplete-or-tool-response"],
  ["multiple models",r=>r.body.usage_breakdown={models:["other"]},"unapproved-tool-or-multi-model-response"],
  ["paid service tier",r=>r.body.service_tier="performance","unapproved-service-tier"],
  ["malformed UTF-8",r=>r.body=Buffer.from([0xff]),"invalid-provider-response"]
])test("raw response blocks "+name+" and never retries",async()=>{
  const f=observedFixture({changeResponse:change,mode:"swallow"}),r=await observeFrontierExecution(f.config);
  assert.equal(r.status,"blocked");assert.equal(r.reason,reason);assert.equal(f.calls(),1);
  assert.equal(r.attemptHistory.state,"failed-after-send");assert.equal(Object.hasOwn(r,"payload"),false);
});
test("adapter cannot hide a retry or synthesize a response without an observed request",async()=>{
  for(const mode of ["retry","no-request"]){
    const f=observedFixture({mode}),r=await observeFrontierExecution(f.config);
    assert.equal(r.status,"blocked");assert.equal(f.calls(),mode==="retry"?1:0);
    assert.equal(Object.hasOwn(r,"payload"),false);
  }
});
test("adapter cannot substitute content or claim a tool-assisted result",async()=>{
  for(const changeAdapter of [r=>r.content[0].text+=" altered",r=>r.content.push({type:"tool_use",id:"fake",name:"write"})]){
    const f=observedFixture({changeAdapter}),r=await observeFrontierExecution(f.config);
    assert.equal(r.status,"blocked");assert.equal(f.calls(),1);assert.equal(r.attemptHistory.state,"rejected-after-response");
  }
});
test("hard timeout aborts the one-shot boundary; no request or receipt",async()=>{
  const f=observedFixture({mode:"timeout",timeoutMs:15}),r=await observeFrontierExecution(f.config);
  assert.equal(r.status,"blocked");assert.equal(r.reason,"execution-timeout");assert.equal(f.calls(),0);
});
test("invalid artifact content and file manifest are not accepted",async()=>{
  const candidate=JSON.stringify({files:[{path:"../unauthorized.js",content:"bad"}]});
  const f=observedFixture({changeResponse:r=>r.body.choices[0].message.content=candidate,changeAdapter:r=>r.content[0].text=candidate});
  const r=await observeFrontierExecution(f.config);
  assert.equal(r.status,"blocked");assert.equal(r.reason,"invalid-candidate-artifact");
});
test("invalid preflight blocks before adapter launch and wheel pin rejects wrong bytes",async()=>{
  const f=observedFixture();f.config.preflightArgs.eligibilityRaw="";
  await assert.rejects(observeFrontierExecution(f.config),/inference blocked/);
  assert.equal(f.launches(),0);assert.equal(f.calls(),0);
  assert.equal(FCC_PIN.version,"6.19.56");assert.equal(verifyPinnedFccWheel(Buffer.from("not the pinned wheel")),false);
  assert.equal(verifyPinnedFccWheel(null),false);
});

const streamMarker=(frames,done=true)=>Buffer.from(frames.map(f=>"data: "+JSON.stringify(f)+"\n\n").join("")+(done?"data: [DONE]\n\n":""));
function streamFrames(){
  const base={id:"stream-completion-123",model:"openai/gpt-oss-120b",object:"chat.completion.chunk"};
  return [
    {...base,choices:[{index:0,delta:{role:"assistant",content:output.slice(0,12)},finish_reason:null}],usage:null},
    {...base,choices:[{index:0,delta:{content:output.slice(12)},finish_reason:null}]},
    {...base,choices:[{index:0,delta:{},finish_reason:"stop"}]},
    {...base,choices:[],usage:{prompt_tokens:100,completion_tokens:50,total_tokens:150}}
  ];
}
const requestStream=r=>{r.body.stream=true;r.body.stream_options={include_usage:true};};
test("complete buffered stream binds ordered text, terminal stop and exactly one usage record, never qualifies",async()=>{
  for (const finalUsageChunk of [true,false]){
    const frames=streamFrames();
    if(!finalUsageChunk)frames[2].usage=frames.pop().usage;
    const f=observedFixture({changeRequest:requestStream,changeResponse:r=>r.body=streamMarker(frames)});
    const r=await observeFrontierExecution(f.config);
    assert.equal(r.status,"unpublished-evidence-contract");
    assert.equal(r.qualified,false);assert.equal(r.trustedReceipt,false);assert.equal(f.calls(),1);
    assert.deepEqual(r.evidence.routeEvidence.usage,{input:100,output:50,total:150});
    assert.equal(r.evidence.routeEvidence.observedModel,"openai/gpt-oss-120b");
    assert.equal(r.evidence.routeEvidence.upstreamResponseHash,createHash("sha256").update(streamMarker(frames)).digest("hex"));
  }
});
for(const [name,change] of [
  ["usage disabled",r=>{requestStream(r);r.body.stream_options.include_usage=false}],
  ["extra stream option",r=>{requestStream(r);r.body.stream_options.extra=true}],
  ["stream options with nonstream",r=>{r.body.stream_options={include_usage:true}}]
])test("stream request rejects "+name+" before egress",async()=>{
  const f=observedFixture({changeRequest:change}),r=await observeFrontierExecution(f.config);
  assert.equal(r.status,"blocked");assert.equal(f.calls(),0);assert.equal(Object.hasOwn(r,"payload"),false);
});
for(const [name,change] of [
  ["missing usage",a=>a.pop()],
  ["missing terminal stop",a=>a[2].choices[0].finish_reason=null],
  ["fallback model",a=>a[1].model="other"],
  ["mixed completion IDs",a=>a[1].id="other"],
  ["tool delta",a=>a[1].choices[0].delta.tool_calls=[{id:"tool"}]],
  ["second choice",a=>a[1].choices.push(a[1].choices[0])],
  ["cost tier",a=>a[1].service_tier="performance"],
  ["invalid role",a=>a[0].choices[0].delta.role="system"],
  ["missing initial role",a=>delete a[0].choices[0].delta.role],
  ["premature usage",a=>a[0].usage=a[3].usage],
  ["invalid token totals",a=>a[3].usage.total_tokens=999],
  ["duplicate usage",a=>a.push(a[3])],
  ["duplicate stop",a=>a.splice(3,0,a[2])],
  ["unknown extension",a=>a[0].x_unknown={model:"other"}],
  ["altered stream answer",a=>a[1].choices[0].delta.content+=" changed"]
])test("stream response rejects "+name+" and does not retry or emit a payload",async()=>{
  const frames=streamFrames();change(frames);
  const f=observedFixture({changeRequest:requestStream,changeResponse:r=>r.body=streamMarker(frames)}),r=await observeFrontierExecution(f.config);
  assert.equal(r.status,"blocked");assert.equal(r.trustedReceipt,false);assert.equal(f.calls(),1);assert.equal(Object.hasOwn(r,"payload"),false);
});
for(const [name,bytes] of [
  ["missing DONE",streamMarker(streamFrames(),false)],
  ["duplicate DONE",Buffer.concat([streamMarker(streamFrames()),Buffer.from("data: [DONE]\n\n")])],
  ["trailing junk",Buffer.concat([streamMarker(streamFrames()),Buffer.from("junk")])],
  ["invalid UTF-8",Buffer.from([0xff])],
  ["JSON instead of SSE",json({object:"chat.completion"})]
])test("stream response rejects "+name,async()=>{
  const f=observedFixture({changeRequest:requestStream,changeResponse:r=>r.body=bytes}),r=await observeFrontierExecution(f.config);
  assert.equal(r.status,"blocked");assert.equal(f.calls(),1);assert.equal(Object.hasOwn(r,"payload"),false);
});


test("controller checks authoritative in-progress run, exact owner adoption and registered distinct workflow identity",async()=>{
  const {prepareProducerContext,validateControllerAdoption}=await import("../scripts/frontier-producer-controller.mjs");
  const repo={id:7,full_name:"appsworld2027/parent-plus-ai-org"},actor={id:8,login:"appsworld2027"};
  const config={policy:{repository:repo.full_name,repositoryId:7,actorId:8,actorLogin:actor.login,
    workflows:Object.fromEntries(kinds.map((kind,i)=>[kind,{workflowId:11+i,workflowSha:sha,
      path:".github/workflows/"+["frontier-plan","frontier-execution","frontier-independent-evaluation","frontier-integrated-evaluation"][i]+".yml"}]))},
    expectedSourceSha:sha,expectedPlanHash:canonicalHash(book.payload)};
  const pin=config.policy.workflows["independent-evaluation"];
  const run={id:321,run_attempt:1,status:"in_progress",event:"workflow_dispatch",head_branch:"main",
    head_sha:sha,workflow_id:pin.workflowId,path:pin.path,repository:repo,head_repository:repo,actor,triggering_actor:actor};
  const args={config,kind:"independent-evaluation",runId:321,attempt:1,workflowSha:sha,sourceSha:sha,
    transport:{getRun:async()=>run}};
  assert.deepEqual(validateControllerAdoption(config,args.kind,args.runId),config);
  const result=await prepareProducerContext(args);
  assert.equal(result.workflowId,pin.workflowId);assert.equal(result.actorId,actor.id);
  for(const change of [
    {head_branch:"other"},{status:"completed"},{workflow_id:11},{run_attempt:2},
    {triggering_actor:{id:9,login:actor.login}},{head_sha:"a".repeat(40)}
  ])await assert.rejects(prepareProducerContext({...args,transport:{getRun:async()=>({...run,...change})}}),/untrusted-current-producer/);
  await assert.rejects(prepareProducerContext({...args,attempt:2}),/invalid-current-producer/);
  const fake=structuredClone(config);fake.policy.workflows["agent-execution"].workflowId=pin.workflowId;
  assert.throws(()=>validateControllerAdoption(fake,args.kind,args.runId),/unconfigured-controller-policy/);
});
test("controller reconstructs exact candidate intake before independent assessment",async()=>{
  const {prepareExactCandidateArtifact}=await import("../scripts/frontier-producer-controller.mjs");
  const {intakeFrontierArtifact}=await import("../scripts/frontier-casebook.mjs");
  const c=book.cases[0],files=c.fixture.requiredFiles.map(path=>({path,content:"synthetic control only"}));
  const artifact=intakeFrontierArtifact(c.fixture,{files});
  const execution={role:c.fixture.role,variant:c.fixture.variant,fixtureHash:c.fixtureHash,promptHash:c.promptHash,artifactHash:artifact.artifactHash};
  assert.deepEqual(prepareExactCandidateArtifact(book,execution,{files}),artifact.files);
  assert.throws(()=>prepareExactCandidateArtifact(book,{...execution,fixtureHash:"f".repeat(64)},{files}),/fixture-mismatch/);
  assert.throws(()=>prepareExactCandidateArtifact(book,execution,{files:files.map(f=>({...f,content:"changed"}))}),/artifact-mismatch/);
});
