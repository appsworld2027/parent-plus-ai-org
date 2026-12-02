import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseDocument } from "yaml";
const workflow = parseDocument(readFileSync(new URL("../.github/workflows/agent-resume.yml",import.meta.url),"utf8")).toJS();
const script = workflow.jobs.resume.steps[0].run;
const policy = script.split("// BEGIN RECOVERY POLICY\n")[1].split("// END RECOVERY POLICY")[0];
const { planResume,parseReceipt,stageOf,STAGES,recoveryCapacity,MAX_DISPATCHES_PER_SWEEP } = await import("data:text/javascript;base64,"+Buffer.from(policy).toString("base64"));
const t = Date.parse("2026-11-27T00:00:00Z");
const issue = {number:1,state:"open",labels:[{name:"ai:build"}]};
const receipt = (state,id=1,options={}) => ({
  id, created_at:new Date(t+id*1000).toISOString(), user:{login:"github-actions[bot]",type:"Bot"},
  body:"<!-- ai-org:runtime:v1 state="+state+" stage="+(options.stage??"ai:build")+" run="+(options.run??"123")+" attempt="+(options.attempt??1)+" mode="+(options.mode??"standard")+(options.source?" source="+options.source:"")+" -->"
});
const run = (conclusion="failure",options={}) => ({id:123,run_attempt:1,status:"completed",conclusion,updated_at:new Date(t+10_000).toISOString(),...options});
const decide = (comments,r=run(),i=issue,now=t+3*3600_000) => planResume(i,comments,r,now);
test("transient provider failure is eligible after cooldown despite unrelated human comments",()=>{
  const comments=[receipt("started"),receipt("executing",2),receipt("paused",3),{id:4,created_at:new Date(t+4000).toISOString(),user:{login:"founder",type:"User"},body:"Please continue"}];
  assert.equal(decide(comments).action,"dispatch");
  assert.equal(decide(comments,run(),issue,t+60_000).reason,"recovery cooldown");
  assert.equal(decide(comments,run("failure",{status:"in_progress"})).action,"skip");
});
test("a cancelled attempt before model execution can resume; one with possible writes cannot",()=>{
  assert.equal(decide([receipt("started")],run("cancelled")).action,"dispatch");
  assert.equal(decide([receipt("started")],run("timed_out")).action,"dispatch");
  assert.equal(decide([receipt("started")],run("failure")).action,"hold");
  assert.equal(decide([receipt("started"),receipt("executing",2)],run("cancelled")).action,"hold");
});
test("claim, completion, normal failure, policy block and unknown legacy receipts never dispatch",()=>{
  for(const state of ["claimed","dispatch_failed","completed","failed","blocked"]){
    const options=["claimed","dispatch_failed"].includes(state)?{source:1}:{};
    assert.notEqual(decide([receipt("paused"),receipt(state,2,options)]).action,"dispatch");
  }
  assert.equal(decide([{...receipt("paused"),body:"<!-- ai-org:paused -->"}]).action,"skip");
});
test("rejects spoofed receipts, wrong stage and exact run/attempt mismatches",()=>{
  assert.equal(parseReceipt({...receipt("paused"),user:{login:"founder",type:"User"}}),null);
  assert.equal(parseReceipt({...receipt("paused"),body:"prose\n"+receipt("paused").body}),null);
  assert.equal(decide([receipt("paused",1,{stage:"ai:review"})]).action,"skip");
  assert.equal(decide([receipt("paused",1,{mode:"readonly"})]).action,"skip");
  assert.equal(decide([receipt("paused")],run("failure",{run_attempt:2})).action,"hold");
  assert.equal(decide([receipt("paused")],run("failure",{id:999})).action,"hold");
  assert.equal(decide([receipt("paused")],run("success")).action,"hold");
  assert.equal(decide([receipt("paused")],run(),{...issue,labels:[{name:"ai:build"},{name:"ai:blocked"}]}).action,"skip");
  assert.equal(stageOf({...issue,labels:["ai:build","ai:qa"]}),null);
});
test("recovery budget closed after three claims and reset after verified prior completion",()=>{
  const history=[receipt("paused",1),receipt("claimed",2,{source:1}),receipt("paused",3),receipt("claimed",4,{source:3}),receipt("paused",5),receipt("claimed",6,{source:5}),receipt("paused",7)];
  assert.equal(decide(history).reason,"bounded recovery budget exhausted");
  assert.equal(decide([...history,receipt("completed",8),receipt("paused",9)]).action,"dispatch");
  assert.equal(decide([receipt("paused"),receipt("claimed",2,{source:1}),receipt("paused",3)],run(),issue,t+20*60_000).reason,"recovery cooldown");
});
test("workflow serializes recovery and supports every routed stage",()=>{
  assert.equal(STAGES.size,15);
  assert.equal(workflow.jobs.resume.concurrency["cancel-in-progress"],false);
  assert.ok(workflow.jobs.resume.concurrency.group.includes("ai-resume-"));
  assert.ok(script.indexOf('receipt("claimed")') < script.indexOf('gh("workflow","run"'));
  assert.equal(MAX_DISPATCHES_PER_SWEEP,1);
  assert.ok(script.includes("attempted>=MAX_DISPATCHES_PER_SWEEP"));
  assert.ok(script.indexOf("attempted++") < script.indexOf('receipt("claimed")'));
  assert.ok(script.indexOf("recoveryCapacity({hasProviderEligibility:true") < script.indexOf('receipt("claimed")'));
  assert.ok(script.includes("sort=updated&direction=asc"));
  assert.ok(workflow.jobs.resume.env.HAS_PROVIDER_ELIGIBILITY.includes("vars.AI_ORG_PROVIDER_ELIGIBILITY"));
  assert.doesNotMatch(script,/GROQ_API_KEY|HAS_GROQ|hasGroq/);
  const caller=parseDocument(readFileSync(new URL("../.github/workflows/ai-agents.yml",import.meta.url),"utf8")).toJS();
  assert.equal(caller.jobs.resume.permissions.issues,"write");
  assert.equal(caller.jobs.resume.permissions["pull-requests"],"read");
  assert.equal(caller.jobs.resume.permissions.actions,"write");
});

