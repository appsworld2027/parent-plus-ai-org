import test from "node:test";
import assert from "node:assert/strict";
import { classifyWorkerResult } from "../scripts/classify-worker-result.mjs";
const success = JSON.stringify({type:"result",subtype:"success",is_error:false,result:"**Understanding:** I will deliver the contract.",num_turns:1});
const use = JSON.stringify({type:"assistant",message:{content:[{type:"tool_use",name:"Bash",input:{command:"gh issue view 170"}}]}});
test("standard acknowledgment without tools is incomplete, readonly reporting remains valid", () => {
  assert.deepEqual(classifyWorkerResult({processCode:0,jsonl:success,toolMode:"standard"}),{exitCode:1,kind:"incomplete",failureReason:"tool-use-missing",failureSource:"result"});
  assert.deepEqual(classifyWorkerResult({processCode:0,jsonl:success,toolMode:"readonly"}),{exitCode:0,kind:"completed"});
});
test("standard tool execution still requires stage verification outside the transport classifier", () => {
  assert.equal(classifyWorkerResult({processCode:0,jsonl:use+"\n"+success,toolMode:"standard"}).kind,"completed");
});
import { verifyDiscoveryOutput, renderVerifiedReport } from "../scripts/verify-discovery-output.mjs";
const bot = {login:"github-actions[bot]",type:"Bot"};
const marker = "<!-- ai-org:contract-candidate f010-quality-drift -->";
const report = {id:12,user:bot,body:"Acceptance criteria and product decision summary.\n"+marker};
const head="a".repeat(40);
const files={"SUMMARY.md":"Summary","ACCEPTANCE.md":"Acceptance criteria","PRODUCT_THINKING.md":"Decision options"};
const resolveContract=()=>({head,files});
const check=(overrides={})=>verifyDiscoveryOutput({before:[],after:[report],expectedSlug:"f010-quality-drift",baseline:{slug:"f010-quality-drift",head:null,files:{}},resolveContract,isAncestor:()=>true,...overrides});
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
test("discovery requires the assigned stable slug before invocation",()=>{
  assert.equal(check({expectedSlug:""}).ok,false);
  assert.equal(check({after:[{...report,body:"summary\n<!-- ai-org:contract-candidate ../../main -->"}],expectedSlug:""}).ok,false);
});
test("a fresh candidate must change the exact contract branch and substantive documents",()=>{
  assert.equal(check({baseline:undefined}).ok,false);
  assert.equal(check({baseline:{slug:"wrong-feature",head:null,files:{}}}).ok,false);
  const existing={slug:"f010-quality-drift",head,files};
  assert.equal(check({baseline:existing}).ok,false,"fresh comment cannot reuse old head");
  const newHead="b".repeat(40);
  assert.equal(check({baseline:existing,resolveContract:()=>({head:newHead,files})}).ok,false,"unrelated commit cannot satisfy discovery");
  const revised={head:newHead,files:{...files,"ACCEPTANCE.md":"Acceptance criteria revised"}};
  assert.equal(check({baseline:existing,resolveContract:()=>revised,isAncestor:()=>false}).ok,false,"rewritten branch is not an advance");
  assert.equal(check({baseline:existing,resolveContract:()=>revised}).ok,true);
  assert.equal(check({baseline:existing,resolveContract:()=>({head:newHead,files:{...files,"ACCEPTANCE.md":" Acceptance   criteria "}})}).ok,false,"whitespace alone is not substantive");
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
import { resolveRemoteContract, snapshotRemoteContract, isRemoteAncestor } from "../scripts/verify-discovery-output.mjs";
for (const docsFolder of ["docs/product", "docs/contracts"]) test("integration: checks the actual remote Git head at "+docsFolder+" and not local working tree",()=>{
  const root=mkdtempSync(join(tmpdir(),"ai-org-discovery-proof-"));
  try {
    const remote=join(root,"remote.git"), work=join(root,"work");
    const git=(cwd,...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
    git(root,"init","--bare",remote); mkdirSync(work); git(work,"init","-b","main");
    git(work,"remote","add","origin",remote);
    mkdirSync(join(work,".ai-org"),{recursive:true});
    writeFileSync(join(work,".ai-org/manifest.json"),JSON.stringify({product:{docsFolder}}));
    const docDir=join(work,docsFolder,"f010-quality-drift"); mkdirSync(docDir,{recursive:true});
    for (const [file,content] of Object.entries(files)) writeFileSync(join(docDir,file),content);
    git(work,"add","."); git(work,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-m","contract");
    const actualHead=git(work,"rev-parse","HEAD");
    const absent=snapshotRemoteContract("f010-quality-drift",work);
    assert.deepEqual(absent,{slug:"f010-quality-drift",docsFolder,head:null,files:{}});
    git(work,"push","origin","HEAD:refs/heads/ai/contract-f010-quality-drift");
    writeFileSync(join(docDir,"ACCEPTANCE.md"),"local uncommitted change");
    const actual=resolveRemoteContract("f010-quality-drift",work);
    assert.deepEqual(actual,{head:actualHead,files});
    const existing=snapshotRemoteContract("f010-quality-drift",work);
    assert.deepEqual(existing,{slug:"f010-quality-drift",docsFolder,head:actualHead,files});
    const verify=baseline=>check({baseline,resolveContract:slug=>resolveRemoteContract(slug,work),
      isAncestor:(before,after)=>isRemoteAncestor(before,after,work)});
    assert.equal(verify(absent).ok,true);
    assert.equal(verify(existing).ok,false,"exact old remote head cannot be reused");
    writeFileSync(join(work,"unrelated.md"),"unrelated change");
    git(work,"add","unrelated.md");
    git(work,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-m","unrelated");
    git(work,"push","origin","HEAD:refs/heads/ai/contract-f010-quality-drift");
    assert.equal(verify(existing).ok,false,"advanced head alone is insufficient");
    git(work,"add",join(docDir,"ACCEPTANCE.md"));
    git(work,"-c","user.name=Fixture","-c","user.email=fixture@example.invalid","commit","-m","new contract");
    git(work,"push","origin","HEAD:refs/heads/ai/contract-f010-quality-drift");
    assert.equal(verify(existing).ok,true,"actual substantive contract advance verifies");
    assert.throws(()=>resolveRemoteContract("missing-feature",work));
    git(work,"remote","set-url","origin",join(root,"unavailable.git"));
    assert.throws(()=>snapshotRemoteContract("missing-feature",work),"connection failure cannot count as branch absence");
  } finally {rmSync(root,{recursive:true,force:true});}
});
test("worker verifies and publishes discovery output before recording completion",()=>{
  const worker=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
  const before=worker.indexOf("discovery-comments-before.json");
  const branchBaseline=worker.indexOf("discovery-contract-before.json");
  const invoke=worker.indexOf('exec claude "$@"\' _ --bare -p');
  const verify=worker.indexOf("- name: Verify and publish discovery output");
  const complete=worker.indexOf("- name: Record completed attempt");
  assert.ok(before>0 && before<invoke && branchBaseline>0 && branchBaseline<invoke && invoke<verify && verify<complete);
  assert.ok(worker.includes('agent.stderr "$TOOL_MODE")'));
  assert.ok(worker.includes('touch /tmp/agent-logs/incomplete'));
});
