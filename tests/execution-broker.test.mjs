import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { selectIntelligentModel } from "../scripts/model-selector.mjs";
import { runExecutionBroker } from "../scripts/execution-broker.mjs";
import { verifyExecutionReceipt } from "../scripts/execution-receipts.mjs";

const sha = (x) => createHash("sha256").update(x).digest("hex");

const SAMPLE_ROUTES = [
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
  {
    id: "claude:opus",
    engine: "claude",
    provider: "claude",
    modelId: "opus",
    modelFamily: "claude",
    apiFormat: "cli",
    billingMode: "user-subscription",
    apiKeyRequired: false,
    available: true,
  },
];

test("model-selector: selects capability-fit model, respects user options, and enforces reviewer independence", () => {
  // Without user override, free route with high coding/toolUse is selected or user-subscribed engine if higher capability
  const mayaDefault = selectIntelligentModel({
    role: "maya-ai-pm",
    stage: "ai:discovery",
    routes: SAMPLE_ROUTES,
    userOptions: { allowUserEngines: false },
  });
  assert.equal(mayaDefault.ok, true);
  assert.equal(mayaDefault.selected.id, "groq/openai/gpt-oss-120b");

  // User option override selects claude:opus when user engines enabled
  const mayaUser = selectIntelligentModel({
    role: "maya-ai-pm",
    stage: "ai:discovery",
    routes: SAMPLE_ROUTES,
    userOptions: { allowUserEngines: true, preferredEngine: "claude" },
  });
  assert.equal(mayaUser.ok, true);
  assert.equal(mayaUser.selected.id, "claude:opus");

  // Reviewer cannot share builder family
  const rexReview = selectIntelligentModel({
    role: "rex-reviewer",
    stage: "ai:review",
    routes: SAMPLE_ROUTES,
    builderRoute: SAMPLE_ROUTES[0], // gpt-oss
    userOptions: { allowUserEngines: false, roleOverrides: { "rex-reviewer": "groq/openai/gpt-oss-120b" } },
  });
  assert.equal(rexReview.ok, true);
  assert.notEqual(rexReview.selected.modelFamily, "gpt-oss");
  assert.equal(rexReview.selected.id, "groq/qwen/qwen3.8-27b");
});

