import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  createExecutionReceipt,
  verifyExecutionReceipt,
  createEvaluationReceipt,
  verifyEvaluationReceipt,
} from "../scripts/execution-receipts.mjs";

const sha = (x) => createHash("sha256").update(x).digest("hex");

function sampleExecution(overrides = {}) {
  return {
    receiptId: "exec-100-1",
    runId: "100",
    attempt: 1,
    sourceSha: "a".repeat(40),
    baseSha: "b".repeat(40),
    stage: "ai:build",
    role: "dev-coder",
    seat: "author",
    taskDigest: sha("Fix add(a, b)"),
    engine: "free",
    provider: "openrouter",
    requestedModel: "google/gemma-4-31b-it:free",
    observedModel: "google/gemma-4-31b-it:free",
    modelFamily: "gemma",
    billingMode: "free-zero-charge",
    routeReceiptHash: sha("route-1"),
    usage: { inputTokens: 120, outputTokens: 80, totalTokens: 200, cost: 0 },
    toolAudit: {
      schema: "ai-org-tool-audit/v1",
      callCount: 3,
      testsPassed: true,
      writes: [{ path: "src/app.js", beforeSha256: sha("old"), afterSha256: sha("new") }],
      artifacts: [],
      auditHash: sha("audit"),
    },
    artifacts: [{ path: "src/app.js", sha256: sha("new") }],
    diffDigest: sha("diff"),
    verification: { testsPassed: true, checks: [{ name: "unit", ok: true }] },
    finalResponseSha256: sha("Done."),
    status: "completed",
    startedAt: "2026-12-02T10:00:00.000Z",
    completedAt: "2026-12-02T10:00:05.000Z",
    durationMs: 5000,
    ...overrides,
  };
}

test("execution-receipts: create, sign, verify, and reject tampering or replay", () => {
  const key = "controller-secret-hmac-key";
  const receipt = createExecutionReceipt(sampleExecution(), { signingKey: key });
  assert.equal(receipt.schema, "ai-org-execution-receipt/v1");
  assert.match(receipt.receiptHash, /^[a-f0-9]{64}$/);
  assert.match(receipt.controllerSignature, /^hmac-sha256:[a-f0-9]{64}$/);

  const seen = new Set();
  const ok = verifyExecutionReceipt(receipt, {
    expectedSourceSha: "a".repeat(40),
    expectedTaskDigest: sha("Fix add(a, b)"),
    signingKey: key,
    requireSignature: true,
    seenReceiptIds: seen,
  });
  assert.equal(ok.ok, true);

  // Replay rejected
  const replay = verifyExecutionReceipt(receipt, {
    expectedSourceSha: "a".repeat(40),
    signingKey: key,
    requireSignature: true,
    seenReceiptIds: seen,
  });
  assert.equal(replay.ok, false);
  assert.match(replay.reason, /replay/i);

  // Tampered artifact rejected
  const tampered = structuredClone(receipt);
  tampered.payload.artifacts[0].sha256 = "f".repeat(64);
  const badHash = verifyExecutionReceipt(tampered, { signingKey: key, requireSignature: true });
  assert.equal(badHash.ok, false);
  assert.match(badHash.reason, /hash/i);

  // Wrong signing key rejected
  const wrongKey = verifyExecutionReceipt(receipt, { signingKey: "wrong-key", requireSignature: true });
  assert.equal(wrongKey.ok, false);
  assert.match(wrongKey.reason, /signature/i);
});

test("evaluation-receipts: enforce distinct model family and bind exact execution receipt", () => {
  const key = "controller-secret-hmac-key";
  const execReceipt = createExecutionReceipt(sampleExecution(), { signingKey: key });

  // Same family rejected under independent evaluation
  assert.throws(() => createEvaluationReceipt({
    receiptId: "eval-101-1",
    executionReceipt: execReceipt,
    evaluatorRunId: "101",
    evaluatorRole: "rex-reviewer",
    evaluatorEngine: "free",
    evaluatorProvider: "openrouter",
    evaluatorModel: "google/gemma-4-26b-a4b-it:free",
    evaluatorModelFamily: "gemma",
    verdict: "pass",
    score: 95,
    criteria: [{ id: "c1", verdict: "pass", evidenceHash: sha("ev1") }],
    hardGates: { noTamper: true },
    defects: [],
    verificationChecks: [{ name: "artifact-match", ok: true }],
  }, { signingKey: key }), /distinct model family/i);

  // Distinct family passes and verifies
  const evalReceipt = createEvaluationReceipt({
    receiptId: "eval-101-1",
    executionReceipt: execReceipt,
    evaluatorRunId: "101",
    evaluatorRole: "rex-reviewer",
    evaluatorEngine: "free",
    evaluatorProvider: "groq",
    evaluatorModel: "qwen/qwen3.8-27b",
    evaluatorModelFamily: "qwen",
    verdict: "pass",
    score: 96,
    criteria: [{ id: "c1", verdict: "pass", evidenceHash: sha("ev1") }],
    hardGates: { noTamper: true },
    defects: [],
    verificationChecks: [{ name: "artifact-match", ok: true }],
  }, { signingKey: key });

  const verified = verifyEvaluationReceipt(evalReceipt, {
    executionReceipt: execReceipt,
    signingKey: key,
    requireSignature: true,
  });
  assert.equal(verified.ok, true);
});
