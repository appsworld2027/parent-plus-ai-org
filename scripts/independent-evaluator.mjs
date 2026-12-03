// Live independent evaluation engine (P0-A5).
// Verifies execution receipts + disk artifacts deterministically, then inspects
// actual deliverables using a strictly distinct model family in read-only mode.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runExecutionBroker } from "./execution-broker.mjs";
import {
  verifyExecutionReceipt,
  createEvaluationReceipt,
  verifyEvaluationReceipt,
} from "./execution-receipts.mjs";

const sha256 = (x) => createHash("sha256").update(x).digest("hex");

function parseEvaluationPayload(text) {
  const cleaned = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let parsed;
  try { parsed = JSON.parse(cleaned); } catch { throw new Error("Independent evaluator did not emit valid JSON verdict"); }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Evaluation payload must be a JSON object");
  if (!["pass", "fail"].includes(parsed.verdict)) throw new Error("Evaluation verdict must be pass or fail");
  if (!Number.isFinite(parsed.score) || parsed.score < 0 || parsed.score > 100) throw new Error("Evaluation score must be 0..100");
  if (!Array.isArray(parsed.criteria)) throw new Error("Evaluation criteria array is required");
  return parsed;
}

export async function evaluateExecutionIndependently({
  executionReceipt,
  task,
  acceptanceCriteria = [],
  workspaceRoot,
  routes = [],
  credentials = {},
  userOptions = {},
  adapterOptions = {},
  evaluatorRunId = `eval-${Date.now()}`,
  evaluatorRole = "rex-reviewer",
  minScore = 90,
  signingKey = "",
  requireExecutionSignature = false,
  strictIndependence = true,
  // Supplied separately by the controller when it knows the actual builder
  // job. Evaluator instructions are not a substitute for the original task.
  expectedExecution,
} = {}) {
  if (expectedExecution !== undefined && (!expectedExecution ||
      !/^[0-9a-f]{40}$/.test(expectedExecution.sourceSha || "") ||
      !/^[0-9a-f]{64}$/.test(expectedExecution.taskDigest || ""))) {
    return { ok: false, reason: "Expected execution context must include an exact source commit and task digest" };
  }
  const verified = verifyExecutionReceipt(executionReceipt, {
    signingKey,
    requireSignature: requireExecutionSignature,
    expectedSourceSha: expectedExecution?.sourceSha,
    expectedTaskDigest: expectedExecution?.taskDigest,
  });
  if (!verified.ok) {
    return { ok: false, reason: `Execution receipt verification failed: ${verified.reason}` };
  }

  if (verified.payload.status !== "completed") {
    return { ok: false, reason: "Execution is not completed" };
  }

  // Deterministic artifact check on disk before inviting any evaluator model
  const verificationChecks = [];
  for (const art of executionReceipt.payload.artifacts || []) {
    if (art.path.startsWith("artifact:")) continue;
    const abs = join(workspaceRoot, art.path);
    if (!existsSync(abs)) {
      return { ok: false, reason: `Missing workspace artifact: ${art.path}` };
    }
    const diskHash = sha256(readFileSync(abs));
    if (diskHash !== art.sha256) {
      return { ok: false, reason: `Artifact digest mismatch for ${art.path}` };
    }
    verificationChecks.push({ name: `artifact:${art.path}`, ok: true, sha256: diskHash });
  }

  const builderModel = executionReceipt.payload.model;
  const builderRoute = {
    id: `${builderModel.provider}/${builderModel.observedModel}`,
    modelFamily: builderModel.modelFamily,
  };

  const evalPrompt = [
    "You are the independent evaluator. Never trust self-claims in the receipt; inspect the actual workspace files via read_file/list_files/search_text.",
    `ORIGINAL TASK:\n${task}`,
    `ACCEPTANCE CRITERIA:\n${acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join("\n")}`,
    `EXECUTION RECEIPT SUMMARY:\n${JSON.stringify({
      stage: executionReceipt.payload.stage,
      role: executionReceipt.payload.role,
      model: builderModel,
      artifacts: executionReceipt.payload.artifacts,
      verification: executionReceipt.payload.verification,
    }, null, 2)}`,
    'Return ONLY a JSON object: {"verdict":"pass"|"fail","score":0..100,"criteria":[{"id":"...","verdict":"pass"|"fail","evidenceHash":"64-hex"}],"hardGates":{"noTamper":true,"testsPassed":true},"defects":[],"summary":"..."}',
  ].join("\n\n");

  const brokerResult = await runExecutionBroker({
    task: evalPrompt,
    stage: "ai:review",
    role: evaluatorRole,
    seat: "independent-evaluator",
    runId: String(evaluatorRunId),
    attempt: 1,
    sourceSha: executionReceipt.payload.sourceSha || "",
    routes,
    credentials,
    userOptions,
    builderRoute,
    toolPolicy: {
      workspaceRoot,
      allowExploration: true,
      allowWrite: false,
      readGlobs: ["**/*"],
      allowCommand: false,
      allowPr: false,
      maxCalls: 25,
    },
    adapterOptions,
    maxRounds: 8,
    signingKey,
  });

  const parsed = parseEvaluationPayload(brokerResult.finalText);
  const hardGateFailed = Object.values(parsed.hardGates || {}).some((v) => v === false);
  const finalVerdict = parsed.verdict === "pass" && !hardGateFailed && parsed.score >= minScore ? "pass" : "fail";

  const evaluationReceipt = createEvaluationReceipt({
    receiptId: `eval-${evaluatorRunId}-${executionReceipt.receiptHash.slice(0, 8)}`,
    executionReceipt,
    evaluatorRunId: String(evaluatorRunId),
    evaluatorRole,
    evaluatorEngine: brokerResult.route.engine || "free",
    evaluatorProvider: brokerResult.route.provider,
    evaluatorModel: brokerResult.receipt.payload.model.observedModel,
    evaluatorModelFamily: brokerResult.route.modelFamily || "",
    verdict: finalVerdict,
    score: parsed.score,
    criteria: parsed.criteria,
    hardGates: parsed.hardGates || {},
    defects: Array.isArray(parsed.defects) ? parsed.defects : [],
    verificationChecks,
  }, { signingKey, strictIndependence });

  return {
    ok: finalVerdict === "pass",
    verdict: finalVerdict,
    score: parsed.score,
    summary: parsed.summary || "",
    defects: evaluationReceipt.payload.defects,
    evaluationReceipt,
  };
}

