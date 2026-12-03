import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classifyWorkerResult } from "../scripts/classify-worker-result.mjs";
const result = (is_error, text, subtype="success") => JSON.stringify({type:"result",subtype,is_error,result:text});
test("actual structured Groq 413 is blocked even with process exit zero or subtype success", () => {
  const raw = result(true, "API Error: 400 Upstream provider GROQ returned HTTP 413.\nRequest too large for model on input tokens per minute (ITPM): Limit 7000, Requested 7038");
  for(const processCode of [0,1]) assert.deepEqual(classifyWorkerResult({processCode,jsonl:raw}), {exitCode:1,kind:"request-too-large",failureReason:"request-too-large",failureSource:"result"});
});
test("429 is distinguished from permanent oversize; report prose cannot fabricate error", () => {
  for (const message of ["HTTP 429 rate_limit_exceeded", "HTTP 429: input tokens per minute limit exceeded"]) {
    assert.equal(classifyWorkerResult({processCode:1,jsonl:result(true,message)}).kind,"transient-quota");
  }
  assert.equal(classifyWorkerResult({processCode:0,jsonl:result(false,"Consider handling HTTP 413 and rate limits.")}).kind,"completed");
  assert.equal(classifyWorkerResult({processCode:1,jsonl:result(false,"Consider handling HTTP 413.")}).kind,"failed");
});
test("missing or malformed final evidence is never successful", () => {
  for (const [jsonl,reason,source] of [["","missing-final-result","jsonl"],["bad json","malformed-jsonl","jsonl"],[result(true,"unknown error"),"explicit-error-unclassified","result"],[result(false,"not done","error"),"unexpected-final-state","result"]]) {
    assert.deepEqual(classifyWorkerResult({processCode:0,jsonl}), {exitCode:1,kind:"failed",failureReason:reason,failureSource:source});
  }
});
test("worker preserves process failure and hard-limit evidence, no replay after possible writes", () => {
  const worker=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
  for(const needle of ['|| rc=$?', 'classify-worker-result.mjs', 'request-too-large', 'execution-interrupted', 'TOOLS=""; ALLOWED_TOOLS=""','STATE="blocked"']) assert.ok(worker.includes(needle),needle);
});

test("actual CLI output ceiling exhaustion is blocked rather than transient", () => {
  assert.deepEqual(classifyWorkerResult({processCode:1,jsonl:result(true,"API Error: Claude's response exceeded the 512 output token maximum.")}), {exitCode:1,kind:"output-limit",failureReason:"output-limit",failureSource:"result"});
});

test("failure telemetry contains only fixed reason/source enums, never raw text or assumed cause",()=>{
  const raw="private-provider-data-do-not-publish";
  const cases=[
    [{processCode:1,jsonl:result(true,raw)},"failed","explicit-error-unclassified","result"],
    [{processCode:124,jsonl:"incomplete JSON"},"execution-boundary","exit-124","process"],
    [{processCode:137,jsonl:""},"execution-boundary","exit-137","process"],
    [{processCode:1,jsonl:result(true,raw,"error_max_turns")},"execution-boundary","turn-limit","result"],
    [{processCode:1,jsonl:result(false,raw)},"failed","process-nonzero","process"],
    [{processCode:1,jsonl:"",stderr:"HTTP 429 "+raw},"transient-quota","transient-quota","stderr"]
  ];
  for(const [input,kind,failureReason,failureSource] of cases){
    const classified=classifyWorkerResult(input);
    assert.deepEqual(classified,{exitCode:input.processCode,kind,failureReason,failureSource});
    assert.ok(!JSON.stringify(classified).includes(raw));
  }
});


test("workflow preserves scope across execution boundaries and pauses any qualified provider on quota", () => {
  const worker = readFileSync(new URL("../.github/workflows/agent-worker.yml", import.meta.url), "utf8");
  assert.match(worker, /execution-boundary\)\s+touch \/tmp\/agent-logs\/execution-boundary/);
  assert.match(worker, /execution-boundary \]; then\s+MARKER="ai-org:failed"; STATE="blocked"/);
  assert.match(worker, /partition the input and retain all required scope/);
  assert.match(worker, /transient-quota\)[\s\S]+?if \[ "\$TOOL_MODE" = "readonly" \]; then\s+touch \/tmp\/agent-logs\/provider-probe-retryable/);
  assert.doesNotMatch(worker, /(?:groq|nvidia)-probe-retryable|hourly resume workflow will retry/i);
});


test("standard worker preserves structured pause receipts instead of misclassifying them as missing JSONL", () => {
  const worker = readFileSync(new URL("../.github/workflows/agent-worker.yml", import.meta.url), "utf8");
  const broker = readFileSync(new URL("../scripts/execution-broker.mjs", import.meta.url), "utf8");
  const standard = readFileSync(new URL("../scripts/standard-worker.mjs", import.meta.url), "utf8");
  assert.match(worker, /\.payload\.runId == \$run/);
  assert.match(worker, /\.payload\.sourceSha == \$sha/);
  assert.match(worker, /\.payload\.status == \$kind/);
  assert.match(worker, /paused\)\s+pause_reason=/);
  assert.match(worker, /\.payload\.toolAudit\.writes/);
  assert.match(worker, /MARKER="ai-org:paused"/);
  assert.match(worker, /unverified-execution-receipt/);
  assert.match(worker, /requireSignature: true/);
  assert.match(worker, /\.payload\.attempt == \$attempt/);
  assert.match(worker, /\.payload\.stage == \$stage/);
  assert.match(broker, /pauseReason = "token-budget"/);
  assert.match(standard, /workerResult\.pauseReason = result\.pauseReason/);
  assert.match(standard, /Execution paused before completion/);
});
