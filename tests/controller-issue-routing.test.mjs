import {test} from "node:test";
import assert from "node:assert/strict";
import { createRoutedIssue, findBuildIssues } from "../scripts/loop.mjs";
const request={repository:"fixture/synthetic",title:"Synthetic issue",body:"Fictional instruction",route:"ai:discovery"};
const receipt={number:42,state:"open",title:request.title,body:request.body,repository_url:"https://api.github.com/repos/fixture/synthetic",html_url:"https://github.com/fixture/synthetic/issues/42",labels:[{name:"ai:discovery"}]};
test("routing label and payload are sent once; wake only after full exact receipt",()=>{
 const events=[];
 const result=createRoutedIssue({...request,post:x=>{events.push(["POST",x]);return receipt},wakeWorker:n=>events.push(["wake",n])});
 assert.equal(result,"42");assert.deepEqual(events,[["POST",request],["wake","42"]]);
});
for(const [name,change] of [
 ["missing label",{labels:[]}],["wrong routing label",{labels:[{name:"ai:build"}]}],
 ["wrong repository",{repository_url:"https://api.github.com/repos/other/synthetic"}],
 ["wrong issue URL",{html_url:"https://github.com/fixture/synthetic/issues/43"}],
 ["not an issue",{pull_request:{url:"x"}}],["closed",{state:"closed"}],
 ["wrong title",{title:"other"}],["wrong body",{body:"other"}],["invalid number",{number:0}]
])test(name+" leaves wake blocked and never retries",()=>{
 let posts=0,wakes=0;
 assert.throws(()=>createRoutedIssue({...request,post:()=>{posts++;return {...receipt,...change}},wakeWorker:()=>wakes++}),/not fully confirmed/);
 assert.equal(posts,1);assert.equal(wakes,0);
});
test("uncertain POST throws without wake or a second POST",()=>{
 let posts=0,wakes=0;
 assert.throws(()=>createRoutedIssue({...request,post:()=>{posts++;throw Error("timeout")},wakeWorker:()=>wakes++}),/timeout/);
 assert.equal(posts,1);assert.equal(wakes,0);
});
test("invalid route never POSTs",()=>{
 assert.throws(()=>createRoutedIssue({...request,route:"other",post:()=>assert.fail("POST"),wakeWorker:()=>assert.fail("wake")}),/Invalid issue routing/);
});

test("controller replays recognize an existing build issue even before a PR receipt is posted", () => {
  const issue = { number: 42, user: { login: "github-actions[bot]", type: "Bot" },
    body: "<!-- ai-org:build-for 7 -->\nOwner: Dev" };
  assert.deepEqual(findBuildIssues([
    issue,
    { ...issue, number: 45, state: "closed" },
    { ...issue, number: 46, user: { login: "external" } },
    { ...issue, number: 47, pull_request: {} },
    { ...issue, number: 48, body: "<!-- ai-org:build-for 70 -->" },
    { ...issue, number: 49, body: "quoted\n<!-- ai-org:build-for 7 -->" },
  ], 7), [42, 45]);
});

test("controller uses paginated REST inventories and never duplicates old discovery after more than 300 items", async t => {
  const {mkdtempSync, mkdirSync, writeFileSync, rmSync, chmodSync} = await import("node:fs");
  const {tmpdir} = await import("node:os");
  const {join} = await import("node:path");
  const {fileURLToPath} = await import("node:url");
  const {spawnSync} = await import("node:child_process");
  const root = mkdtempSync(join(tmpdir(),"ai-org-pagination-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  mkdirSync(join(root,"docs/product"),{recursive:true});
  writeFileSync(join(root,"docs/product/BACKLOG.md"), "- [ ] old-feature — Already discovered\n- [ ] new-feature — New discovery\n");
  const gh = join(root,"gh");
  writeFileSync(gh,`#!/usr/bin/env node
const args=process.argv.slice(2);
if (args[0] !== "api" || !args.includes("--paginate")) { console.error("unpaginated or wrong API"); process.exit(2); }
const endpoint=args[2];
if (endpoint.includes("/issues?state=all")) {
 if (process.env.PAGE_ERROR==="yes") { console.error("second page failed"); process.exit(2); }
 for(let n=1;n<=350;n++) console.log(JSON.stringify({number:n,state:"closed",title:"unrelated issue "+n,labels:[]}));
 console.log(JSON.stringify({number:351,state:"closed",title:"Discovery: Prior feature [old-feature]",labels:[]}));
 if(process.env.DUPLICATE==="yes") console.log(JSON.stringify({number:351,state:"closed",title:"Discovery: Duplicate [old-feature]",labels:[]}));
 if(process.env.MALFORMED==="yes") console.log(JSON.stringify({number:353,state:"open",title:"Possibly active issue",labels:[{}]}));
} else if (endpoint.includes("/pulls?state=open")) {
 if(process.env.ACTIVE_CONFLICT==="yes") console.log(JSON.stringify({number:352,state:"open",title:"Active build",head:{ref:"ai/build-conflict",sha:"a".repeat(40)},base:{ref:"ai/contract-conflict"},labels:[{name:"ai:build"}]}));
} else { console.error("unexpected endpoint"); process.exit(2); }
`);
  chmodSync(gh,0o755);
  const controller=fileURLToPath(new URL("../scripts/loop.mjs",import.meta.url));
  const run=(extra={})=>spawnSync(process.execPath,[controller,"next","--repo","fixture/synthetic","--dry-run"],{
    cwd:root,encoding:"utf8",env:{...process.env,PATH:root+":"+process.env.PATH,...extra}
  });
  const result=run();
  assert.equal(result.status,0,result.stderr);
  assert.match(result.stdout,/open issue "Discovery: New discovery \[new-feature\]"/);
  assert.doesNotMatch(result.stdout,/old-feature/);
  for(const extra of [{PAGE_ERROR:"yes"},{DUPLICATE:"yes"},{MALFORMED:"yes"}]){
    const failure=run(extra);
    assert.notEqual(failure.status,0);
    assert.doesNotMatch(failure.stdout,/open issue/);
  }
  const active=run({ACTIVE_CONFLICT:"yes"});
  assert.equal(active.status,0,active.stderr);
  assert.doesNotMatch(active.stdout,/open issue/);
});

test("controller normalizes PR rows without masking ambiguous inventory", async () => {
  const {issueInventory,pullInventory}=await import("../scripts/loop.mjs");
  const row={number:7,state:"open",title:"Fixture",labels:[],head:{ref:"ai/contract-a",sha:"a".repeat(40)},base:{ref:"main"},html_url:"https://example.invalid/pr"};
  assert.equal(pullInventory([row])[0].headRefName,"ai/contract-a");
  assert.equal(pullInventory([row])[0].headRefOid,"a".repeat(40));
  assert.deepEqual(issueInventory([{number:3,pull_request:{}},{number:4,state:"closed",title:"Issue",labels:[]}]).map(x=>x.number),[4]);
  assert.throws(()=>issueInventory([{number:3},{number:3}]),/duplicate inventory/);
  assert.throws(()=>pullInventory([{...row,head:null}]),/Incomplete pull inventory/);
  assert.throws(()=>pullInventory([{...row,labels:[{}]}]),/Incomplete pull inventory/);
  assert.throws(()=>issueInventory([{number:3,state:"open",title:"Issue",labels:[{name:""}]}]),/Incomplete issue inventory/);
});
