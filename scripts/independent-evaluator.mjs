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
} = {}) {
  const verified = verifyExecutionReceipt(executionReceipt, {
    signingKey,
    requireSignature: requireExecutionSignature,
  });
  if (!verified.ok) {
    return { ok: false, reason: `Execution receipt verification failed: ${verified.reason}` };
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

export function admitQualificationCase(
  admissionPath,
  { caseId, fixture, executionReceipt, evaluationReceipt, signingKey = "", requireSignature = false } = {}
) {
  const execCheck = verifyExecutionReceipt(executionReceipt, { signingKey, requireSignature });
  if (!execCheck.ok) throw new Error(`Cannot admit case ${caseId}: ${execCheck.reason}`);
  const evalCheck = verifyEvaluationReceipt(evaluationReceipt, {
    executionReceipt,
    signingKey,
    requireSignature,
    strictIndependence: true,
  });
  if (!evalCheck.ok) throw new Error(`Cannot admit case ${caseId}: ${evalCheck.reason}`);
  if (evaluationReceipt.payload.verdict !== "pass" || evaluationReceipt.payload.score < 90) {
    throw new Error(`Case ${caseId} did not pass independent evaluation with score >= 90`);
  }

  const ledger = JSON.parse(readFileSync(admissionPath, "utf8"));
  const target = (ledger.cases || []).find((c) => c.id === caseId && (!fixture || c.fixture === fixture));
  if (!target) throw new Error(`Unknown qualification case ${caseId}`);

  target.state = "admitted";
  target.score = evaluationReceipt.payload.score;
  target.provider = executionReceipt.payload.model.provider;
  target.model = executionReceipt.payload.model.observedModel;
  target.evaluatorModel = evaluationReceipt.payload.evaluator.model;
  target.executionReceiptHash = executionReceipt.receiptHash;
  target.evaluationReceiptHash = evaluationReceipt.receiptHash;
  target.admittedAt = new Date().toISOString();

  ledger.trustedAdmissionImplemented = true;
  ledger.mode = "verified-execution-and-independent-evaluation";
  writeFileSync(admissionPath, JSON.stringify(ledger, null, 2) + "\n", "utf8");
  return ledger;
}
