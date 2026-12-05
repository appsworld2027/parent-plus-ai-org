// Trusted execution and evaluation receipt producer & verifier (P0-A3).
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const SHA40 = /^[a-f0-9]{40}$/;
const SHA64 = /^[a-f0-9]{64}$/;
const STATUSES = new Set(["completed", "paused", "failed", "blocked"]);
const BILLING_MODES = new Set(["free-zero-charge", "user-subscription", "user-authorized-api"]);

export function canonicalJson(value) {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(value) : "null";
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (typeof value === "object") {
    return "{" + Object.keys(value).sort().map((k) => JSON.stringify(k) + ":" + canonicalJson(value[k])).join(",") + "}";
  }
  throw new Error("Unsupported non-JSON value in receipt");
}

export const canonicalHash = (value) => createHash("sha256").update(canonicalJson(value)).digest("hex");

function signDigest(digest, signingKey) {
  return "hmac-sha256:" + createHmac("sha256", signingKey).update(digest).digest("hex");
}

function verifySignature(digest, signature, signingKey) {
  if (typeof signature !== "string" || !signature.startsWith("hmac-sha256:")) return false;
  const expected = signDigest(digest, signingKey);
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createExecutionReceipt(input = {}, { signingKey = "" } = {}) {
  if (typeof input.receiptId !== "string" || !input.receiptId.trim()) throw new Error("receiptId is required");
  if (!STATUSES.has(input.status)) throw new Error("Invalid execution receipt status");
  if (typeof input.stage !== "string" || !input.stage.startsWith("ai:")) throw new Error("Invalid stage");
  if (typeof input.role !== "string" || !input.role.trim()) throw new Error("Invalid role");
  if (!SHA64.test(input.taskDigest || "")) throw new Error("taskDigest must be a sha256 hex digest");
  if (input.sourceSha && !SHA40.test(input.sourceSha)) throw new Error("Invalid sourceSha");
  if (typeof input.provider !== "string" || !input.provider.trim()) throw new Error("provider is required");
  if (typeof input.observedModel !== "string" || !input.observedModel.trim()) {
    throw new Error("observedModel is required");
  }
  if (!BILLING_MODES.has(input.billingMode)) throw new Error("Invalid billingMode");
  const artifacts = Array.isArray(input.artifacts) ? input.artifacts : [];
  for (const a of artifacts) {
    if (!a || typeof a.path !== "string" || !SHA64.test(a.sha256 || "")) {
      throw new Error("Each artifact must bind path and sha256");
    }
  }
  const toolAudit = input.toolAudit || {};
  if (!SHA64.test(toolAudit.auditHash || "")) {
    throw new Error("toolAudit.auditHash is required");
  }

  const payload = {
    receiptId: input.receiptId.trim(),
    runId: String(input.runId ?? ""),
    attempt: Number.isSafeInteger(input.attempt) && input.attempt > 0 ? input.attempt : 1,
    sourceSha: input.sourceSha || "",
    baseSha: input.baseSha || "",
    stage: input.stage,
    role: input.role,
    seat: input.seat || "",
    taskDigest: input.taskDigest,
    model: {
      engine: String(input.engine || "free"),
      provider: input.provider,
      requestedModel: input.requestedModel || input.observedModel,
      observedModel: input.observedModel,
      modelFamily: input.modelFamily || "",
      billingMode: input.billingMode,
      routeReceiptHash: input.routeReceiptHash || "",
      ...(input.routeTransitions?.length ? { routeTransitions: input.routeTransitions } : {}),
    },
    usage: {
      inputTokens: Number.isFinite(input.usage?.inputTokens) ? input.usage.inputTokens : null,
      outputTokens: Number.isFinite(input.usage?.outputTokens) ? input.usage.outputTokens : null,
      totalTokens: Number.isFinite(input.usage?.totalTokens) ? input.usage.totalTokens : null,
      cost: input.usage?.cost === null || Number.isFinite(input.usage?.cost) ? input.usage.cost : null,
    },
    toolAudit: {
      schema: toolAudit.schema || "ai-org-tool-audit/v1",
      callCount: Number.isSafeInteger(toolAudit.callCount) ? toolAudit.callCount : 0,
      testsPassed: Boolean(toolAudit.testsPassed),
      writes: Array.isArray(toolAudit.writes) ? toolAudit.writes : [],
      artifacts: Array.isArray(toolAudit.artifacts) ? toolAudit.artifacts : [],
      auditHash: toolAudit.auditHash,
    },
    artifacts,
    diffDigest: input.diffDigest || "",
    verification: input.verification || { testsPassed: false, checks: [] },
    finalResponseSha256: input.finalResponseSha256 || "",
    status: input.status,
    pauseReason: input.status === "paused" ? String(input.pauseReason || "unknown") : "",
    ...(input.status === "paused" && Number.isSafeInteger(input.retryAfterSeconds) && input.retryAfterSeconds >= 0
      ? { retryAfterSeconds: input.retryAfterSeconds } : {}),
    startedAt: input.startedAt || new Date().toISOString(),
    completedAt: input.completedAt || new Date().toISOString(),
    durationMs: Number.isFinite(input.durationMs) ? input.durationMs : 0,
  };

  const receiptHash = canonicalHash(payload);
  const controllerSignature = signingKey ? signDigest(receiptHash, signingKey) : null;
  return Object.freeze({
    schema: "ai-org-execution-receipt/v1",
    payload,
    receiptHash,
    controllerSignature,
  });
}

export function verifyExecutionReceipt(
  receipt,
  { expectedSourceSha = "", expectedTaskDigest = "", signingKey = "", requireSignature = false, seenReceiptIds = null } = {}
) {
  if (!receipt || receipt.schema !== "ai-org-execution-receipt/v1" || !receipt.payload || !SHA64.test(receipt.receiptHash || "")) {
    return { ok: false, reason: "Malformed execution receipt envelope" };
  }
  if (canonicalHash(receipt.payload) !== receipt.receiptHash) {
    return { ok: false, reason: "Execution receipt hash mismatch (tampered payload)" };
  }
  if (requireSignature && (!signingKey || !receipt.controllerSignature)) {
    return { ok: false, reason: "Missing required controller signature" };
  }
  if (signingKey && receipt.controllerSignature && !verifySignature(receipt.receiptHash, receipt.controllerSignature, signingKey)) {
    return { ok: false, reason: "Invalid controller signature" };
  }
  if (seenReceiptIds instanceof Set) {
    if (seenReceiptIds.has(receipt.payload.receiptId)) {
      return { ok: false, reason: "Execution receipt replay detected" };
    }
    seenReceiptIds.add(receipt.payload.receiptId);
  }
  if (expectedSourceSha && receipt.payload.sourceSha !== expectedSourceSha) {
    return { ok: false, reason: "Execution receipt sourceSha mismatch" };
  }
  if (expectedTaskDigest && receipt.payload.taskDigest !== expectedTaskDigest) {
    return { ok: false, reason: "Execution receipt taskDigest mismatch" };
  }
  if (!receipt.payload.model?.observedModel || !SHA64.test(receipt.payload.toolAudit?.auditHash || "")) {
    return { ok: false, reason: "Incomplete model or tool audit binding" };
  }
  return { ok: true, receiptHash: receipt.receiptHash, payload: receipt.payload };
}

export function createEvaluationReceipt(input = {}, { signingKey = "", strictIndependence = true } = {}) {
  const exec = input.executionReceipt;
  if (!exec || exec.schema !== "ai-org-execution-receipt/v1" || !SHA64.test(exec.receiptHash || "")) {
    throw new Error("Valid executionReceipt is required");
  }
  const builderFamily = String(exec.payload.model?.modelFamily || "").toLowerCase();
  const evalFamily = String(input.evaluatorModelFamily || "").toLowerCase();
  const builderModel = String(exec.payload.model?.observedModel || "").toLowerCase();
  const evalModel = String(input.evaluatorModel || "").toLowerCase();
  const independentFamilyVerified = Boolean(builderFamily && evalFamily && builderFamily !== evalFamily && builderModel !== evalModel);
  if (strictIndependence && !independentFamilyVerified) {
    throw new Error("Independent evaluation requires a distinct model family from the builder");
  }
  if (!["pass", "fail"].includes(input.verdict)) throw new Error("Evaluation verdict must be pass or fail");
  if (!Number.isFinite(input.score) || input.score < 0 || input.score > 100) throw new Error("Score must be 0..100");
  if (String(input.evaluatorRunId || "") === String(exec.payload.runId || "") && input.evaluatorRunId) {
    throw new Error("Evaluator cannot share the builder runId");
  }

  const payload = {
    receiptId: String(input.receiptId || `eval-${Date.now()}`),
    executionReceiptId: exec.payload.receiptId,
    executionReceiptHash: exec.receiptHash,
    artifactsDigest: canonicalHash(exec.payload.artifacts || []),
    evaluatorRunId: String(input.evaluatorRunId || ""),
    evaluatorRole: String(input.evaluatorRole || "rex-reviewer"),
    evaluator: {
      engine: String(input.evaluatorEngine || "free"),
      provider: String(input.evaluatorProvider || ""),
      model: String(input.evaluatorModel || ""),
      modelFamily: String(input.evaluatorModelFamily || ""),
      independentFamilyVerified,
    },
    verdict: input.verdict,
    score: input.score,
    criteria: Array.isArray(input.criteria) ? input.criteria : [],
    hardGates: input.hardGates || {},
    defects: Array.isArray(input.defects) ? input.defects : [],
    verificationChecks: Array.isArray(input.verificationChecks) ? input.verificationChecks : [],
    evaluatedAt: input.evaluatedAt || new Date().toISOString(),
  };

  const receiptHash = canonicalHash(payload);
  const controllerSignature = signingKey ? signDigest(receiptHash, signingKey) : null;
  return Object.freeze({
    schema: "ai-org-evaluation-receipt/v1",
    payload,
    receiptHash,
    controllerSignature,
  });
}

export function verifyEvaluationReceipt(
  receipt,
  { executionReceipt = null, signingKey = "", requireSignature = false, strictIndependence = true } = {}
) {
  if (!receipt || receipt.schema !== "ai-org-evaluation-receipt/v1" || !receipt.payload || !SHA64.test(receipt.receiptHash || "")) {
    return { ok: false, reason: "Malformed evaluation receipt" };
  }
  if (canonicalHash(receipt.payload) !== receipt.receiptHash) {
    return { ok: false, reason: "Evaluation receipt hash mismatch" };
  }
  if (requireSignature && (!signingKey || !receipt.controllerSignature)) {
    return { ok: false, reason: "Missing evaluation controller signature" };
  }
  if (signingKey && receipt.controllerSignature && !verifySignature(receipt.receiptHash, receipt.controllerSignature, signingKey)) {
    return { ok: false, reason: "Invalid evaluation controller signature" };
  }
  if (strictIndependence && receipt.payload.evaluator?.independentFamilyVerified !== true) {
    return { ok: false, reason: "Evaluator independence was not verified" };
  }
  if (executionReceipt) {
    if (receipt.payload.executionReceiptHash !== executionReceipt.receiptHash) {
      return { ok: false, reason: "Evaluation receipt does not match executionReceiptHash" };
    }
    if (receipt.payload.artifactsDigest !== canonicalHash(executionReceipt.payload?.artifacts || [])) {
      return { ok: false, reason: "Evaluation receipt artifactsDigest mismatch" };
    }
  }
  return { ok: true, receiptHash: receipt.receiptHash, payload: receipt.payload };
}