test("execution-broker: executes bounded read -> edit -> test loop and emits signed trusted receipt", async () => {
  const root = mkdtempSync(join(tmpdir(), "exec-broker-"));
  const workspace = join(root, "repo");
  const artifacts = join(root, "artifacts");
  mkdirSync(join(workspace, "src"), { recursive: true });
  mkdirSync(join(workspace, "tests"), { recursive: true });
  mkdirSync(artifacts, { recursive: true });
  writeFileSync(join(workspace, "src/math.js"), "export const mul = (a, b) => a + b;\n");
  writeFileSync(join(workspace, "tests/math.test.js"), "import assert from 'node:assert/strict';\nimport { mul } from '../src/math.js';\nassert.equal(mul(3, 4), 12);\n");

  const signingKey = "broker-hmac-key";
  const contentBefore = "export const mul = (a, b) => a + b;\n";
  let step = 0;
  try {
    const result = await runExecutionBroker({
      task: "Fix mul(a, b) in src/math.js and run tests/math.test.js",
      stage: "ai:build",
      role: "dev-coder",
      seat: "author",
      runId: "5001",
      attempt: 1,
      sourceSha: "a".repeat(40),
      routes: SAMPLE_ROUTES,
      credentials: { groq: "test-groq-key" },
      userOptions: { allowUserEngines: false },
      toolPolicy: {
        workspaceRoot: workspace,
        artifactRoot: artifacts,
        allowExploration: true,
        allowWrite: true,
        readGlobs: ["**/*"],
        writeGlobs: ["src/**"],
        allowCommand: true,
        allowedCommands: [{ executable: process.execPath, argsPrefixes: [["tests/"]] }],
      },
      adapterOptions: {
        fetchImpl: async () => {
          step++;
          if (step === 1) {
            return new Response(JSON.stringify({
              id: "r1",
              model: "openai/gpt-oss-120b",
              choices: [{
                index: 0,
                finish_reason: "tool_calls",
                message: { role: "assistant", tool_calls: [{ id: "c1", type: "function", function: { name: "read_file", arguments: JSON.stringify({ path: "src/math.js" }) } }] },
              }],
              usage: { prompt_tokens: 30, completion_tokens: 10, total_tokens: 40 },
            }), { status: 200 });
          }
          if (step === 2) {
            return new Response(JSON.stringify({
              id: "r2",
              model: "openai/gpt-oss-120b",
              choices: [{
                index: 0,
                finish_reason: "tool_calls",
                message: {
                  role: "assistant",
                  tool_calls: [{
                    id: "c2",
                    type: "function",
                    function: {
                      name: "edit_file",
                      arguments: JSON.stringify({
                        path: "src/math.js",
                        oldText: "a + b",
                        newText: "a * b",
                        expectedSha256: sha(contentBefore),
                      }),
                    },
                  }],
                },
              }],
              usage: { prompt_tokens: 40, completion_tokens: 20, total_tokens: 60 },
            }), { status: 200 });
          }
          if (step === 3) {
            return new Response(JSON.stringify({
              id: "r3",
              model: "openai/gpt-oss-120b",
              choices: [{
                index: 0,
                finish_reason: "tool_calls",
                message: {
                  role: "assistant",
                  tool_calls: [{
                    id: "c3",
                    type: "function",
                    function: { name: "run_command", arguments: JSON.stringify({ executable: process.execPath, args: ["tests/math.test.js"] }) },
                  }],
                },
              }],
              usage: { prompt_tokens: 45, completion_tokens: 15, total_tokens: 60 },
            }), { status: 200 });
          }
          return new Response(JSON.stringify({
            id: "r4",
            model: "openai/gpt-oss-120b",
            choices: [{
              index: 0,
              finish_reason: "stop",
              message: { role: "assistant", content: "Fixed mul in src/math.js and verified tests/math.test.js passed." },
            }],
            usage: { prompt_tokens: 50, completion_tokens: 20, total_tokens: 70 },
          }), { status: 200 });
        },
      },
      signingKey,
    });

    assert.equal(result.status, "completed");
    assert.equal(readFileSync(join(workspace, "src/math.js"), "utf8"), "export const mul = (a, b) => a * b;\n");
    assert.equal(result.receipt.payload.verification.testsPassed, true);
    assert.equal(result.receipt.payload.usage.totalTokens, 230);
    assert.equal(result.receipt.payload.artifacts[0].path, "src/math.js");
    const verified = verifyExecutionReceipt(result.receipt, {
      expectedSourceSha: "a".repeat(40),
      signingKey,
      requireSignature: true,
    });
    assert.equal(verified.ok, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("execution-broker: preserves token-budget pause reason and audit without claiming completion", async () => {
  const root = mkdtempSync(join(tmpdir(), "token-budget-pause-"));
  writeFileSync(join(root, "decision.md"), "Founder selected a one-day reminder snooze.");
  let calls = 0;
  try {
    const result = await runExecutionBroker({
      task: "Read decision.md and prepare a concise discovery note.",
      stage: "ai:discovery",
      role: "maya-ai-pm",
      routes: [SAMPLE_ROUTES[0]],
      credentials: { groq: "test-groq-key" },
      userOptions: { allowUserEngines: false, requestedModel: SAMPLE_ROUTES[0].id },
      toolPolicy: { workspaceRoot: root, artifactRoot: root, allowExploration: true, readGlobs: ["**/*"] },
      maxRounds: 4,
      maxTokensPerTurn: 4096,
      tokenBudget: 60000,
      signingKey: "pause-receipt-key",
      adapterOptions: {
        fetchImpl: async () => {
          calls++;
          return Response.json({
            model: SAMPLE_ROUTES[0].modelId,
            choices: [{
              message: { tool_calls: [{
                id: "read-decision",
                type: "function",
                function: { name: "read_file", arguments: JSON.stringify({ path: "decision.md" }) },
              }] },
              finish_reason: "tool_calls",
            }],
            usage: { prompt_tokens: 57390, completion_tokens: 1114, total_tokens: 58504 },
          });
        },
      },
    });

    assert.equal(calls, 1);
    assert.equal(result.status, "paused");
    assert.equal(result.pauseReason, "token-budget");
    assert.equal(result.receipt.payload.status, "paused");
    assert.equal(result.receipt.payload.pauseReason, "token-budget");
    assert.equal(result.receipt.payload.usage.totalTokens, 58504);
    assert.equal(result.finalText, "");
    assert.equal(result.audit.callCount, 1);
    assert.equal(result.audit.writes.length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

for (const failAfterTool of [false, true]) {
  test(`execution broker switches free routes ${failAfterTool ? "after a completed tool turn" : "on the first turn"}`, async () => {
    const root = mkdtempSync(join(tmpdir(), "free-fallback-"));
    const primary = SAMPLE_ROUTES[0];
    const fallback = {
      ...SAMPLE_ROUTES[1],
      id: "openrouter/qwen/qwen3.8-27b:free",
      provider: "openrouter",
      modelId: "qwen/qwen3.8-27b:free",
      baseUrl: "https://openrouter.ai/api/v1",
    };
    const calls = [];
    writeFileSync(join(root, "decision.md"), "Founder chose a one-day snooze.");
    try {
      const result = await runExecutionBroker({
        task: "Discuss reminder options",
        stage: "ai:discovery",
        role: "maya-ai-pm",
        routes: [primary, fallback, SAMPLE_ROUTES[2]],
        credentials: { groq: "test-groq", openrouter: "test-openrouter" },
        userOptions: { allowUserEngines: false, requestedModel: primary.id },
        toolPolicy: { workspaceRoot: root, artifactRoot: root, allowExploration: true, readGlobs: ["**/*"] },
        adapterOptions: {
          maxTransientRetries: 0,
          fetchImpl: async (url, options) => {
            calls.push({ host: new URL(url).hostname, authorization: options.headers.Authorization });
            if (failAfterTool && calls.length === 1) {
              return Response.json({
                model: primary.modelId,
                choices: [{ message: { tool_calls: [{
                  id: "read-decision", function: { name: "read_file", arguments: '{"path":"decision.md"}' },
                }] }, finish_reason: "tool_calls" }],
              });
            }
            if (calls.length === (failAfterTool ? 2 : 1)) return new Response("limited", { status: 429 });
            if (failAfterTool) {
              const messages = JSON.parse(options.body).messages;
              assert.match(messages.find(message => message.role === "tool").content, /Founder chose a one-day snooze/);
            }
            return Response.json({
              model: fallback.modelId,
              choices: [{ message: { content: "Maya proposes two reminder options." }, finish_reason: "stop" }],
            });
          },
        },
      });
      assert.deepEqual(calls, [
        ...(failAfterTool ? [{ host: "api.groq.com", authorization: "Bearer test-groq" }] : []),
        { host: "api.groq.com", authorization: "Bearer test-groq" },
        { host: "openrouter.ai", authorization: "Bearer test-openrouter" },
      ]);
      assert.equal(result.status, "completed");
      assert.equal(result.route.id, fallback.id);
      assert.equal(result.receipt.payload.model.provider, "openrouter");
      assert.equal(result.audit.callCount, failAfterTool ? 1 : 0);
      assert.deepEqual(result.receipt.payload.model.routeTransitions, [{
        from: primary.id, to: fallback.id, round: failAfterTool ? 1 : 0, reason: "quota",
      }]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
}
