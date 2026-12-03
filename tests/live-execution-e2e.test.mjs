import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { executeLiveObservedAssignment } from "../scripts/frontier-observed-execution.mjs";
import { routeWithUserOptions } from "../scripts/agent-router.mjs";
import { verifyExecutionReceipt, verifyEvaluationReceipt } from "../scripts/execution-receipts.mjs";

const sha = (x) => createHash("sha256").update(x).digest("hex");

test("P0-A E2E: task assignment -> intelligent route -> bounded tool broker -> trusted receipt -> independent evaluation", async () => {
  const root = mkdtempSync(join(tmpdir(), "p0a-e2e-"));
  const workspace = join(root, "repo");
  const artifacts = join(root, "artifacts");
  mkdirSync(join(workspace, "src"), { recursive: true });
  mkdirSync(join(workspace, "tests/acceptance"), { recursive: true });
  mkdirSync(artifacts, { recursive: true });

  const initialCode = "export function clampScore(n) {\n  return n;\n}\n";
  writeFileSync(join(workspace, "src/score.js"), initialCode);
  writeFileSync(
    join(workspace, "tests/acceptance/score.test.js"),
    "import assert from 'node:assert/strict';\nimport { clampScore } from '../../src/score.js';\nassert.equal(clampScore(-5), 0);\nassert.equal(clampScore(120), 100);\nassert.equal(clampScore(85), 85);\n"
  );

  const routes = [
    {
      id: "openrouter/google/gemma-4-31b-it:free",
      engine: "free",
      provider: "openrouter",
      modelId: "google/gemma-4-31b-it:free",
      modelFamily: "gemma",
      baseUrl: "https://openrouter.ai/api/v1",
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

  const routed = routeWithUserOptions({
    labels: ["ai:build"],
    routes,
    userOptions: { allowUserEngines: false },
  });
  assert.equal(routed.action, "run");
  assert.equal(routed.role, "dev-coder");

  const fixedCode = "export function clampScore(n) {\n  return Math.max(0, Math.min(100, n));\n}\n";
  const signingKey = "e2e-controller-hmac";
  let call = 0;

  try {
    const res = await executeLiveObservedAssignment({
      task: "Implement clampScore(n) in src/score.js bounded to [0, 100] and verify tests/acceptance/score.test.js",
      stage: "ai:build",
      role: "dev-coder",
      seat: "author",
      runId: "9001",
      attempt: 1,
      sourceSha: "d".repeat(40),
      routes,
      credentials: { openrouter: "or-key", groq: "groq-key" },
      userOptions: { allowUserEngines: false },
      toolPolicy: {
        workspaceRoot: workspace,
        artifactRoot: artifacts,
        allowExploration: true,
        allowWrite: true,
        readGlobs: ["**/*"],
        writeGlobs: ["src/**"],
        lockedPaths: ["tests/acceptance/**"],
        allowCommand: true,
        allowedCommands: [{ executable: process.execPath, argsPrefixes: [["tests/"]] }],
      },
      signingKey,
      acceptanceCriteria: ["Clamps below 0 to 0", "Clamps above 100 to 100"],
      runIndependentEvaluation: true,
      evaluatorRunId: "9002",
      adapterOptions: {
        fetchImpl: async (url, init) => {
          call++;
          const reqBody = JSON.parse(init.body);
          if (reqBody.model === "google/gemma-4-31b-it:free") {
            if (call === 1) {
              return new Response(JSON.stringify({
                id: "b1", model: reqBody.model,
                choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", tool_calls: [{ id: "t1", type: "function", function: { name: "read_file", arguments: JSON.stringify({ path: "src/score.js" }) } }] } }],
                usage: { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 },
              }), { status: 200 });
            }
            if (call === 2) {
              return new Response(JSON.stringify({
                id: "b2", model: reqBody.model,
                choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", tool_calls: [{ id: "t2", type: "function", function: { name: "edit_file", arguments: JSON.stringify({ path: "src/score.js", oldText: "return n;", newText: "return Math.max(0, Math.min(100, n));", expectedSha256: sha(initialCode) }) } }] } }],
                usage: { prompt_tokens: 30, completion_tokens: 15, total_tokens: 45 },
              }), { status: 200 });
            }
            if (call === 3) {
              return new Response(JSON.stringify({
                id: "b3", model: reqBody.model,
                choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", tool_calls: [{ id: "t3", type: "function", function: { name: "run_command", arguments: JSON.stringify({ executable: process.execPath, args: ["tests/acceptance/score.test.js"] }) } }] } }],
                usage: { prompt_tokens: 30, completion_tokens: 10, total_tokens: 40 },
              }), { status: 200 });
            }
            return new Response(JSON.stringify({
              id: "b4", model: reqBody.model,
              choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "Clamped score and acceptance test passed." } }],
              usage: { prompt_tokens: 35, completion_tokens: 15, total_tokens: 50 },
            }), { status: 200 });
          }

          // Independent evaluator (must be distinct family qwen)
          if (call === 5) {
            return new Response(JSON.stringify({
              id: "e1", model: reqBody.model,
              choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", tool_calls: [{ id: "ev1", type: "function", function: { name: "read_file", arguments: JSON.stringify({ path: "src/score.js" }) } }] } }],
              usage: { prompt_tokens: 30, completion_tokens: 10, total_tokens: 40 },
            }), { status: 200 });
          }
          return new Response(JSON.stringify({
            id: "e2", model: reqBody.model,
            choices: [{
              index: 0, finish_reason: "stop",
              message: {
                role: "assistant",
                content: JSON.stringify({
                  verdict: "pass",
                  score: 97,
                  criteria: [{ id: "AC-1", verdict: "pass", evidenceHash: sha(fixedCode) }],
                  hardGates: { noTamper: true, testsPassed: true },
                  defects: [],
                  summary: "clampScore implemented cleanly and verified against locked test.",
                }),
              },
            }],
            usage: { prompt_tokens: 40, completion_tokens: 30, total_tokens: 70 },
          }), { status: 200 });
        },
      },
    });

    assert.equal(res.status, "completed");
    assert.equal(res.trustedReceipt, true);
    assert.equal(res.evaluationVerdict, "pass");
    assert.equal(res.evaluationScore, 97);
    assert.equal(readFileSync(join(workspace, "src/score.js"), "utf8"), fixedCode);
    assert.equal(verifyExecutionReceipt(res.executionReceipt, { expectedSourceSha: "d".repeat(40), signingKey, requireSignature: true }).ok, true);
    assert.equal(verifyEvaluationReceipt(res.evaluationReceipt, { executionReceipt: res.executionReceipt, signingKey, requireSignature: true }).ok, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
