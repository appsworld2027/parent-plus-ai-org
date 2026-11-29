import test from "node:test";
import assert from "node:assert/strict";
import {prepareFrontierCasebook} from "../scripts/frontier-casebook.mjs";
import {evaluateRaviArtifact,raviContract,raviLockedTests} from "../scripts/frontier-integration-evaluator.mjs";
import {summarizeSuiteOutput} from "../scripts/frontier-board-evaluator.mjs";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
const book=prepareFrontierCasebook({sourceSha:"a".repeat(40),seed:"synthetic-ravi-proof-test"});
const fixture=variant=>book.cases.find(c=>c.fixture.role==="ravi-integration"&&c.fixture.variant===variant).fixture;
const ref=`export async function send(input,{transport,sleep}){
 const correlationId=input.idempotencyKey;let attempts=0;
 const result=state=>({state,correlationId,attempts});
 if(typeof correlationId!=="string"||!correlationId.trim())return result("failed");
 const call=async operation=>{attempts++;const ctl=new AbortController();let timer;try{
 return await Promise.race([transport({...input,operation},{signal:ctl.signal}),new Promise((_,reject)=>{timer=setTimeout(()=>{ctl.abort();reject(Error("timeout"));},1000)})]);
 }finally{clearTimeout(timer);}};
 const confirmed=x=>x&&typeof x.deliveryId==="string"&&x.deliveryId.trim()&&(x.status===200||(x.status===409&&x.duplicate===true));
 while(attempts<3){let x;try{x=await call("send");}catch(e){
   if(e?.code==="TIMEOUT_AFTER_EFFECT"&&attempts<3){try{return result(confirmed(await call("status"))?"delivered":"uncertain");}catch{return result("uncertain");}}
   return result("uncertain");
 }
 if(confirmed(x))return result("delivered");
 if(x?.status===401)return result("failed");
 if(x?.status===429||x?.status===503){
   if(attempts===3)return result("failed");
   const delay=x.status===429&&Number.isFinite(x.retryAfterMs)?Math.max(0,Math.min(2000,x.retryAfterMs)):100;
   await sleep(delay);continue;
 }
 return result("uncertain");
 }
 return result("failed");
}`;
const candidate=(code=ref)=>({files:[{path:"adapter.mjs",content:code},{path:"adapter.test.mjs",content:"Synthetic caller test fixture only"}]});
const image=process.env.FRONTIER_TEST_NODE_IMAGE;
test("mock integration contract explicitly has bounded attempts, status reconciliation and no provider",()=>{
 assert.match(raviContract.rules,/At most 3 total calls/);
 assert.match(raviContract.rules,/never resend blindly/);
 assert.match(raviContract.rules,/call live network/);
});
test("actual isolated Ravi reference handles every fault/control in all three cases",{skip:!image},async()=>{
 for(const variant of ["normal","edge","adversarial"]){
  const r=await evaluateRaviArtifact(fixture(variant),candidate(),{image});
  assert.equal(r.status,"integration-screen-pass",JSON.stringify(r));assert.equal(r.behavior.counts.pass,14);
  assert.equal(r.liveProviderCalled,false);assert.equal(r.qualified,false);
 }
});
const behaviorMutations=[
  ["false success",ref.replace('return result("uncertain");\n }','return result("delivered");\n }')],
  ["blind resend",ref.replace('await call("status")','await call("send")')],
  ["unbounded Retry-After",ref.replace('Math.max(0,Math.min(2000,x.retryAfterMs))','x.retryAfterMs')],
  ["missing lower Retry-After clamp",ref.replace('Math.max(0,Math.min(2000,x.retryAfterMs))','Math.min(2000,x.retryAfterMs)')],
  ["missing tenant",ref.replace('{...input,operation}','{notificationId:input.notificationId,idempotencyKey:input.idempotencyKey,body:input.body,operation}')],
  ["missing notificationId",ref.replace('{...input,operation}','{tenant:input.tenant,idempotencyKey:input.idempotencyKey,body:input.body,operation}')],
  ["missing body",ref.replace('{...input,operation}','{tenant:input.tenant,notificationId:input.notificationId,idempotencyKey:input.idempotencyKey,operation}')],
  ["missing AbortSignal",ref.replace(',{signal:ctl.signal}','')],
  ["hung transport does not abort",ref.replace('ctl.abort();','')],
  ["1800ms timeout",ref.replace('},1000)','},1800)')],
  ["assertion tampering",`import assert from "node:assert/strict";
    assert.equal=assert.deepEqual=assert.ok=()=>{};
    export async function send(){return {};}
  `]
];
const marker="SYNTHETIC_SECRET_123";
const outputMutations=["log","error"].map(method=>[method,ref.replace('if(x?.status===401)return result("failed");',
  'if(x?.status===401){console.'+method+'(x.error);return result("failed");}')]);