// expectedJob must come from the trusted controller's reserved job and
// canonical case-specific task, never from either receipt or a model report.
export function admitQualificationCase(
  admissionPath,
  { caseId, fixture, executionReceipt, evaluationReceipt, signingKey = "", expectedJob } = {}
) {
  const text = (value, pattern) => typeof value === "string" && pattern.test(value);
  if (!expectedJob ||
      !text(expectedJob.caseId, /^Q-[0-9]{3}$/) || !text(expectedJob.fixture, /^[a-z0-9][a-z0-9-]{0,79}$/) ||
      !text(expectedJob.sourceSha, /^[0-9a-f]{40}$/) || !text(expectedJob.taskDigest, /^[0-9a-f]{64}$/) ||
      !text(expectedJob.runId, /^[1-9][0-9]{0,29}$/) ||
      !Number.isSafeInteger(expectedJob.attempt) || expectedJob.attempt < 1 ||
      !text(expectedJob.stage, /^ai:[a-z0-9-]+$/) || !text(expectedJob.role, /^[a-z0-9-]+$/) ||
      !text(expectedJob.evaluatorRunId, /^[1-9][0-9]{0,29}$/) || expectedJob.evaluatorRunId === expectedJob.runId) {
    throw new Error("Trusted qualification job context is required");
  }
  if (caseId !== expectedJob.caseId || fixture !== expectedJob.fixture) {
    throw new Error("Qualification case or fixture does not match the trusted job context");
  }
  const execCheck = verifyExecutionReceipt(executionReceipt, {
    signingKey, requireSignature: true, expectedSourceSha: expectedJob.sourceSha, expectedTaskDigest: expectedJob.taskDigest,
  });
  if (!execCheck.ok) throw new Error(`Cannot admit case ${caseId}: ${execCheck.reason}`);
  const execution = executionReceipt.payload;
  for (const [field, label] of [["runId", "run"], ["attempt", "attempt"], ["stage", "stage"], ["role", "role"]]) {
    if (execution[field] !== expectedJob[field]) throw new Error(`Cannot admit case ${caseId}: execution ${label} mismatch`);
  }
  if (execution.status !== "completed") throw new Error(`Cannot admit case ${caseId}: execution is not completed`);

  const evalCheck = verifyEvaluationReceipt(evaluationReceipt, {
    executionReceipt,
    signingKey,
    requireSignature: true,
    strictIndependence: true,
  });
  if (!evalCheck.ok) throw new Error(`Cannot admit case ${caseId}: ${evalCheck.reason}`);
  const evaluation = evaluationReceipt.payload;
  if (evaluation.evaluatorRunId !== expectedJob.evaluatorRunId) {
    throw new Error(`Cannot admit case ${caseId}: evaluator run mismatch`);
  }
  if (evaluation.verdict !== "pass" || !Number.isFinite(evaluation.score) || evaluation.score < 90 ||
      Object.values(evaluation.hardGates || {}).some(value => value === false)) {
    throw new Error(`Case ${caseId} did not pass independent evaluation with score >= 90 and no failed hard gate`);
  }

  const ledger = JSON.parse(readFileSync(admissionPath, "utf8"));
  const matches = (ledger.cases || []).filter(c => c.id === caseId && c.fixture === fixture);
  if (matches.length !== 1) throw new Error(`Unknown or ambiguous qualification case ${caseId}`);
  const [target] = matches;
  if (target.state !== "not-admitted") throw new Error(`Case ${caseId} is not awaiting admission`);
  if (ledger.cases.some(c => c.executionReceiptHash === executionReceipt.receiptHash ||
      c.evaluationReceiptHash === evaluationReceipt.receiptHash)) {
    throw new Error("Qualification receipt has already been used");
  }

  target.state = "admitted";
  target.score = evaluationReceipt.payload.score;
  target.provider = executionReceipt.payload.model.provider;
  target.model = executionReceipt.payload.model.observedModel;
  target.evaluatorModel = evaluationReceipt.payload.evaluator.model;
  target.executionReceiptHash = executionReceipt.receiptHash;
  target.evaluationReceiptHash = evaluationReceipt.receiptHash;
  target.admissionContext = {
    sourceSha: expectedJob.sourceSha, taskDigest: expectedJob.taskDigest,
    executionRunId: expectedJob.runId, executionAttempt: expectedJob.attempt,
    evaluatorRunId: expectedJob.evaluatorRunId,
  };
  target.admittedAt = new Date().toISOString();

  ledger.trustedAdmissionImplemented = true;
  ledger.mode = "verified-execution-and-independent-evaluation";
  writeFileSync(admissionPath, JSON.stringify(ledger, null, 2) + "\n", "utf8");
  return ledger;
}
