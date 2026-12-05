import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { runStandardWorker, buildRoutesFromEligibility, standardWorkerLimits } from "../scripts/standard-worker.mjs";
import { verifyExecutionReceipt } from "../scripts/execution-receipts.mjs";
import "./standard-worker-admission.test.mjs";

const sha = (x) => createHash("sha256").update(x).digest("hex");

test("only the exact workflow build smoke gets the larger free-model continuation budget", () => {
  assert.deepEqual(standardWorkerLimits(false), { maxRounds: 16, tokenBudget: 60000 });
  assert.deepEqual(standardWorkerLimits(true), { maxRounds: 32, tokenBudget: 200000 });
  const workflow=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
  assert.ok(workflow.includes("BUILD_SMOKE: ${{ steps.item.outputs.build_smoke }}"));
});

for (const quotaAfterEdit of [false, true]) {
test(quotaAfterEdit
  ? "standard-worker: preserves a signed quota pause and partial write"
  : "standard-worker: executes isolated standard task, clears checkpoint, and writes verified receipt", async () => {
  const root = mkdtempSync(join(tmpdir(), "std-worker-"));
  const workspace = join(root, "repo");
  const artifacts = join(root, "artifacts");
  mkdirSync(join(workspace, "src"), { recursive: true });
  mkdirSync(join(workspace, "tests"), { recursive: true });
  const before = "export const ok = false;\n";
  writeFileSync(join(workspace, "src/feature.js"), before);
  writeFileSync(join(workspace, "tests/feature.test.js"), "import assert from 'node:assert/strict';\nimport { ok } from '../src/feature.js';\nassert.equal(ok, true);\n");

  const routes = buildRoutesFromEligibility({
    eligibleRoutes: [{
      id: "groq/openai/gpt-oss-120b",
      provider: "groq",
      modelId: "openai/gpt-oss-120b",
      modelFamily: "gpt-oss",
      apiFormat: "openai_chat",
      apiKeyRequired: true,
      nativeReceiptSha256: sha("native"),
    }],
  });

  const signingKey = "std-worker-key";
  let turn = 0;
  try {
    const res = await runStandardWorker({
      requireAdmittedRole: false, // deterministic injected transport only
      task: "Set ok = true in src/feature.js and verify tests/feature.test.js",
      stage: "ai:build",
      role: "dev-coder",
      itemNumber: "88",
      runId: "700",
      attempt: 1,
      sourceSha: "c".repeat(40),
      workspaceRoot: workspace,
      artifactDir: artifacts,
      routes,
      credentials: { groq: "groq-secret" },
      signingKey,
      adapterOptions: {
        maxTransientRetries: 0,
        fetchImpl: async () => {
          turn++;
          if (turn === 1) {
            return new Response(JSON.stringify({
              id: "s1",
              model: "openai/gpt-oss-120b",
              choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", tool_calls: [{ id: "t1", type: "function", function: { name: "read_file", arguments: JSON.stringify({ path: "src/feature.js" }) } }] } }],
              usage: { prompt_tokens: 20, completion_tokens: 10, total_tokens: 30 },
            }), { status: 200 });
          }
          if (turn === 2) {
            return new Response(JSON.stringify({
              id: "s2",
              model: "openai/gpt-oss-120b",
              choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", tool_calls: [{ id: "t2", type: "function", function: { name: "edit_file", arguments: JSON.stringify({ path: "src/feature.js", oldText: "false", newText: "true", expectedSha256: sha(before) }) } }] } }],
              usage: { prompt_tokens: 25, completion_tokens: 15, total_tokens: 40 },
            }), { status: 200 });
          }
          if (turn === 3 && quotaAfterEdit) {
            return new Response("private upstream diagnostic", {
              status: 429, headers: { "Retry-After": "120" },
            });
          }
          if (turn === 3) {
            return new Response(JSON.stringify({
              id: "s3",
              model: "openai/gpt-oss-120b",
              choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", tool_calls: [{ id: "t3", type: "function", function: { name: "run_command", arguments: JSON.stringify({ executable: process.execPath, args: ["tests/feature.test.js"] }) } }] } }],
              usage: { prompt_tokens: 30, completion_tokens: 10, total_tokens: 40 },
            }), { status: 200 });
          }
          return new Response(JSON.stringify({
            id: "s4",
            model: "openai/gpt-oss-120b",
            choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "Updated src/feature.js and tests/feature.test.js passed." } }],
            usage: { prompt_tokens: 35, completion_tokens: 15, total_tokens: 50 },
          }), { status: 200 });
        },
      },
    });

    assert.equal(res.ok, !quotaAfterEdit);
    assert.equal(res.status, quotaAfterEdit ? "paused" : "completed");
    assert.equal(readFileSync(join(workspace, "src/feature.js"), "utf8"), "export const ok = true;\n");
    assert.equal(existsSync(res.receiptPath), true);
    const saved = JSON.parse(readFileSync(res.receiptPath, "utf8"));
    assert.equal(verifyExecutionReceipt(saved, { expectedSourceSha: "c".repeat(40), signingKey, requireSignature: true }).ok, true);
    if (quotaAfterEdit) {
      assert.equal(turn, 3);
      assert.equal(saved.payload.pauseReason, "quota");
      assert.equal(saved.payload.retryAfterSeconds, 120);
      assert.equal(saved.payload.toolAudit.writes.length, 1);
      assert.equal(saved.payload.verification.testsPassed, false);
      assert.equal(saved.payload.usage.cost, null);
      assert.doesNotMatch(JSON.stringify(saved), /private upstream diagnostic/);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
}

test("standard-worker: writes a truthful controller pause report when token budget ends before final response", async () => {
  const root = mkdtempSync(join(tmpdir(), "std-worker-pause-"));
  const workspace = join(root, "repo");
  const artifacts = join(root, "artifacts");
  mkdirSync(join(workspace, "docs"), { recursive: true });
  writeFileSync(join(workspace, "docs/context.md"), "Founder chose a one-day reminder snooze.");
  const routes = buildRoutesFromEligibility({
    eligibleRoutes: [{
      id: "groq/openai/gpt-oss-120b",
      provider: "groq",
      modelId: "openai/gpt-oss-120b",
      modelFamily: "gpt-oss",
      apiFormat: "openai_chat",
      apiKeyRequired: true,
      nativeReceiptSha256: sha("native"),
    }],
  });
  let calls = 0;
  try {
    const result = await runStandardWorker({
      requireAdmittedRole: false, // deterministic injected transport only
      task: "Read docs/context.md and prepare a concise discovery note.",
      stage: "ai:discovery",
      role: "maya-ai-pm",
      itemNumber: "89",
      runId: "701",
      attempt: 1,
      sourceSha: "d".repeat(40),
      workspaceRoot: workspace,
      artifactDir: artifacts,
      routes,
      credentials: { groq: "test-groq-key" },
      maxRounds: 4,
      signingKey: "std-worker-pause-key",
      adapterOptions: {
        fetchImpl: async () => {
          calls++;
          return Response.json({
            model: "openai/gpt-oss-120b",
            choices: [{
              message: { tool_calls: [{
                id: "read-context",
                type: "function",
                function: { name: "read_file", arguments: JSON.stringify({ path: "docs/context.md" }) },
              }] },
              finish_reason: "tool_calls",
            }],
            usage: { prompt_tokens: 57390, completion_tokens: 1114, total_tokens: 58504 },
          });
        },
      },
    });
    assert.equal(calls, 1);
    assert.equal(result.ok, false);
    assert.equal(result.status, "paused");
    assert.equal(result.pauseReason, "token-budget");
    assert.equal(result.receipt.payload.pauseReason, "token-budget");
    assert.equal(verifyExecutionReceipt(result.receipt, {
      expectedSourceSha: "d".repeat(40),
      signingKey: "std-worker-pause-key",
      requireSignature: true,
    }).ok, true);
    const report = readFileSync(result.reportPath, "utf8");
    assert.match(report, /paused before completion/);
    assert.match(report, /Reason: token-budget/);
    assert.match(report, /no final agent deliverable was produced/i);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
