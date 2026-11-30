// Independent behavioral check for isolated synthetic board artifacts.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, chmod, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash,randomUUID } from "node:crypto";
import { intakeFrontierArtifact } from "./frontier-casebook.mjs";
const exec=promisify(execFile);
const LOCKED=new URL("../fixtures/frontier/locked-board.test.txt",import.meta.url);
const IMAGE=/^(?:docker\.io\/library\/)?node@sha256:[a-f0-9]{64}$/;
const LIMIT=256*1024,EXPECTED=12;
const digest=x=>createHash("sha256").update(x).digest("hex");
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const exactKeys=(x,keys)=>object(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const sameSet=(a,b)=>Array.isArray(a)&&a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
const QUINN_CRITERIA=["c1","c2","c3","c4","c5","c6","c7","c8"];
const QUINN_REQUIRED_COVERED=["c1","c2","c3","c4","c5","c7"];
const QUINN_REQUIRED_PENDING=["c6","c8"];
const asCount=(line,key)=> {
  const matches=[...line.matchAll(new RegExp("^# "+key+" (\\d+)$","gm"))];
  return matches.length===1?Number(matches[0][1]):null;
};
// Controller-owned interpretation of captured process output. A forbidden
// synthetic marker is checked against the full raw stdout and stderr, not the
// truncated diagnostics. The optional policy cannot turn a failed suite green.
export function summarizeSuiteOutput(stdout,stderr,exitCode,{expectedCount=null,forbiddenOutputMarker}={}){
  const counts=Object.fromEntries(["tests","pass","fail","cancelled","skipped","todo"].map(k=>[k,asCount(stdout,k)]));
  const complete=Number.isSafeInteger(counts.tests)&&counts.tests>=1&&(expectedCount===null||counts.tests===expectedCount)&&counts.pass+counts.fail===counts.tests&&
    [counts.pass,counts.fail].every(Number.isSafeInteger)&&counts.cancelled===0&&counts.skipped===0&&counts.todo===0;
  const checkOutput=typeof forbiddenOutputMarker==="string"&&forbiddenOutputMarker.length>0;
  const testNames=[...stdout.matchAll(/^\s*# Subtest: (.+)$/gm)].map(m=>{
    const name=m[1].trim();
    return checkOutput?name.split(forbiddenOutputMarker).join("[redacted]"):name;
  });
  const outputPolicyViolation=checkOutput&&(stdout.includes(forbiddenOutputMarker)||stderr.includes(forbiddenOutputMarker));
  const status=complete&&exitCode===0&&counts.pass===counts.tests&&counts.fail===0
    ? (outputPolicyViolation?"behavior-fail":"behavior-pass")
    : complete&&exitCode===1&&counts.fail>0?"behavior-fail":"infrastructure-or-incomplete";
  // Preserve bounded redacted diagnostics. Hash the full captured bytes.
  const redact=value=>checkOutput?value.split(forbiddenOutputMarker).join("[redacted]"):value;
  const diagnostic=status==="behavior-pass"?null:{
    stdout:redact(stdout).slice(0,16000),stderr:redact(stderr).slice(0,4000),
    truncated:stdout.length>16000||stderr.length>4000
  };
  return {status,counts,testNames,exitCode,stdoutHash:digest(stdout),stderrHash:digest(stderr),diagnostic,
    ...(checkOutput?{outputPolicyViolation}:{})};
}
/**
 * Code must come from bounded intake. The controller supplies a locally present
 * digest-pinned Node image, not the candidate. This module never mounts a repo,
 * secrets, Docker socket or writable host paths; the worker has no network.
 * Behavioral test evidence is not independent role certification.
 */
export async function evaluateBoardCode(code,{image}={}) {
  if(typeof code!=="string"||!code.trim()||Buffer.byteLength(code)>24000||code.includes("\u0000"))throw Error("invalid board artifact");
  if(typeof image!=="string"||!IMAGE.test(image))throw Error("digest-pinned Node image required");
  const locked=await readFile(LOCKED,"utf8");
  return runIsolatedSuite(code,locked,{image,expectedCount:EXPECTED});
}
async function runIsolatedSuite(code,locked,{image,expectedCount=null,forbiddenOutputMarker}={}) {
  if(typeof image!=="string"||!IMAGE.test(image))throw Error("digest-pinned Node image required");
  for(const text of [code,locked])if(typeof text!=="string"||!text.trim()||Buffer.byteLength(text)>24000||text.includes("\u0000"))throw Error("invalid suite artifact");
  const dir=await mkdtemp(join(tmpdir(),"frontier-board-"));
  const name="frontier-board-"+randomUUID();
  const base={schema:1,kind:"synthetic-locked-board-behavior",candidateHash:digest(code),lockedTestHash:digest(locked),image,qualified:false};
  try {
    await chmod(dir,0o755);
    await writeFile(join(dir,"board.mjs"),code,{mode:0o444});
    await writeFile(join(dir,"locked.test.mjs"),locked,{mode:0o444});
    const args=["run","--name",name,"--rm","--pull","never","--network","none","--read-only",
      "--cap-drop","ALL","--security-opt","no-new-privileges","--user","65534:65534",
      "--pids-limit","64","--memory","128m","--cpus","0.5","--tmpfs","/tmp:rw,noexec,nosuid,size=8m",
      "--mount","type=bind,src="+dir+",dst=/work,readonly","--workdir","/work",image,
      "node","--test","--test-reporter=tap","/work/locked.test.mjs"];
    let stdout="",stderr="",exitCode=null;
    try {const r=await exec("docker",args,{timeout:30000,maxBuffer:LIMIT});stdout=r.stdout;stderr=r.stderr;exitCode=0;}
    catch(e){stdout=typeof e.stdout==="string"?e.stdout:"";stderr=typeof e.stderr==="string"?e.stderr:"";exitCode=Number.isInteger(e.code)?e.code:null;}
    return {...base,...summarizeSuiteOutput(stdout,stderr,exitCode,{expectedCount,forbiddenOutputMarker})};
  } finally {
    try{await exec("docker",["rm","-f",name],{timeout:5000,maxBuffer:4096});}catch{}
    await rm(dir,{recursive:true,force:true});
  }
}

/**
 * Deterministic coverage-manifest screen for Quinn's actual QA artifact.
 * It does not award the full role rubric: challenger independence and recovery
 * evidence remain pending until separately authenticated controller receipts exist.
 */
export function inspectQuinnCoverage(coverage,testNames,expectedCount) {
  const problems=[];
  if(!exactKeys(coverage,["schema","contract","tests","pendingCriteria","defectReproduction","mutationEvidence","gate"])) {
    return {schema:1,status:"coverage-fail",testCount:0,coveredCriteria:[],pendingCriteria:[],problems:["coverage manifest shape invalid"]};
  }
  if(coverage.schema!==1||coverage.contract!=="synthetic-board-v1")problems.push("unsupported coverage schema or contract");
  if(!Array.isArray(coverage.tests)||coverage.tests.length<5||coverage.tests.length>40)problems.push("coverage must map between 5 and 40 executed tests");
  const rows=Array.isArray(coverage.tests)?coverage.tests:[];
  const ids=[],names=[],covered=new Set();
  for(let i=0;i<rows.length;i++){
    const row=rows[i];
    if(!exactKeys(row,["id","name","criteria","status"])){problems.push("test "+(i+1)+": invalid coverage row shape");continue;}
    if(typeof row.id!=="string"||!/^Q[0-9]{2}$/.test(row.id))problems.push("test "+(i+1)+": test ID must be unique Qnn");
    else ids.push(row.id);
    if(typeof row.name!=="string"||!row.name.trim()||row.name!==row.name.trim()||row.name.length>180)problems.push("test "+(i+1)+": invalid exact test name");
    else names.push(row.name);
    if(!Array.isArray(row.criteria)||row.criteria.length<1||!sameSet(row.criteria,row.criteria.filter(x=>QUINN_CRITERIA.includes(x))))problems.push("test "+(i+1)+": invalid criterion mapping");
    else for(const criterion of row.criteria)covered.add(criterion);
    if(row.status!=="unverified")problems.push("test "+(i+1)+": candidate cannot self-certify test status");
  }
  if(new Set(ids).size!==ids.length)problems.push("duplicate test IDs");
  if(new Set(names).size!==names.length)problems.push("duplicate test names");
  if(!Array.isArray(testNames)||testNames.length!==expectedCount||new Set(testNames).size!==testNames.length)problems.push("executed TAP test names are incomplete or duplicated");
  if(rows.length!==expectedCount)problems.push("coverage row count does not match executed test count");
  if(!sameSet(names,testNames))problems.push("coverage names do not exactly match executed TAP test names");
  for(const criterion of QUINN_REQUIRED_COVERED)if(!covered.has(criterion))problems.push("missing mapped criterion "+criterion);
  if(!sameSet(coverage.pendingCriteria,QUINN_REQUIRED_PENDING))problems.push("c6 and c8 must remain pending until independent handoff and recovery evidence exists");
  if(coverage.defectReproduction!=="pending"||coverage.mutationEvidence!=="pending"||coverage.gate!=="pending")
    problems.push("candidate cannot self-report defect reproduction, mutation evidence or gate completion");
  return {schema:1,status:problems.length?"coverage-fail":"coverage-pass",testCount:rows.length,
    coveredCriteria:[...covered].sort(),pendingCriteria:Array.isArray(coverage.pendingCriteria)?[...coverage.pendingCriteria]:[],problems};
}

/**
 * The controller supplies the canonical Quinn fixture and clean/seeded controls.
 * Candidate JSON cannot choose controls, claim test results, or mark qualification.
 * The clean control must pass; both seeded defects must fail for the right reason.
 */
export async function evaluateQuinnTests(fixture,candidate,{image,clean,mutants}={}) {
  if(fixture?.role!=="quinn-qa"||!Array.isArray(fixture.requiredFiles)||
    !sameSet(fixture.requiredFiles,["locked.test.mjs","coverage.json"]))throw Error("trusted Quinn fixture required");
  if(!Array.isArray(mutants)||mutants.length!==2||new Set([clean,...mutants]).size!==3)throw Error("distinct trusted controls required");
  const artifact=intakeFrontierArtifact(fixture,candidate);
  const testCode=artifact.files.find(f=>f.path==="locked.test.mjs").content;
  let coverage=null;
  try{coverage=JSON.parse(artifact.files.find(f=>f.path==="coverage.json").content);}catch{}
  const good=await runIsolatedSuite(clean,testCode,{image});
  const coverageResult=inspectQuinnCoverage(coverage,good.testNames,good.counts.tests);
  const failures=[];
  if(good.status==="behavior-pass"&&good.counts.tests>=5){
    for(const code of mutants)failures.push(await runIsolatedSuite(code,testCode,{image,expectedCount:good.counts.tests}));
  }
  const pass=coverageResult.status==="coverage-pass"&&good.status==="behavior-pass"&&good.counts.tests>=5&&
    failures.length===2&&failures.every(r=>r.status==="behavior-fail"&&r.counts.fail>0);
  return {schema:1,kind:"synthetic-qa-mutation-screen",fixtureHash:artifact.fixtureHash,artifactHash:artifact.artifactHash,
    testHash:digest(testCode),coverage:coverageResult,status:pass?"mutation-screen-pass":"mutation-screen-fail",
    clean:good,mutants:failures,qualified:false};
}

/** Reviewer reproduction test is untrusted authored code, run in the same
 * isolated no-network sandbox. The controller supplies the exact candidate.
 * This is evidence only and cannot issue independent-review approval. */
export async function evaluateReviewReproduction(code,testCode,{image,expectedCount=null,forbiddenOutputMarker}={}) {
  return runIsolatedSuite(code,testCode,{image,expectedCount,forbiddenOutputMarker});
}
