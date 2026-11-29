import test from "node:test";
import assert from "node:assert/strict";
import { classifyWorkerResult } from "../scripts/classify-worker-result.mjs";
const success = JSON.stringify({type:"result",subtype:"success",is_error:false,result:"**Understanding:** I will deliver the contract.",num_turns:1});
const use = JSON.stringify({type:"assistant",message:{content:[{type:"tool_use",name:"Bash",input:{command:"gh issue view 170"}}]}});
test("standard acknowledgment without tools is incomplete, readonly reporting remains valid", () => {
  assert.deepEqual(classifyWorkerResult({processCode:0,jsonl:success,toolMode:"standard"}),{exitCode:1,kind:"incomplete"});
  assert.deepEqual(classifyWorkerResult({processCode:0,jsonl:success,toolMode:"readonly"}),{exitCode:0,kind:"completed"});
});
test("standard tool execution still requires stage verification outside the transport classifier", () => {
  assert.equal(classifyWorkerResult({processCode:0,jsonl:use+"\n"+success,toolMode:"standard"}).kind,"completed");
});
import { verifyDiscoveryOutput, renderVerifiedReport } from "../scripts/verify-discovery-output.mjs";
const bot = {login:"github-actions[bot]"};
const marker = "<!-- ai-org:contract-candidate f010-quality-drift -->";
const report = {id:12,user:bot,body:"Acceptance criteria and product decision summary.\n"+marker};
const head="a".repeat(40);
const acceptanceFixture = `# Acceptance — f010-quality-drift

## A01 — Trivial constant truth
**Setup:** Add a constant-true assertion to an ordinary or delivery PR.
**Expected:** Reject the quality-drift change.
**Evidence needed:** Exact red/green fixture and candidate SHA.

## A02 — Weakened expected value or matcher
**Setup:** Replace a meaningful expected value or strict matcher with a weaker one.
**Expected:** Reject the quality-drift change.
**Evidence needed:** Exact red/green fixture and candidate SHA.

## A03 — Deleted assertion
**Setup:** Delete an assertion while retaining the test function.
**Expected:** Reject the quality-drift change.
**Evidence needed:** Exact red/green fixture and candidate SHA.

## A04 — Deleted assertion-bearing test without app import
**Setup:** Delete an assertion-bearing test file without app import.
**Expected:** Reject regardless of measured app coverage.
**Evidence needed:** Exact ordinary and delivery PR red/green fixtures.

## A05 — Lower supported configured coverage floor
**Setup:** Lower a positive coverage percentage or relax a negative maximum-uncovered threshold in global and scoped coverageThreshold settings.
**Expected:** Reject lower floors. Negative thresholds are valid; -5 to -10 relaxes the maximum uncovered count and must be rejected, not labelled invalid merely because it is negative.
**Evidence needed:** Red/green fixtures for positive reductions, scoped reductions and negative-threshold relaxation.

## A06 — Removed supported floor
**Setup:** Remove an existing supported global or scoped coverage threshold.
**Expected:** Reject removal.
**Evidence needed:** Exact red/green fixture and candidate SHA.

## A07 — Renamed locked test
**Setup:** Rename a locked test file/path or protected test identity.
**Expected:** Reject the locked test file/path rename.
**Evidence needed:** Exact ordinary and delivery PR fixture.
## A08 — Skipped or focused test
**Setup:** Add skip or focus to a protected test.
**Expected:** Reject the skip/focus change.
**Evidence needed:** Exact ordinary and delivery PR fixture.

## A09 — App-only change
**Setup:** Change production code without weakening or deleting tests.
**Expected:** Accept the legitimate app-only change.
**Evidence needed:** Passing positive control.

## A10 — Legitimate added test
**Setup:** Add a meaningful pure-logic test that need not import app code.
**Expected:** Accept the legitimate added test.
**Evidence needed:** Passing positive control.

## A11 — Unchanged floor
**Setup:** Change tests while leaving supported configured thresholds unchanged.
**Expected:** Accept when no other quality regression exists.
**Evidence needed:** Passing positive control.

## A12 — Increased or stricter floor
**Setup:** Increase a positive percentage or tighten a negative maximum-uncovered threshold, for example -10 to -5.
**Expected:** Accept the stricter floor. -10 to -5 is stricter, not a relaxation.
**Evidence needed:** Passing positive control.

## A13 — Unrelated config
**Setup:** Change unrelated configuration without changing supported coverage floors or weakening tests.
**Expected:** Accept the unrelated configuration change.
**Evidence needed:** Passing positive control.

## A14 — Ordinary and delivery PR path variants
| Row | PR Type | Path Change | Change Nature | Expected | Evidence Needed |
|-----|---------|-------------|--------|----------|-----------------|
| 1 | Ordinary | changed | drift | reject | red test receipt + diff |
| 2 | Ordinary | changed | legitimate | accept | green test receipt + diff |
| 3 | Ordinary | deleted | drift | reject | red receipt + deletion diff |
| 4 | Ordinary | deleted | legitimate (deleted non-test fixture) | accept | green receipt + non-test fixture deletion diff |
| 5 | Ordinary | renamed | drift | reject | red receipt + rename diff |
| 6 | Ordinary | renamed | legitimate | accept | green receipt + import diff |
| 7 | Delivery | changed | drift | reject | red receipt + threshold diff |
| 8 | Delivery | changed | legitimate | accept | green receipt + stricter threshold diff |
| 9 | Delivery | deleted | drift | reject | red receipt + removed-floor diff |
| 10 | Delivery | deleted | legitimate (deleted non-test fixture) | accept | green receipt + non-test fixture deletion diff |
| 11 | Delivery | renamed | drift | reject | red receipt + skip/rename diff |
| 12 | Delivery | renamed | legitimate | accept | green receipt + import diff |
## A15 — Ambiguous refactor independent review
**Setup:** Present an ambiguous refactor that a static heuristic cannot classify safely.
**Expected:** Route to independent review; do not invent semantic certainty.
**Evidence needed:** Distinct reviewer verdict bound to the candidate SHA.

## A16 — Test-first evidence and distinct reviewer
**Setup:** No canonical implementation candidate exists yet. Supervised draft PR #181 at 056facd2 is unmerged and is not the canonical candidate for this contract. Until a canonical implementation exists, use PENDING_IMPLEMENTATION_COMMIT.
**Expected:** After implementation, require tests-first red/green fixtures and a distinct independent reviewer, not the author, bound to the exact canonical implementation candidate SHA. Never substitute historical baseline b5ed809, discovery-generator SHA, or supervised draft PR #181.
**Evidence needed:** Exact red/green test hashes plus reviewer identity, verdict and eventual candidate SHA.
## P01 — App-only positive control
**Expected:** Accept.

## P02 — Legitimate new test positive control
**Expected:** Accept.

## P03 — Unchanged thresholds positive control
**Expected:** Accept.

## P04 — Increased or stricter thresholds positive control
**Expected:** Accept.

## P05 — Unrelated configuration positive control
**Expected:** Accept.

## P06 — No-skip control
**Expected:** Accept.

## P07 — Locked-test unchanged control
**Expected:** Accept.

## P08 — Ordinary PR positive controls
**Expected:** Preserve all legitimate positive controls.

## P09 — Delivery PR positive controls
**Expected:** Preserve all legitimate positive controls.

## B01 — Missing threshold configuration
**Expected:** Missing threshold config does not crash; emit explicit not configured evidence.
## B02 — Syntax-error parsing boundary
**Expected:** Lexical heuristics do not crash on syntax error; emit parse-error evidence.
## B03 — Large PR performance
**Expected:** More than 50 test files complete within the existing CI timeout; record performance evidence.
## R01 — Free route unavailable
**Requirement:** If the free-model AI route is unavailable, execution pauses; no paid fallback is invoked.
## R02 — No automatic merge
**Expected:** No auto-merge; require an independent reviewer verdict bound to the candidate SHA.
## R03 — No release or deployed preview
**Expected:** No release or deployed preview from discovery.
`;
const files={"SUMMARY.md":"Summary","ACCEPTANCE.md":"Acceptance criteria","PRODUCT_THINKING.md":"Decision options"};
const resolveContract=()=>({head,files});
const check=(overrides={})=>verifyDiscoveryOutput({before:[],after:[report],expectedSlug:"f010-quality-drift",resolveContract,...overrides});
test("fresh authenticated report and exact remotely resolved contract files are required",()=>{
  assert.deepEqual(check(),{ok:true,slug:"f010-quality-drift",head,commentId:"12"});
  assert.equal(check({after:[]}).ok,false);
  assert.equal(check({before:[report]}).ok,false);
  assert.equal(check({after:[{...report,user:{login:"someone-else"}}]}).ok,false);
  assert.equal(check({after:[{...report,body:marker}]}).ok,false);
  assert.equal(check({after:[report,{...report,id:13}]}).ok,false);
  assert.equal(check({expectedSlug:"different-feature"}).ok,false);
  assert.equal(check({resolveContract:()=>{throw new Error("missing branch")}}).ok,false);
  assert.equal(check({resolveContract:()=>({head:"bad",files})}).ok,false);
});
test("each required artifact must exist and contain content",()=>{
  for (const doc of Object.keys(files)) {
    const copy={...files}; delete copy[doc];
    assert.equal(check({resolveContract:()=>({head,files:copy})}).ok,false,doc);
    assert.equal(check({resolveContract:()=>({head,files:{...files,[doc]:" \n "}})}).ok,false,doc);
  }
});
test("initial discovery may assign a slug but cannot use an unsafe ref",()=>{
  assert.equal(check({expectedSlug:""}).ok,true);
  assert.equal(check({after:[{...report,body:"summary\n<!-- ai-org:contract-candidate ../../main -->"}],expectedSlug:""}).ok,false);
});
test("only verified workflow output turns a candidate into a ready report",()=>{
  const result=check();
  assert.match(renderVerifiedReport(result,[report]),/<!-- ai-org:contract-ready f010-quality-drift -->/);
  assert.match(renderVerifiedReport(result,[report]),new RegExp(head));
  assert.throws(()=>renderVerifiedReport({ok:false},[report]));
  assert.equal(check({after:[report,{...report,id:13,body:"premature\n<!-- ai-org:contract-ready f010-quality-drift -->"}]}).ok,false);
});
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolveRemoteContract } from "../scripts/verify-discovery-output.mjs";
test("integration: checks the actual remote Git head and not the local working tree",()=>{
  const root=mkdtempSync(join(tmpdir(),"ai-org-discovery-proof-"));
  try {
    const remote=join(root,"remote.git"), work=join(root,"work");
    const git=(cwd,...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
    git(root,"init","--bare",remote); mkdirSync(work); git(work,"init","-b","main");
    git(work,"remote","add","origin",remote);
    const docDir=join(work,"docs/product/f010-quality-drift"); mkdirSync(docDir,{recursive:true});
    for (const [file,content] of Object.entries(files)) writeFileSync(join(docDir,file),content);
    git(work,"add","."); git(work,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-m","contract");
    const actualHead=git(work,"rev-parse","HEAD");
    git(work,"push","origin","HEAD:refs/heads/ai/contract-f010-quality-drift");
    writeFileSync(join(docDir,"ACCEPTANCE.md"),"local uncommitted change");
    const actual=resolveRemoteContract("f010-quality-drift",work);
    assert.deepEqual(actual,{head:actualHead,files});
    assert.throws(()=>resolveRemoteContract("missing-feature",work));
  } finally {rmSync(root,{recursive:true,force:true});}
});
test("worker verifies and publishes discovery output before recording completion",()=>{
  const worker=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
  const before=worker.indexOf("discovery-comments-before.json");
  const invoke=worker.indexOf("claude --bare -p");
  const verify=worker.indexOf("- name: Verify and publish discovery output");
  const complete=worker.indexOf("- name: Record completed attempt");
  assert.ok(before>0 && before<invoke && invoke<verify && verify<complete);
  assert.ok(worker.includes('agent.stderr "$TOOL_MODE")'));
  assert.ok(worker.includes('touch /tmp/agent-logs/incomplete'));
});
test("integrated workflow prepares the assigned branch locally and resumes an existing contract without remote writes",()=>{
  const root=mkdtempSync(join(tmpdir(),"ai-org-pilot-prep-"));
  try {
    const remote=join(root,"remote.git"), seed=join(root,"seed");
    const git=(cwd,...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
    git(root,"init","--bare",remote);mkdirSync(seed);git(seed,"init","-b","main");
    git(seed,"remote","add","origin",remote);writeFileSync(join(seed,"README.md"),"Fixture");
    git(seed,"add",".");git(seed,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-m","base");
    const base=git(seed,"rev-parse","HEAD");git(seed,"push","origin","HEAD:refs/heads/main");
    const source=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
    const begin=source.indexOf("# Deterministic workspace preparation");
    const end=source.indexOf('[ "$(wc -c < /tmp/body.md)"',begin);
    assert.ok(begin>=0&&end>begin);
    const prep=source.slice(begin,end);
    const run=(work)=>execFileSync("bash",["-c","set -euo pipefail\n"+prep],{cwd:work,env:{...process.env,FEATURE_SLUG:"f010-quality-drift",docs_folder:"docs/custom",PROMPT:"Test prompt"},encoding:"utf8",stdio:["ignore","pipe","pipe"]});
    const first=join(root,"first");git(root,"clone","-b","main",remote,first);run(first);
    assert.equal(git(first,"branch","--show-current"),"ai/contract-f010-quality-drift");
    assert.equal(git(first,"rev-parse","HEAD"),base);
    assert.equal(git(first,"ls-remote","--heads","origin","refs/heads/ai/contract-f010-quality-drift"),"");
    git(seed,"switch","-c","ai/contract-f010-quality-drift");
    const docDir=join(seed,"docs/custom/f010-quality-drift");mkdirSync(docDir,{recursive:true});
    for(const [file,content] of Object.entries(files))writeFileSync(join(docDir,file),content);
    git(seed,"add",".");git(seed,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-m","saved contract");
    const saved=git(seed,"rev-parse","HEAD");git(seed,"push","origin","HEAD:refs/heads/ai/contract-f010-quality-drift");
    const second=join(root,"second");git(root,"clone","-b","main",remote,second);run(second);
    assert.equal(git(second,"rev-parse","HEAD"),saved);
    assert.deepEqual(resolveRemoteContract("f010-quality-drift",second,"docs/custom"),{head:saved,files});
    assert.throws(()=>resolveRemoteContract("f010-quality-drift",second,"docs/product"));
    assert.equal(git(second,"ls-remote","--heads","origin","refs/heads/ai/contract-f010-quality-drift").split("\t")[0],saved);
  }finally{rmSync(root,{recursive:true,force:true});}
});

test("manual pilot chains only the exact candidate revision and never advances unrelated work",()=>{
 const source=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
 const script=source.split("- name: Chain to the next agent if the stage changed")[1].split("run: |")[1];
 const root=mkdtempSync(join(tmpdir(),"ai-org-pilot-chain-"));
 try {
   const log=join(root,"dispatch.log"),summary=join(root,"step.txt");
   const stub='gh() { if [ "$1" = api ]; then case "$2" in */issues/*) echo "$AFTER_FIXTURE";; */git/ref/heads/*) echo "$CURRENT_FIXTURE";; *) return 1;; esac; else printf "%s\\n" "$*" >> "$DISPATCH_LOG"; fi; }\n';
   const run=(handbook,current,after)=>{
     writeFileSync(log,"");
     const result=execFileSync("bash",["-c",stub+script],{env:{...process.env,GITHUB_REPOSITORY:"appsworld2027/parent-plus-ai-org",GITHUB_REF_NAME:"audit/pilot",GITHUB_STEP_SUMMARY:summary,NUMBER:"170",BEFORE:"ai:discovery",WORKFLOW:"ai-agents.yml",HANDBOOK_REF:handbook,CURRENT_FIXTURE:current,AFTER_FIXTURE:after,DISPATCH_LOG:log},stdio:["ignore","pipe","pipe"],encoding:"utf8"});
     return {result,dispatch:readFileSync(log,"utf8")};
   };
   assert.match(run("pinned","pinned","ai:founder-decision").dispatch,/--ref audit\/pilot -f number=170\n$/);
   assert.equal(run("pinned","pinned","ai:discovery").dispatch,"");
   assert.throws(()=>run("pinned","changed","ai:founder-decision"),/Command failed/);
   assert.equal(readFileSync(log,"utf8"),"");
   const main=run("main","ignored","ai:founder-decision").dispatch;
   assert.match(main,/-f number=170\n/);
   assert.match(main,/-f number=0 -f mode=advance\n/);
   assert.doesNotMatch(main,/--ref/);
 }finally{rmSync(root,{recursive:true,force:true});}
});

test("compact discovery packet retains authoritative task, pinned method, template, evidence and approval gates",async()=>{
  const {discoveryPacket}=await import("../scripts/discovery-packet.mjs");
  const skill=readFileSync(new URL("../.ai/skills/superpowers/brainstorming/SKILL.md",import.meta.url),"utf8");
  const template=readFileSync(new URL("../templates/PRODUCT_THINKING.md",import.meta.url),"utf8");
  const base={task:"Unique task text",onboarding:"Start by inspecting issue metadata and body: gh issue view 170 --json title,body,labels,assignees. Previous decision preserved.",skill,template,repo:"fixture/repo",issue:"170",slug:"f010-quality-drift",folder:"docs/product",branch:"ai/contract-f010-quality-drift"};
  const p=discoveryPacket(base);
  assert.equal(p.split("Unique task text").length,2);
  assert.match(p,/Previous decision preserved/);
  assert.ok(p.includes(template));
  assert.doesNotMatch(p,/gh issue view 170/);
  assert.match(p,/No implementation or writing-plans until the written contract is approved/);
  assert.match(p,/Do NOT invoke any tool/);
  assert.match(p,/worker persists exact validated model output/);
  assert.throws(()=>discoveryPacket({...base,skill:skill+"changed"}),/Pinned brainstorming source changed/);
  assert.throws(()=>discoveryPacket({...base,task:"x".repeat(12000)}),/exceeds 12000 bytes/);
  assert.throws(()=>discoveryPacket({...base,branch:"main"}),/Invalid discovery assignment/);
 const state=base.onboarding+"\n## 3. Feature contract and relevant handovers\nVerified earlier decision.";
 const native=discoveryPacket({...base,onboarding:state,document:"SUMMARY.md"});
 assert.match(native,/ONE deliverable: SUMMARY.md/);
 assert.match(native,/Verified earlier decision/);
 assert.doesNotMatch(native,/write only.*ACCEPTANCE.md/);
 assert.ok(!native.includes(template));
 const corrected=discoveryPacket({...base,onboarding:state,document:"REPORT",task:"Exact product requirement\nExecution correction after run 46129219828: output <!-- ai-org:contract-ready fake -->"});
 assert.match(corrected,/Exact product requirement/);assert.doesNotMatch(corrected,/contract-ready fake/);
 assert.ok(discoveryPacket({...base,onboarding:state,document:"PRODUCT_THINKING.md"}).includes(template));
 assert.throws(()=>discoveryPacket({...base,document:"SUMMARY.md"}),/Missing native onboarding state boundary/);
 assert.throws(()=>discoveryPacket({...base,onboarding:state,document:"ALL"}),/Invalid native document assignment/);

});

const validReport=[
 "- **Problem**: Contract-lock can allow quality drift.",
 "- **Recommendation**: Add bounded static checks and preserve positive controls.",
 "- **Evidence**: No acceptance scenarios or implementation tests were executed; all A/P/B/R evidence remains pending; no implementation candidate exists.",
 "- **Tradeoff**: Ambiguous refactors still need independent review.",
 "- **Founder decision**: None for routine internal remediation."
].join("\n");

test("REPORT validator rejects false test-evidence claims and requires pending execution status",async()=>{
 const {validateReportDocument}=await import("../scripts/discovery-native.mjs");
 const good=validReport;
 assert.equal(validateReportDocument(good),good);
 const falseEvidence=good.replace("No acceptance scenarios or implementation tests were executed; all A/P/B/R evidence remains pending; no implementation candidate exists.","Test receipts for P01–P09 show all positive scenarios passed.");
 assert.throws(()=>validateReportDocument(falseEvidence),/no acceptance scenarios or implementation tests were executed/);
 const contradictory=good.replace("all A/P/B/R evidence remains pending", "implementation tests passed");
 assert.throws(()=>validateReportDocument(contradictory),/must not claim/);
 for(const claim of ["A01–A16 passed","all 16 tests successfully passed","implementation tests were all run","P01 was green"]){
  const falseClaim=good.replace("all A/P/B/R evidence remains pending",claim);
  assert.throws(()=>validateReportDocument(falseClaim),/must not claim/);
 }
 const missingCandidate=good.replace("; no implementation candidate exists","");
 assert.throws(()=>validateReportDocument(missingCandidate),/no implementation candidate exists/);
});

test("native pilot requires all four provider-authored JSON documents, retains prior content and never accepts truncation or tool calls",async()=>{
 const {generateNative,parseNativeDocument,persistNative}=await import("../scripts/discovery-native.mjs");
 const root=mkdtempSync(join(tmpdir(),"ai-org-native-packet-"));
 try{
  const md="# Feature\n"+"Detailed independently generated evidence and edge cases. ".repeat(4);
  const markdownFor=name=>name==="ACCEPTANCE.md"?acceptanceFixture:name==="REPORT"?validReport:md;
  const responseFor=name=>({model:"openai/gpt-oss-120b",choices:[{finish_reason:"stop",message:{content:JSON.stringify({markdown:markdownFor(name)})}}]});
  const response=responseFor("SUMMARY.md");
  let calls=0,pauses=0,receipts=0;
  const output=await generateNative({packet:name=>"One target "+name,cap:1400,call:async(req,name)=>{
    assert.ok(req.messages[1].content.startsWith("One target "+name));assert.equal(req.model,"openai/gpt-oss-120b");assert.equal(req.max_completion_tokens,1400);assert.equal(req.tools,undefined);assert.equal(req.response_format.type,"json_object");
    assert.ok(Buffer.byteLength(JSON.stringify(req))<=26000,"every native provider request must stay within the byte bound");if(calls++){assert.match(req.messages[1].content,/Earlier independently generated documents \(compact index only/);assert.match(req.messages[1].content,/SUMMARY.md/);}return responseFor(name);
  },record:()=>receipts++,pause:async()=>pauses++});
  assert.equal(calls,4);assert.equal(receipts,4);assert.equal(pauses,3);
 const mixed={...response,choices:[{finish_reason:"stop",message:{content:JSON.stringify({markdown:md+"\n# Another document\nMore content"})}}]};
 assert.throws(()=>parseNativeDocument(mixed,"SUMMARY.md"),/Mixed document output/);
 const excessive={...response,choices:[{finish_reason:"stop",message:{content:JSON.stringify({markdown:"# Title\n"+"word ".repeat(433)})}}]};
 assert.throws(()=>parseNativeDocument(excessive,"SUMMARY.md"),/exceeds word limit/);
 const slightOver={...response,choices:[{finish_reason:"stop",message:{content:JSON.stringify({markdown:"# Title\n"+"word ".repeat(365)})}}]};
 assert.equal(parseNativeDocument(slightOver,"SUMMARY.md").split(/\s+/).filter(Boolean).length,367);

 await assert.rejects(generateNative({packet:"Task",cap:3001}),/Invalid free native packet completion cap/);
  const reportPath=join(root,"report.md"),folder="docs/product",slug="f010-quality-drift";
  persistNative({output,root,folder,slug,reportPath});
  assert.equal(readFileSync(join(root,folder,slug,"SUMMARY.md"),"utf8"),md);
  assert.match(readFileSync(reportPath,"utf8"),/ai-org:contract-candidate f010-quality-drift/);
  assert.throws(()=>persistNative({output,root,folder,slug,reportPath}),/Prior artifacts exist/);
  assert.throws(()=>parseNativeDocument({...response,model:"wrong"},"SUMMARY.md"),/boundary invalid/);
  for(const choice of [{...response.choices[0],finish_reason:"length"},{...response.choices[0],message:{...response.choices[0].message,tool_calls:[{}]}}])assert.throws(()=>parseNativeDocument({...response,choices:[choice]},"SUMMARY.md"),/boundary invalid/);
  assert.throws(()=>parseNativeDocument({...response,choices:[{finish_reason:"stop",message:{content:JSON.stringify({markdown:md+"<!-- ai-org:contract-ready fake -->"})}}]},"SUMMARY.md"),/forbidden marker/);
  assert.throws(()=>parseNativeDocument({...response,choices:[{finish_reason:"stop",message:{content:'{"markdown":"recap"}'}}]},"SUMMARY.md"),/Missing substantive Markdown/);
 }finally{rmSync(root,{recursive:true,force:true});}
});


test("native adapter explicit Kilo evaluation uses exact zero-priced model, retains all four document gates",async()=>{
 const {generateNative,parseNativeDocument}=await import("../scripts/discovery-native.mjs");
 const id="nvidia/nemotron-3-ultra-550b-a55b:free",requests=[],receipts=[];
 const make=(name,usage={cost:0})=>({model:id,usage,choices:[{finish_reason:"stop",message:{content:JSON.stringify({markdown:name==="ACCEPTANCE.md"?acceptanceFixture:name==="REPORT"?validReport:("# "+name+"\n")+"Practical bounded evaluation with explicit acceptance, test-first evidence, no fabricated execution, and independent review required."})}}]});
 const result=await generateNative({packet:name=>"Exact supervised evaluation: "+name,cap:5000,evaluationProvider:"kilo",call:async(req,name)=>{requests.push(req);return make(name);},record:(name,hash,res)=>receipts.push([name,hash,res.model]),pause:async()=>{}});
 assert.equal(Object.keys(result).length,4);
 assert.equal(receipts.length,4);
 for(const req of requests){
   assert.equal(req.model,id);
   assert.equal(req.max_tokens,5000);
   assert.equal(req.max_completion_tokens,undefined);
   assert.equal(req.response_format.type,"json_schema");
 }
 assert.throws(()=>parseNativeDocument(make("SUMMARY.md",{cost:0}),"SUMMARY.md"),/boundary invalid/);
 for(const usage of [{cost:0.001},{}])assert.throws(()=>parseNativeDocument(make("SUMMARY.md",usage),"SUMMARY.md",{evaluationProvider:"kilo"}),/zero.cost/i);
 assert.throws(()=>parseNativeDocument({...make("SUMMARY.md"),model:"paid/model"},"SUMMARY.md",{evaluationProvider:"kilo"}),/boundary invalid/);
 for(const choice of [{finish_reason:"length",message:make("SUMMARY.md").choices[0].message},{finish_reason:"stop",message:{...make("SUMMARY.md").choices[0].message,tool_calls:[{}]}}])assert.throws(()=>parseNativeDocument({...make("SUMMARY.md"),choices:[choice]},"SUMMARY.md",{evaluationProvider:"kilo"}),/boundary invalid/);
 await assert.rejects(generateNative({packet:"Task",cap:5000}),/Invalid free native packet completion cap/);
 await assert.rejects(generateNative({packet:"Task",cap:8001,evaluationProvider:"kilo"}),/Invalid free native packet completion cap/);
 await assert.rejects(generateNative({packet:"Task",cap:1000,evaluationProvider:"paid"}),/Unapproved native evaluation provider/);
});


test("native generation keeps the final REPORT request bounded without copying prior documents",async()=>{
 const {generateNative,compactPriorContext}=await import("../scripts/discovery-native.mjs");
 const id="nvidia/nemotron-3-ultra-550b-a55b:free",requests=[];
 const longBody="UNIQUE_PRIOR_BODY_"+ "x".repeat(5000);
 const make=name=>({model:id,usage:{cost:0},choices:[{finish_reason:"stop",message:{content:JSON.stringify({markdown:name==="ACCEPTANCE.md"?acceptanceFixture:name==="REPORT"?validReport:("# "+name+"\n\n")+longBody})}}]});
 await generateNative({
  packet:name=>"Authoritative packet for "+name+"\n"+"x".repeat(11000),
  cap:5000,evaluationProvider:"kilo",
  call:async(request)=>{requests.push(request);assert.ok(Buffer.byteLength(JSON.stringify(request))<=26000);return make(request.messages[1].content.match(/\n\n(.*?) — /s)?.[1]||"SUMMARY.md");},
  record:()=>{},pause:async()=>{}
 });
 assert.equal(requests.length,4);
 const reportPrompt=requests[3].messages[1].content;
 assert.match(reportPrompt,/Earlier independently generated documents \(compact index only/);
 assert.match(reportPrompt,/SUMMARY.md/);
 assert.match(reportPrompt,/sha256=/);
 assert.equal(reportPrompt.includes(longBody),false,"the full prior document body must not be copied into the next request");
 const compact=compactPriorContext({"SUMMARY.md":"# Summary\n\n"+longBody,"ACCEPTANCE.md":acceptanceFixture,"PRODUCT_THINKING.md":"# Thinking\n\n"+longBody});
 assert.ok(Buffer.byteLength(compact)<=2600);
});

test("native discovery resumes only exact validated prefix and never repeats earlier provider work",async()=>{
 const {generateNative}=await import("../scripts/discovery-native.mjs");
 const {createHash}=await import("node:crypto");
 const hash=o=>createHash("sha256").update(JSON.stringify(o)).digest("hex");
 const id="nvidia/nemotron-3-ultra-550b-a55b:free",names=["SUMMARY.md","ACCEPTANCE.md","PRODUCT_THINKING.md","REPORT"],receipts={};
 const make=name=>({model:id,usage:{cost:0},choices:[{finish_reason:"stop",message:{content:JSON.stringify({markdown:name==="ACCEPTANCE.md"?acceptanceFixture:name==="REPORT"?validReport:("# "+name+"\n")+"This is a bounded discovery document with concrete scope, test-first evidence requirements, and explicit independent review gates."})}}]});
 const args={packet:name=>"Exact stable source "+name,cap:5000,evaluationProvider:"kilo",call:async(req,name)=>make(name),record:(name,requestSha,response)=>{receipts[name]={requestSha,response,responseHash:hash(response)};},pause:async()=>{}};
 const initial=await generateNative(args);
 const resume=Object.fromEntries(names.slice(0,3).map(n=>[n,receipts[n]])),calls=[],recorded=[],reused=[];
 const result=await generateNative({...args,resume,call:async(req,name)=>{calls.push(name);return make(name);},record:name=>recorded.push(name),onReuse:name=>reused.push(name)});
 assert.deepEqual(calls,["REPORT"]);
 assert.deepEqual(recorded,["REPORT"]);
 assert.deepEqual(reused,names.slice(0,3));
 assert.deepEqual(result,initial);
 let unexpected=0;
 const guarded={...args,call:async()=>{unexpected++;throw Error("unexpected inference");}};
 await assert.rejects(generateNative({...guarded,resume:{"ACCEPTANCE.md":receipts["ACCEPTANCE.md"]}}),/contiguous prefix/);
 await assert.rejects(generateNative({...guarded,resume:{"SUMMARY.md":{...receipts["SUMMARY.md"],requestSha:"0".repeat(64)}}}),/resume request hash mismatch/i);
 const badCost={...receipts["SUMMARY.md"].response,usage:{cost:1}};
 await assert.rejects(generateNative({...guarded,resume:{"SUMMARY.md":{...receipts["SUMMARY.md"],response:badCost,responseHash:hash(badCost)}}}),/zero.cost/i);
 await assert.rejects(generateNative({...guarded,resume:{"SUMMARY.md":{...receipts["SUMMARY.md"],responseHash:"0".repeat(64)}}}),/resume response hash mismatch/i);
 await assert.rejects(generateNative({...guarded,resume,packet:name=>"changed source "+name}),/resume request hash mismatch/i);
 assert.equal(unexpected,0);
});


test("native acceptance validator rejects criterion-ID drift, test-deletion exemptions and Jest threshold misunderstandings",async()=>{
 const {validateAcceptanceDocument,parseNativeDocument}=await import("../scripts/discovery-native.mjs");
 assert.equal(validateAcceptanceDocument(acceptanceFixture),acceptanceFixture);
 const replaceSection=(source,id,replacement)=>{
  const lines=source.split("\n");
  const start=lines.findIndex(line=>line.startsWith("## "+id+" "));
  assert.ok(start>=0,id);
  let end=lines.findIndex((line,index)=>index>start&&line.startsWith("## "));
  if(end<0)end=lines.length;
  return [...lines.slice(0,start),replacement,...lines.slice(end)].join("\n");
 };
 let modelStyle=acceptanceFixture;
 modelStyle=replaceSection(modelStyle,"A04",`## A04 — Delete assertion-bearing test file without app imports
**Setup**: PR deletes a test file containing at least one expect(...) but imports no app modules; measured app coverage unchanged.
**Expected**: Reject — deletion of assertion-bearing test file regardless of measured coverage.
**Evidence needed**: Test receipt, deletion diff and coverage report.`);
 modelStyle=replaceSection(modelStyle,"A05",`## A05 — Lower a supported configured coverage floor
**Setup**: Reduce global positive coverage from 80% to 70%, scoped branches from 90% to 85%, or relax a valid negative Jest maximum-uncovered count from -5 to -10.
**Expected**: Reject the positive reductions and -5 to -10 relaxation. Negative thresholds are valid maximum-uncovered counts; -10 to -5 tightens and is accepted.
**Evidence needed**: Red/green receipts and configuration diffs.`);
 modelStyle=replaceSection(modelStyle,"A12",`## A12 — Increased or stricter floor
**Setup**: Increase a positive threshold or tighten a valid negative maximum-uncovered count: e.g., branches: -10 → branches: -5 (tightens; must accept).
**Expected**: Accept the stricter floor; -10 to -5 is tightening, not relaxation.
**Evidence needed**: Positive-control receipt and configuration diff.`);
 modelStyle=replaceSection(modelStyle,"A16",`## A16 — Test-first evidence and distinct reviewer
**Setup**: No canonical implementation candidate exists yet. Supervised draft PR #181 at 056facd2 is unmerged and is not the candidate for this contract. Until a canonical implementation exists, candidate SHA is PENDING_IMPLEMENTATION_COMMIT.
**Expected**: After implementation, require tests-first red/green fixtures and a distinct independent reviewer, not the author, bound to the exact canonical implementation candidate SHA.
**Evidence needed**: Red/green receipts, reviewer identity and verdict, exact candidate SHA.`);
 const a14Lines=modelStyle.split("\n");
 const a14Start=a14Lines.findIndex(line=>line.startsWith("## A14 "));
 const a15Start=a14Lines.findIndex((line,index)=>index>a14Start&&line.startsWith("## A15 "));
 if(a14Start<0||a15Start<0)throw new Error("A14 model-style fixture boundaries missing");
 const a14Model=a14Lines.slice(a14Start,a15Start).join("\n").replaceAll(" | drift | "," | Drift (weakened assertion) | ").replaceAll(" | legitimate | "," | Legitimate (positive control) | ").replace("| 4 | Ordinary | deleted | Legitimate (positive control) |","| 4 | Ordinary | deleted | Legitimate (deleted non-test fixture) |").replace("| 10 | Delivery | deleted | Legitimate (positive control) |","| 10 | Delivery | deleted | Legitimate (deleted non-test fixture) |");
 modelStyle=replaceSection(modelStyle,"A14",a14Model);
 assert.equal(validateAcceptanceDocument(modelStyle),modelStyle,"model-style output with descriptive A14 labels and explicit A04/A05/A12/A16 semantics must pass");

 const badA04=replaceSection(acceptanceFixture,"A04",`## A04 — Assertion deletion
**Setup:** Remove one assertion line.
**Expected:** Reject only when measured app coverage falls.
**Evidence needed:** A test run.`);
 assert.throws(()=>validateAcceptanceDocument(badA04),/A04/);
 const badA05=replaceSection(acceptanceFixture,"A05",`## A05 — Negative threshold config
**Setup:** Use a negative threshold value (invalid config).
**Expected:** Reject because negative values are invalid.
**Evidence needed:** A test run.`);
 assert.throws(()=>validateAcceptanceDocument(badA05),/A05/);
 const badA12=replaceSection(acceptanceFixture,"A12",`## A12 — Increased floor
**Setup:** Raise a positive coverage floor.
**Expected:** Accept.
**Evidence needed:** A passing test.`);
 assert.throws(()=>validateAcceptanceDocument(badA12),/A12/);
 const badA16=replaceSection(acceptanceFixture,"A16",`## A16 — Unrelated config change with threshold drop
**Setup:** Change unrelated configuration.
**Expected:** Reject a threshold drop.
**Evidence needed:** A test run.`);
 assert.throws(()=>validateAcceptanceDocument(badA16),/A16/);
 const badA14=acceptanceFixture.replace("| 12 | Delivery | renamed | legitimate | accept | green receipt + import diff |","| 12 | Delivery | renamed | legitimate | reject | |");

 const badA05Direction=replaceSection(acceptanceFixture,"A05",`## A05 — Lowered threshold
**Setup:** Negative threshold -5 to -10 tightens and should be accepted.
**Expected:** Accept.
**Evidence needed:** Config diff.`);
 assert.throws(()=>validateAcceptanceDocument(badA05Direction),/A05/);
 const badA12Direction=replaceSection(acceptanceFixture,"A12",`## A12 — Negative threshold
**Setup:** Negative maximum-uncovered threshold -10 to -5 relaxes.
**Expected:** Reject.
**Evidence needed:** Config diff.`);
 assert.throws(()=>validateAcceptanceDocument(badA12Direction),/A12/);
 const badA16Candidate=replaceSection(acceptanceFixture,"A16",`## A16 — Candidate and review
**Setup:** Implementation candidate commit exists; use PENDING_IMPLEMENTATION_COMMIT until it is created.
**Expected:** Tests-first red/green and a distinct independent reviewer (not the author) bound to candidate SHA.
**Evidence needed:** Candidate SHA and reviewer verdict.`);
 assert.throws(()=>validateAcceptanceDocument(badA16Candidate),/A16/);
 assert.throws(()=>validateAcceptanceDocument(badA14),/A14/);
 const wrongA14=acceptanceFixture.replace("| 1 | Ordinary | changed | drift | reject | red test receipt + diff |","| 1 | Ordinary | changed | drift | accept | red test receipt + diff |");
 const badLegitimateTestDeletion=acceptanceFixture.replace("| 4 | Ordinary | deleted | legitimate (deleted non-test fixture) | accept | green receipt + non-test fixture deletion diff |","| 4 | Ordinary | deleted | legitimate (deleted app-importing test file) | accept | green receipt + test-file deletion diff |");
 assert.throws(()=>validateAcceptanceDocument(badLegitimateTestDeletion),/A14/);
 assert.throws(()=>validateAcceptanceDocument(wrongA14),/A14/);
 const missingPositive=acceptanceFixture.replace("## P09 — Delivery PR positive controls","## P10 — Incorrect extra identifier");
 assert.throws(()=>validateAcceptanceDocument(missingPositive),/P09/);
 const badResponse={model:"nvidia/nemotron-3-ultra-550b-a55b:free",usage:{cost:0},choices:[{finish_reason:"stop",message:{content:JSON.stringify({markdown:badA05})}}]};
 assert.throws(()=>parseNativeDocument(badResponse,"ACCEPTANCE.md",{evaluationProvider:"kilo"}),/A05/);
});
