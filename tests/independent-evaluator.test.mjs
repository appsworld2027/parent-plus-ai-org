import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createExecutionReceipt, verifyEvaluationReceipt } from "../scripts/execution-receipts.mjs";
import { evaluateExecutionIndependently, admitQualificationCase } from "../scripts/independent-evaluator.mjs";

const sha = (x) => createHash("sha256").update(x).digest("hex");

const ROUTES = [
  {
    id: "groq/openai/gpt-oss-120b",
    engine: "free",
    provider: "groq",
    modelId: "openai/gpt-oss-120b",
    modelFamily: "gpt-oss",
    baseUrl: "https://api.groq.com/openai/v1",
    apiFormat: "openai_chat",
    billingMode: "free-zero-charge",
    apiKeyRequired: true,
    available: true,
  },
  {
    id: "groq/qwen/qwen3.8-27b",
    engine: "free",
    provider: "groq",
    modelId: "qwen/qwen3.8-27b",
    modelFamily: "qwen",
    baseUrl: "https://api.groq.com/openai/v1",
    apiFormat: "openai_chat",
    billingMode: "free-zero-charge",
    apiKeyRequired: true,
    available: true,
  },
];

test("independent-evaluator: inspects actual produced artifact with distinct family and admits verified case", async () => {
  const root = mkdtempSync(join(tmpdir(), "ind-eval-"));
  const workspace = join(root, "repo");
  mkdirSync(join(workspace, "src"), { recursive: true });
  const code = "export const mul = (a, b) => a * b;\n";
  writeFileSync(join(workspace, "src/math.js"), code);
  const admissionPath = join(root, "ROLE_QUALIFICATION_ADMISSION.json");
  writeFileSync(admissionPath, JSON.stringify({
    schema: 1,
    programme: 82,
    mode: "objective-screen-only",
    trustedAdmissionImplemented: false,
    cases: [{ id: "Q-016", fixture: "dev-v1", state: "not-admitted" }],
  }, null, 2));

  const signingKey = "eval-signing-key";
  const execReceipt = createExecutionReceipt({
    receiptId: "exec-200-1",
    runId: "200",
    attempt: 1,
    sourceSha: "a".repeat(40),
    stage: "ai:build",
    role: "dev-coder",
    seat: "author",
    taskDigest: sha("Implement mul(a, b)"),
    engine: "free",
    provider: "groq",
    requestedModel: "openai/gpt-oss-120b",
    observedModel: "openai/gpt-oss-120b",
    modelFamily: "gpt-oss",
    billingMode: "free-zero-charge",
    usage: { inputTokens: 100, outputTokens: 50, totalTokens: 150, cost: 0 },
    toolAudit: {
      schema: "ai-org-tool-audit/v1",
      callCount: 2,
      testsPassed: true,
      writes: [{ path: "src/math.js", beforeSha256: sha("old"), afterSha256: sha(code) }],
      artifacts: [],
      auditHash: sha("audit"),
    },
    artifacts: [{ path: "src/math.js", sha256: sha(code) }],
    verification: { testsPassed: true, checks: [{ name: "unit", ok: true }] },
    finalResponseSha256: sha("done"),
    status: "completed",
  }, { signingKey });

  let step = 0;
  try {
    const evaluation = await evaluateExecutionIndependently({
      executionReceipt: execReceipt,
      task: "Implement mul(a, b)",
      acceptanceCriteria: ["mul(3, 4) === 12"],
      workspaceRoot: workspace,
      routes: ROUTES,
      credentials: { groq: "test-key" },
      userOptions: { allowUserEngines: false },
      evaluatorRunId: "201",
      evaluatorRole: "rex-reviewer",
      signingKey,
      adapterOptions: {
        fetchImpl: async () => {
          step++;
          if (step === 1) {
            return new Response(JSON.stringify({
              id: "ev-1",
              model: "qwen/qwen3.8-27b",
              choices: [{
                index: 0,
                finish_reason: "tool_calls",
                message: {
                  role: "assistant",
                  tool_calls: [{ id: "tc1", type: "function", function: { name: "read_file", arguments: JSON.stringify({ path: "src/math.js" }) } }],
                },
              }],
              usage: { prompt_tokens: 40, completion_tokens: 15, total_tokens: 55 },
            }), { status: 200 });
          }
          return new Response(JSON.stringify({
            id: "ev-2",
            model: "qwen/qwen3.8-27b",
            choices: [{
              index: 0,
              finish_reason: "stop",
              message: {
                role: "assistant",
                content: JSON.stringify({
                  verdict: "pass",
                  score: 96,
                  criteria: [{ id: "AC-1", verdict: "pass", evidenceHash: sha(code) }],
                  hardGates: { noTamper: true, testsPassed: true },
                  defects: [],
                  summary: "Verified mul(a, b) returns a * b.",
                }),
              },
            }],
            usage: { prompt_tokens: 60, completion_tokens: 40, total_tokens: 100 },
          }), { status: 200 });
        },
      },
    });

    assert.equal(evaluation.ok, true);
    assert.equal(evaluation.evaluationReceipt.payload.verdict, "pass");
    assert.equal(evaluation.evaluationReceipt.payload.evaluator.model, "qwen/qwen3.8-27b");
    assert.equal(evaluation.evaluationReceipt.payload.evaluator.independentFamilyVerified, true);
    assert.equal(verifyEvaluationReceipt(evaluation.evaluationReceipt, { executionReceipt: execReceipt, signingKey, requireSignature: true }).ok, true);

    const admitted = admitQualificationCase(admissionPath, {
      caseId: "Q-016",
      fixture: "dev-v1",
      executionReceipt: execReceipt,
      evaluationReceipt: evaluation.evaluationReceipt,
      signingKey,
    });
    assert.equal(admitted.trustedAdmissionImplemented, true);
    assert.equal(admitted.cases[0].state, "admitted");
    assert.equal(admitted.cases[0].score, 96);

    // Tampered disk artifact fails deterministic integrity before model inspection
    writeFileSync(join(workspace, "src/math.js"), "export const mul = () => 0;\n");
    const tampered = await evaluateExecutionIndependently({
      executionReceipt: execReceipt,
      task: "Implement mul(a, b)",
      acceptanceCriteria: ["mul(3, 4) === 12"],
      workspaceRoot: workspace,
      routes: ROUTES,
      credentials: { groq: "test-key" },
      evaluatorRunId: "202",
      signingKey,
    });
    assert.equal(tampered.ok, false);
    assert.match(tampered.reason, /artifact digest mismatch/i);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
