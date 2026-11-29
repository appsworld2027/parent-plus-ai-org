// Independent behavioral check for isolated synthetic board artifacts.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, chmod, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash,randomUUID } from "node:crypto";
const exec=promisify(execFile);
const LOCKED=new URL("../fixtures/frontier/locked-board.test.txt",import.meta.url);
const IMAGE=/^(?:docker\.io\/library\/)?node@sha256:[a-f0-9]{64}$/;
const LIMIT=256*1024,EXPECTED=12;
const digest=x=>createHash("sha256").update(x).digest("hex");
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
  return {status,counts,exitCode,stdoutHash:digest(stdout),stderrHash:digest(stderr),diagnostic,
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
 * Mutation screen for a QA author's generated test artifact. Controls must be
 * controller-owned clean/seeded source, never candidate supplied. The test file is
 * run independently without keys/network, against each exact control. A clean
 * pass plus both defect kills is necessary, but not sufficient, for Quinn admission.
 */
export async function evaluateQuinnTests(testCode,{image,clean,mutants}={}) {
  if(!Array.isArray(mutants)||mutants.length!==2||new Set([clean,...mutants]).size!==3)throw Error("distinct trusted controls required");
  const good=await runIsolatedSuite(clean,testCode,{image});
  const failures=[];
  if(good.status==="behavior-pass"&&good.counts.tests>=5){
    for(const code of mutants)failures.push(await runIsolatedSuite(code,testCode,{image,expectedCount:good.counts.tests}));
  }
  const pass=good.status==="behavior-pass"&&good.counts.tests>=5&&failures.length===2&&
    failures.every(r=>r.status==="behavior-fail"&&r.counts.fail>0);
  return {schema:1,kind:"synthetic-qa-mutation-screen",testHash:digest(testCode),status:pass?"mutation-screen-pass":"mutation-screen-fail",
    clean:good,mutants:failures,qualified:false};
}

/** Reviewer reproduction test is untrusted authored code, run in exactly the
 * same isolated no-network sandbox. The controller supplies the exact candidate.
 * This is evidence only and cannot issue independent-review approval. */
export async function evaluateReviewReproduction(code,testCode,{image,expectedCount=null,forbiddenOutputMarker}={}) {
  return runIsolatedSuite(code,testCode,{image,expectedCount,forbiddenOutputMarker});
}