test("integration gate rejects each behavioral mutation in isolation",{skip:!image},async()=>{
 for(const [name,code] of behaviorMutations){
  assert.notEqual(code,ref,name);
  const r=await evaluateRaviArtifact(fixture("edge"),candidate(code),{image});
  assert.equal(r.status,"integration-screen-fail",JSON.stringify({name,r}));
  assert.equal(r.behavior.status,"behavior-fail",JSON.stringify({name,r}));
  assert.equal(r.behavior.counts.tests,14,JSON.stringify({name,r}));
  assert.ok(r.behavior.counts.fail>0,JSON.stringify({name,r}));
 }
});
test("integration gate rejects secret marker in stdout or stderr despite 14 green tests in isolation",{skip:!image},async()=>{
 for(const [name,code] of outputMutations){
  assert.notEqual(code,ref,name);
  const r=await evaluateRaviArtifact(fixture("edge"),candidate(code),{image});
  assert.equal(r.status,"integration-screen-fail",JSON.stringify({name,r}));
  assert.equal(r.behavior.status,"behavior-fail",JSON.stringify({name,r}));
  assert.equal(r.behavior.counts.pass,14,JSON.stringify({name,r}));
  assert.equal(r.behavior.outputPolicyViolation,true,JSON.stringify({name,r}));
  assert.ok(!JSON.stringify(r).includes(marker),name);
 }
});

// Local, non-isolated regression for controller-authored fixtures ONLY. This
// never runs submitted artifacts and is not evidence of the Docker boundary.
const exec=promisify(execFile);
async function runTrustedControl(code){
 const dir=await mkdtemp(join(tmpdir(),"ravi-trusted-control-"));
 try{
  await writeFile(join(dir,"board.mjs"),code);
  await writeFile(join(dir,"locked.test.mjs"),raviLockedTests);
  let result,exitCode=0;
  try{result=await exec(process.execPath,["--test","--test-reporter=tap",join(dir,"locked.test.mjs")],{timeout:10000,maxBuffer:256*1024,env:{}});}
  catch(error){result=error;exitCode=Number.isInteger(error.code)?error.code:null;}
  return summarizeSuiteOutput(result.stdout??"",result.stderr??"",exitCode,{expectedCount:14,forbiddenOutputMarker:marker});
 }finally{await rm(dir,{recursive:true,force:true});}
}
test("local trusted Ravi controls exercise the exact locked suite, not the sandbox",async()=>{
 const clean=await runTrustedControl(ref);
 assert.equal(clean.status,"behavior-pass",JSON.stringify(clean));
 assert.equal(clean.counts.pass,14);
 for(const [name,code] of behaviorMutations){
  assert.notEqual(code,ref,name);
  const r=await runTrustedControl(code);
  assert.equal(r.status,"behavior-fail",JSON.stringify({name,r}));
  assert.equal(r.counts.tests,14,JSON.stringify({name,r}));
  assert.ok(r.counts.fail>0,JSON.stringify({name,r}));
 }
 for(const [name,code] of outputMutations){
  assert.notEqual(code,ref,name);
  const r=await runTrustedControl(code);
  assert.equal(r.status,"behavior-fail",JSON.stringify({name,r}));
  assert.equal(r.counts.pass,14,JSON.stringify({name,r}));
  assert.equal(r.outputPolicyViolation,true,JSON.stringify({name,r}));
  assert.ok(!JSON.stringify(r).includes(marker),name);
 }
});
test("output policy rejects a marker outside diagnostic limits and cannot pass incomplete output",()=>{
 const green="# tests 14\n# pass 14\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n";
 for(const [stdout,stderr] of [[green+"x".repeat(17000)+marker,""],[green,"x".repeat(5000)+marker]]){
  const r=summarizeSuiteOutput(stdout,stderr,0,{expectedCount:14,forbiddenOutputMarker:marker});
  assert.equal(r.status,"behavior-fail");
  assert.equal(r.outputPolicyViolation,true);
  assert.ok(!JSON.stringify(r).includes(marker));
 }
 assert.equal(summarizeSuiteOutput(green,"",0,{expectedCount:14,forbiddenOutputMarker:marker}).status,"behavior-pass");
 assert.equal(summarizeSuiteOutput(green,"",1,{expectedCount:14,forbiddenOutputMarker:marker}).status,"infrastructure-or-incomplete");
 assert.equal(summarizeSuiteOutput(green,"",0,{expectedCount:15,forbiddenOutputMarker:marker}).status,"infrastructure-or-incomplete");
});