test("worker receipts bracket model execution and verification",()=>{
  const worker=parseDocument(readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8")).toJS();
  const steps=worker.jobs.agent.steps;
  const names=steps.map(step=>step.name);
  const pos=name=>names.indexOf(name);
  assert.ok(pos("Record task attempt")>=0);
  assert.ok(pos("Record task attempt")<pos("Prepare the product workspace (dependencies + test browser)"));
  assert.ok(pos("Verify provider eligibility before any inference")<pos("Route"));
  assert.ok(pos("Route")<pos("Record task attempt"));
  assert.ok(pos("Record model-execution boundary")<pos("Run agent with the selected free provider (FCC compatibility adapter)"));
  assert.ok(pos("Record completed attempt")>pos("Handover check"));
  assert.ok(steps[pos("Report a failed run")].run.includes("state=%s stage=%s run=%s attempt=%s mode=%s"));
  assert.ok(pos("Resolve pause reason")<pos("Pause (no verified free engine connected)"));
  assert.ok(steps[pos("Pause (no verified free engine connected)")].run.includes("state=blocked"));
});

test("standard recovery requires a Groq credential, not an NVIDIA evaluation credential",()=>{
  assert.equal(recoveryCapacity({hasProviderEligibility:false,runs:[],currentRunId:"123"}).allow,false);
  assert.equal(recoveryCapacity({hasProviderEligibility:true,runs:[],currentRunId:"123"}).allow,true);
});
test("active, queued or waiting worker blocks recovery; the current sweep is not a worker",()=>{
  for(const status of ["requested","waiting","pending","queued","in_progress"]){
    assert.equal(recoveryCapacity({hasProviderEligibility:true,runs:[{id:123,status}],currentRunId:"123"}).allow,true);
    assert.equal(recoveryCapacity({hasProviderEligibility:true,runs:[{id:456,status}],currentRunId:"123"}).allow,false);
  }
  assert.equal(recoveryCapacity({hasProviderEligibility:true,runs:[{id:456,status:"completed"}],currentRunId:"123"}).allow,true);
});
test("missing, malformed or unfamiliar run evidence closes the gate",()=>{
  for(const runs of [null,{},[{}],[{id:"456",status:"queued"}],[{id:456,status:"unknown"}]]){
    assert.equal(recoveryCapacity({hasProviderEligibility:true,runs,currentRunId:"123"}).allow,false);
  }
  assert.equal(recoveryCapacity({hasProviderEligibility:true,runs:[],currentRunId:"not-a-run"}).allow,false);
});


test("prior history groups attempts and never erases unresolved possible writes",async()=>{
 const {selectPriorAttempt,parseReceipt:workerParse}=await import("../scripts/select-prior-attempt.mjs");
 const opts={stage:"ai:build",mode:"standard",run:"999",attempt:"1"};
 const a=receipt("executing",1),b=receipt("started",104,{run:"456"}),done=receipt("completed",105,{run:"456"});
 const filler=Array.from({length:101},(_,i)=>({id:i+2,user:{login:"founder",type:"User"},body:"unrelated"}));
 const terminal=(id,attempt)=>({id:Number(id),run_attempt:attempt,status:"completed",conclusion:id==="456"?"success":"cancelled"});
 const result=selectPriorAttempt([a,...filler,b,done],opts,terminal);
 assert.equal(result.disposition,"HOLD");assert.match(result.evidence,/Receipt 1/);assert.match(result.evidence,/Receipt 105/);
 assert.equal(selectPriorAttempt([receipt("started",1)],opts,terminal).disposition,"RESUME");
 assert.equal(selectPriorAttempt([receipt("started",1)],opts).disposition,"HOLD");
 const completeRun=(id,attempt)=>({id:Number(id),run_attempt:attempt,status:"completed",conclusion:"success"});
 const completed=receipt("completed",2),prior="a".repeat(40)+":"+"b".repeat(40),next="c".repeat(40)+":"+"b".repeat(40);
 assert.equal(selectPriorAttempt([receipt("executing",1),completed],opts,completeRun).disposition,"HOLD");
 const bound={...completed,body:completed.body+"\n<!-- ai-org:runtime-target "+prior+" -->"};
 assert.equal(selectPriorAttempt([receipt("executing",1),bound],{...opts,target:next},completeRun).disposition,"RESUME");
 assert.equal(selectPriorAttempt([receipt("executing",1),bound],{...opts,target:prior},completeRun).disposition,"HOLD");
 assert.equal(selectPriorAttempt([receipt("claimed",2,{source:1}),receipt("paused",1)],opts,terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([receipt("claimed",2)],opts,terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([],opts).disposition,"FRESH");
 for(const c of [receipt("started",1,{run:"0"}),receipt("claimed",2),receipt("completed",3,{source:1}),receipt("failed",4,{stage:"ai:invalid"})]){
  assert.equal(workerParse(c),null);assert.equal(parseReceipt(c),null);assert.equal(selectPriorAttempt([c],opts).disposition,"HOLD");
 }
 assert.equal(selectPriorAttempt([{...a,user:{login:"founder",type:"User"}}],opts).disposition,"FRESH");
 const steps=parseDocument(readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8")).toJS().jobs.agent.steps;
 const pos=name=>steps.findIndex(s=>s.name===name);
 const gate=steps[pos("Reconcile prior runtime attempts before routing")].run;
 assert.ok(gate.includes("gh api --paginate"));assert.ok(gate.includes("select-prior-attempt.mjs"));assert.ok(gate.includes("exit 1"));
 assert.ok(pos("Reconcile prior runtime attempts before routing")<pos("Route"));
 assert.equal(steps[pos("Report a failed run")].run.includes("reduce report scope"),false);
});

test("combined worker reconciles history before review admission, claim and routing",()=>{
 const steps=parseDocument(readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8")).toJS().jobs.agent.steps;
 const p=n=>steps.findIndex(s=>s.name===n);
 assert.ok(p("Reconcile prior runtime attempts before routing")>=0);
 assert.ok(p("Reconcile prior runtime attempts before routing")<p("Verify review-repair admission before routing"));
 assert.ok(p("Verify review-repair admission before routing")<p("Route"));
 assert.ok(p("Route")<p("Claim admitted review repair exactly once"));
 assert.ok(p("Claim admitted review repair exactly once")<p("Record task attempt"));
});

test("issue revision must be controller-accepted and distinct from completed assignment",async()=>{
 const {issueTarget,selectPriorAttempt}=await import("../scripts/select-prior-attempt.mjs");
 const {createHash}=await import("node:crypto");
 const item={number:1},stage="ai:discovery",initial=issueTarget(item,[],stage);
 const source={id:10,created_at:new Date(t+10000).toISOString(),user:{type:"User",id:99},body:"/changes revise discovery"};
 const mark={...receipt("started",11),body:"<!-- ai-org:issue-revision issue=1 source=10 digest="+createHash("sha256").update(JSON.stringify(source.body)).digest("hex")+" -->"};
 const revised=issueTarget(item,[source,mark],stage);
 assert.notEqual(initial,revised);
 assert.equal(issueTarget(item,[source],stage),initial);
 assert.throws(()=>issueTarget(item,[{...source,body:"edited"},mark],stage));
 const done=receipt("completed",2,{stage});
 done.body+="\n<!-- ai-org:runtime-target "+initial+" -->";
 const opts={stage,mode:"standard",run:"999",attempt:1,target:initial};
 const terminal=(id,attempt)=>({id:Number(id),run_attempt:attempt,status:"completed",conclusion:"success"});
 assert.equal(selectPriorAttempt([done],opts,terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([done,source,mark],{...opts,target:revised},terminal).disposition,"RESUME");
 assert.equal(selectPriorAttempt([done],{...opts,stage:"ai:plan"},terminal).disposition,"RESUME");
});
test("independent reconciliation clears only the exact uncertain group",async()=>{
 const {selectPriorAttempt,parseReceipt,reconciliationDigest}=await import("../scripts/select-prior-attempt.mjs");
 const target="a".repeat(40)+":"+"b".repeat(40),opts={stage:"ai:build",mode:"standard",run:"999",attempt:1,target,issue:1,reviewerId:77,authorId:88};
 const failed=receipt("failed",1);
 failed.body+="\n<!-- ai-org:runtime-target "+target+" -->";
 const resolution={id:2,created_at:new Date(t+2000).toISOString(),user:{type:"User",id:77},body:"<!-- ai-org:runtime-reconciled:v1 issue=1 run=123 attempt=1 stage=ai:build target="+target+" digest="+reconciliationDigest([parseReceipt(failed)])+" -->\nVerified effects: checked exact diff and restored all partial writes."};
 const terminal=(id,attempt)=>({id:Number(id),run_attempt:attempt,status:"completed",conclusion:"failure"});
 assert.equal(selectPriorAttempt([failed],opts,terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([failed,resolution],opts,terminal).disposition,"RESUME");
 for(const bad of [{...resolution,user:{type:"User",id:78}},{...resolution,body:resolution.body.replace("issue=1","issue=2")},{...resolution,body:resolution.body.replace("run=123","run=456")},{...resolution,created_at:failed.created_at}]){
  assert.equal(selectPriorAttempt([failed,bad],opts,terminal).disposition,"HOLD");
 }
 assert.equal(selectPriorAttempt([failed,resolution],{...opts,authorId:77},terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([failed,resolution],opts,()=>null).disposition,"HOLD");
 assert.equal(selectPriorAttempt([failed,resolution,receipt("failed",3,{run:"456"})],opts,terminal).disposition,"HOLD");
});

test("scheduler claim is admitted only for its bound source, consumed only by exact successful linked run",async()=>{
 const {selectPriorAttempt}=await import("../scripts/select-prior-attempt.mjs");
 const target="a".repeat(40)+":"+"b".repeat(40),opts={stage:"ai:build",mode:"standard",run:"999",attempt:1,target,issue:1};
 const source=receipt("started",1);
 source.body+="\n<!-- ai-org:runtime-target "+target+" -->";
 const claim=receipt("claimed",2,{run:"456",source:1});
 const terminal=(id,attempt)=>({id:Number(id),run_attempt:attempt,status:"completed",conclusion:id==="123"?"cancelled":"success"});
 assert.equal(selectPriorAttempt([source,claim],opts,terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([source,claim],{...opts,recoveryClaim:"2"},terminal).disposition,"RESUME");
 assert.equal(selectPriorAttempt([source,claim],{...opts,recoveryClaim:"3"},terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([source,claim],{...opts,recoveryClaim:"2",target:"c".repeat(40)+":"+"b".repeat(40)},terminal).disposition,"HOLD");
 const done=receipt("completed",3,{run:"789"});
 done.body+="\n<!-- ai-org:runtime-target "+target+" -->\n<!-- ai-org:runtime-recovery-claim 2 -->";
 assert.equal(selectPriorAttempt([source,claim,done],{...opts,stage:"ai:qa"},terminal).disposition,"RESUME");
 assert.equal(selectPriorAttempt([source,claim,done],opts,terminal).disposition,"HOLD");
 const later={...opts,target:"c".repeat(40)+":"+"b".repeat(40)};
 assert.equal(selectPriorAttempt([source,claim,done],later,terminal).disposition,"RESUME");
 assert.equal(selectPriorAttempt([source,claim,done],{...later,recoveryClaim:"2"},terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([source,claim,{...done,body:done.body.replace("claim 2","claim 3")}],{...opts,stage:"ai:qa"},terminal).disposition,"HOLD");
});

test("legacy completed discovery only resumes for a later verified founder revision",async()=>{
 const {issueTarget,selectPriorAttempt}=await import("../scripts/select-prior-attempt.mjs");
 const {createHash}=await import("node:crypto");
 const item={number:1},stage="ai:discovery",done=receipt("completed",2,{stage});
 const source={id:10,created_at:new Date(t+10000).toISOString(),user:{type:"User",id:99},body:"/changes revise discovery"};
 const mark={...receipt("started",11),body:"<!-- ai-org:issue-revision issue=1 source=10 digest="+createHash("sha256").update(JSON.stringify(source.body)).digest("hex")+" -->"};
 const target=issueTarget(item,[source,mark],stage),opts={stage,mode:"standard",run:"999",attempt:1,issue:1,target};
 const terminal=(id,attempt)=>({id:Number(id),run_attempt:attempt,status:"completed",conclusion:"success"});
 assert.equal(selectPriorAttempt([done,source,mark],opts,terminal).disposition,"RESUME");
 assert.equal(selectPriorAttempt([done],{...opts,target:issueTarget(item,[],stage)},terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([done,source],opts,terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([done,source,{...mark,user:{type:"User",id:99}}],opts,terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([done,{...source,created_at:new Date(t+1000).toISOString()},mark],opts,terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([done,source,mark],{...opts,target:issueTarget(item,[],stage)},terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([{...done,body:done.body+"\n<!-- ai-org:runtime-target malformed -->"},source,mark],opts,terminal).disposition,"HOLD");
 assert.equal(selectPriorAttempt([done,source,mark],opts,()=>null).disposition,"HOLD");
 const completedRevision={...receipt("completed",12,{stage,run:"456"}),body:receipt("completed",12,{stage,run:"456"}).body+"\n<!-- ai-org:runtime-target "+target+" -->"};
 assert.equal(selectPriorAttempt([done,source,mark,completedRevision],opts,terminal).disposition,"HOLD");
});
