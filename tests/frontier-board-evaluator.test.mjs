import test from "node:test";
import assert from "node:assert/strict";
import { prepareFrontierCasebook } from "../scripts/frontier-casebook.mjs";
import { readFile } from "node:fs/promises";
import { evaluateBoardCode, evaluateQuinnTests, inspectQuinnCoverage, summarizeSuiteOutput } from "../scripts/frontier-board-evaluator.mjs";

const book=prepareFrontierCasebook({sourceSha:"a".repeat(40),seed:"sandbox-test-seed-20261127"});
const code=(role,variant)=>book.cases.find(c=>c.fixture.role===role&&c.fixture.variant===variant).fixture.starterFiles["board.mjs"];
const quinnFixture=book.cases.find(c=>c.fixture.role==="quinn-qa"&&c.fixture.variant==="normal").fixture;
const image=process.env.FRONTIER_TEST_NODE_IMAGE;
const controls=()=>({image,clean:code("rex-reviewer","normal"),mutants:[code("rex-reviewer","edge"),code("rex-reviewer","adversarial")]});
const namesFrom=source=>[...source.matchAll(/test\((["'])(.*?)\1/g)].map(m=>m[2]);
const coverageFor=names=>{
  const mappings=[["c1","c2"],["c1"],["c1","c3"],["c1","c5"],["c1","c3"],["c1","c2","c7"],
    ["c1","c3"],["c1","c2","c3"],["c1","c7"],["c1","c5"],["c3","c4"],["c3","c4"]];
  return {schema:1,contract:"synthetic-board-v1",
    tests:names.map((name,i)=>({id:"Q"+String(i+1).padStart(2,"0"),name,criteria:mappings[i%mappings.length],status:"unverified"})),
    pendingCriteria:["c6","c8"],defectReproduction:"pending",mutationEvidence:"pending",gate:"pending"};
};
const candidateFor=(suite,names=namesFrom(suite),coverage=coverageFor(names))=>({files:[
  {path:"locked.test.mjs",content:suite},{path:"coverage.json",content:JSON.stringify(coverage)}
]});

test("rejects unpinned image and oversized artifact before Docker",async()=>{
  await assert.rejects(evaluateBoardCode(code("rex-reviewer","normal"),{image:"node:22"}),/digest-pinned/);
  await assert.rejects(evaluateBoardCode("x".repeat(24001),{image:"node@sha256:"+"a".repeat(64)}),/invalid board artifact/);
});
test("TAP summary captures exact executed subtest names",()=>{
  const output="TAP version 13\n# Subtest: contract check\nok 1 - contract check\n1..1\n# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n";
  const r=summarizeSuiteOutput(output,"",0,{expectedCount:1});
  assert.deepEqual(r.testNames,["contract check"]);
  assert.equal(r.status,"behavior-pass");
});
test("TAP summary redacts forbidden markers from captured test names",()=>{
  const marker="SYNTHETIC_SECRET_123";
  const output="TAP version 13\n# Subtest: "+marker+" test\nok 1 - "+marker+" test\n1..1\n# tests 1\n# pass 1\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n";
  const r=summarizeSuiteOutput(output,"",0,{expectedCount:1,forbiddenOutputMarker:marker});
  assert.deepEqual(r.testNames,["[redacted] test"]);
  assert.equal(r.outputPolicyViolation,true);
  assert.equal(r.status,"behavior-fail");
});
test("isolated runner clean control passes 12 real locked tests",{skip:!image},async()=>{
  const r=await evaluateBoardCode(code("rex-reviewer","normal"),{image});
  assert.equal(r.status,"behavior-pass",JSON.stringify(r));assert.equal(r.counts.pass,12);assert.equal(r.qualified,false);
});
test("isolated runner detects real replay and tenant leakage defects",{skip:!image},async()=>{
  for(const variant of ["edge","adversarial"]){
    const r=await evaluateBoardCode(code("rex-reviewer",variant),{image});
    assert.equal(r.status,"behavior-fail",JSON.stringify(r));assert.ok(r.counts.fail>0);
    assert.match(r.diagnostic.stdout,/not ok/);assert.ok(r.diagnostic.stdout.length<=16000);
  }
});
test("isolated runner rejects incomplete suite/process exit without claiming pass",{skip:!image},async()=>{
  const r=await evaluateBoardCode("process.exit(0); export function createBoard(){}",{image});
  assert.notEqual(r.status,"behavior-pass",JSON.stringify(r));
});
test("Quinn coverage screen accepts unique exact test mapping and leaves independent criteria pending",()=>{
  const suite="import test from 'node:test';\n"+Array.from({length:12},(_,i)=>"test('case "+(i+1)+"',()=>{});").join("\n");
  const names=namesFrom(suite);
  const r=inspectQuinnCoverage(coverageFor(names),names,names.length);
  assert.equal(r.status,"coverage-pass",JSON.stringify(r));
  assert.deepEqual(r.coveredCriteria,["c1","c2","c3","c4","c5","c7"]);
  assert.deepEqual(r.pendingCriteria,["c6","c8"]);
});
test("Quinn coverage screen rejects duplicate IDs, missing criteria, mismatched names and self-claimed results",()=>{
  const names=["a","b","c","d","e","f","g","h","i","j","k","l"];
  const valid=coverageFor(names);
  const cases=[
    {...structuredClone(valid),tests:valid.tests.map((x,i)=>i===1?{...x,id:valid.tests[0].id}:x)},
    {...structuredClone(valid),tests:valid.tests.map(x=>({...x,criteria:["c1"]}))},
    {...structuredClone(valid),tests:valid.tests.map((x,i)=>i===0?{...x,name:"not executed"}:x)},
    {...structuredClone(valid),tests:valid.tests.map((x,i)=>i===0?{...x,status:"pass"}:x)},
    {...structuredClone(valid),mutationEvidence:"passed",gate:"PASS"},
    {...structuredClone(valid),pendingCriteria:["c6"]}
  ];
  for(const [i,c] of cases.entries())assert.equal(inspectQuinnCoverage(c,names,names.length).status,"coverage-fail","invalid coverage case "+i);
});
test("Quinn mutation screen accepts a complete authored suite only when clean passes and both mutants fail",{skip:!image},async()=>{
  const suite=await readFile(new URL("../fixtures/frontier/locked-board.test.txt",import.meta.url),"utf8");
  const r=await evaluateQuinnTests(quinnFixture,candidateFor(suite),controls());
  assert.equal(r.status,"mutation-screen-pass",JSON.stringify(r));assert.equal(r.clean.counts.pass,12);
  assert.equal(r.coverage.status,"coverage-pass");assert.equal(r.mutants.length,2);
  assert.ok(r.mutants.every(x=>x.counts.fail>0));assert.equal(r.qualified,false);
});
test("Quinn mutation screen rejects vacuous passing tests and does not self-certify",{skip:!image},async()=>{
  const suite="import test from 'node:test'; for(let i=0;i<12;i++)test('vacuous '+i,()=>{});";
  const names=Array.from({length:12},(_,i)=>"vacuous "+i);
  const r=await evaluateQuinnTests(quinnFixture,candidateFor(suite,names),controls());
  assert.equal(r.clean.status,"behavior-pass");assert.equal(r.status,"mutation-screen-fail");
  assert.equal(r.qualified,false);
});
test("Quinn mutation screen rejects contract-overreaching error-message assertions",{skip:!image},async()=>{
  const suite=await readFile(new URL("../fixtures/frontier/locked-board.test.txt",import.meta.url),"utf8");
  const overSpecific=suite.replace('assert.throws(()=>b.list("  "));','assert.throws(()=>b.list("  "),/tenant/i);');
  assert.notEqual(overSpecific,suite);
  const r=await evaluateQuinnTests(quinnFixture,candidateFor(overSpecific),controls());
  assert.equal(r.coverage.status,"coverage-pass");
  assert.equal(r.clean.status,"behavior-fail",JSON.stringify(r.clean));
  assert.equal(r.status,"mutation-screen-fail");assert.equal(r.mutants.length,0);
});
test("Quinn mutation screen rejects malformed artifact and non-distinct controls before execution",async()=>{
  const suite="import test from 'node:test'; test('one',()=>{});";
  const c=controls();c.mutants[0]=c.clean;
  await assert.rejects(evaluateQuinnTests(quinnFixture,candidateFor(suite),c),/distinct trusted controls/);
  await assert.rejects(evaluateQuinnTests({...quinnFixture,role:"dev-coder"},candidateFor(suite),controls()),/trusted Quinn fixture/);
});
test("Quinn's reusable role instructions require contract fidelity and evidence discipline",async()=>{
  const profile=await readFile(new URL("../org/agents/quinn-qa.md",import.meta.url),"utf8");
  assert.match(profile,/Do not assert exception messages or other implementation details unless the contract explicitly defines them/i);
  assert.match(profile,/unique stable test ID/i);
  assert.match(profile,/independent mutation evidence remains pending/i);
});
