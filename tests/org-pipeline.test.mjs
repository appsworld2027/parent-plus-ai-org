import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { runOrgPipeline } from "../scripts/org-pipeline.mjs";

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

test("org-pipeline: runs full 11-agent delivery flow from discovery through release and dual-founder sync", async () => {
  const root = mkdtempSync(join(tmpdir(), "org-pipe-"));
  const workspace = join(root, "repo");
  const artifacts = join(root, "artifacts");
  mkdirSync(join(workspace, "src"), { recursive: true });
  mkdirSync(join(workspace, "tests"), { recursive: true });
  mkdirSync(artifacts, { recursive: true });

  const before = "export const unread = () => 0;\n";
  const after = "export const unread = () => 2;\n";
  writeFileSync(join(workspace, "src/app.js"), before);
  writeFileSync(join(workspace, "tests/app.test.js"), "import assert from 'node:assert/strict';\nimport { unread } from '../src/app.js';\nassert.equal(unread(), 2);\n");

  const discoveryPayload = {
    opportunityAssessment: { businessOpportunity: "Prevent missed unread parent alerts" },
    customerProblemAnalysis: { targetSegments: ["Parents"], painPoints: ["Unread cleared on mount"], problemStatement: "Mount clears unread." },
    competitiveLandscape: { researchMode: "deterministic-sufficient", alternatives: [{ name: "Status badge" }] },
    productStrategy: { differentiation: "Per-thread explicit read state" },
    solutionAlternatives: [{ name: "Explicit open-thread read" }, { name: "Manual mark button" }],
    recommendedSolution: { choice: "Explicit open-thread read", rationale: "Natural user intent" },
    mvpScope: { inScope: ["Stop mount auto-read"], nonGoals: ["Push redesign"], roadmapPhases: ["P1"] },
    productRequirements: {
      userJourneys: ["Open Home -> open 1 thread -> unread drops by 1"],
      functional: ["Per-thread read"],
      nonFunctional: ["p95 < 150ms"],
      acceptanceCriteria: ["Home mount preserves unread", "Thread open decrements unread"],
      edgeCases: ["Offline retry"],
    },
    successMetrics: { primaryMetric: "Read accuracy >= 99%", guardrailMetric: "Home latency < 300ms" },
    assumptionsAndRisks: { challengedAssumptions: ["Users want auto-read on Home mount"], unresolvedRisks: ["Stale client"] },
  };

  const archPayload = {
    requirementsTraceability: { "AC-1": "src/app.js" },
    systemStyle: { choice: "modular-monolith", rationale: "Low ops complexity" },
    frontendBackendBoundary: { pattern: "REST JSON" },
    apiContracts: [{ method: "POST", path: "/api/threads/:id/read" }],
    databaseDesign: { tables: ["thread_reads"] },
    multiTenancy: { isolationBoundary: "tenant_id RLS" },
    authAndSecurity: { authz: "Parent owns child thread" },
    privacyDesign: { piiMinimized: true },
    cachingAndPerformance: { p95TargetMs: 150 },
    scalability: { horizontalStatelessApi: true },
    infrastructureAndCost: { hosting: "Free tier" },
    integrationArchitecture: { retries: "Exponential backoff" },
    dataMigrationStrategy: { reversible: true },
    observability: { healthEndpoint: "/health" },
    disasterRecovery: { rpoMinutes: 15 },
    technicalDebt: { deferredItems: [] },
    adrs: [{
      id: "ADR-001", title: "Explicit read receipts", context: "Mount bug", decision: "Mark on open",
      alternatives: ["Client cache"], consequences: "Clean state", reversible: true, status: "accepted",
    }],
  };

  const designPayload = {
    userJourneys: ["Home -> Thread"],
    informationArchitecture: { nav: ["Home", "Messages"] },
    wireframes: ["home.svg"],
    prototype: { entryUrlOrHtml: "http://127.0.0.1:4173/prototype" },
    designSystem: { typography: { body: "16px" }, spacing: { unit: 4 }, colorTokens: { bg: "#fff" }, components: ["ThreadCard"] },
    responsiveBreakpoints: { mobile: "390px", desktop: "1280px" },
    accessibility: { keyboardNavigation: true, screenReaderLandmarks: true, minContrastRatio: 4.7 },
    interactionAndMotion: { reducedMotionFallback: true },
    uiStates: { loading: "L", empty: "E", error: "Er", offline: "O", permissionDenied: "P", success: "S" },
  };

  const sourceSha = "a".repeat(40);
  const signingKey = "pipeline-hmac";
  let buildStep = 0;

  try {
    const res = await runOrgPipeline({
      idea: "Fix parent unread inbox bug",
      slug: "parent-unread-inbox",
      sourceSha,
      workspaceRoot: workspace,
      artifactRoot: artifacts,
      routes: ROUTES,
      credentials: { groq: "test-key" },
      userOptions: { allowUserEngines: false },
      browserUrl: "http://127.0.0.1:4173/prototype",
      browserRunner: async () => ({
        status: 200, textContent: "Unread", consoleErrors: [], failedRequests: [], a11yViolations: [],
        horizontalOverflow: false, screenshotBuffer: Buffer.from("snap-1"),
      }),
      mutationConfig: {
        targetRelativePath: "src/app.js",
        mutations: [{ id: "m1", find: "2", replace: "0" }],
        runTests: async (dir) => ({ passed: readFileSync(join(dir, "src/app.js"), "utf8").includes("=> 2") }),
      },
      deployConfig: {
        buildFn: async () => ({ ok: true, artifactSha: "b".repeat(64) }),
        deployFn: async () => ({ deploymentId: "d1", url: "https://preview.example.invalid", runningCommitSha: sourceSha }),
        smokeFn: async () => ({ ok: true }),
        healthFn: async () => ({ ok: true }),
        rollbackFn: async () => ({ ok: true }),
      },
      founders: ["ankit", "cofounder"],
      signingKey,
      adapterOptions: {
        fetchImpl: async (_url, init) => {
          const req = JSON.parse(init.body);
          const sys = req.messages.find((m) => m.role === "system")?.content || "";
          const resp = (content, toolCalls = null) => new Response(JSON.stringify({
            id: "p", model: req.model,
            choices: [{ index: 0, finish_reason: toolCalls ? "tool_calls" : "stop", message: toolCalls ? { role: "assistant", tool_calls: toolCalls } : { role: "assistant", content } }],
            usage: { prompt_tokens: 20, completion_tokens: 20, total_tokens: 40 },
          }), { status: 200 });

          if (sys.includes("maya-ai-pm")) return resp(JSON.stringify(discoveryPayload));
          if (sys.includes("arjun-cpto")) return resp(JSON.stringify(archPayload));
          if (sys.includes("iris-design")) return resp(JSON.stringify(designPayload));
          if (sys.includes("dev-coder")) {
            buildStep++;
            if (buildStep === 1) return resp(null, [{ id: "b1", type: "function", function: { name: "read_file", arguments: JSON.stringify({ path: "src/app.js" }) } }]);
            if (buildStep === 2) return resp(null, [{ id: "b2", type: "function", function: { name: "edit_file", arguments: JSON.stringify({ path: "src/app.js", oldText: "0", newText: "2", expectedSha256: sha(before) }) } }]);
            if (buildStep === 3) return resp(null, [{ id: "b3", type: "function", function: { name: "run_command", arguments: JSON.stringify({ executable: process.execPath, args: ["tests/app.test.js"] }) } }]);
            return resp("Implemented unread() => 2 and tests passed.");
          }
          // rex-reviewer independent evaluation
          return resp(JSON.stringify({
            verdict: "pass", score: 96,
            criteria: [{ id: "AC-1", verdict: "pass", evidenceHash: sha(after) }],
            hardGates: { noTamper: true, testsPassed: true },
            defects: [], summary: "Verified.",
          }));
        },
      },
    });

    assert.equal(res.ok, true, res.reason);
    assert.equal(res.discoveryScore, 100);
    assert.equal(res.browserCheck.ok, true);
    assert.equal(res.mutationResult.mutationScore, 100);
    assert.equal(res.lanePlan.dispatched.length, 2);
    assert.equal(res.evaluationReceipt.payload.evaluator.independentFamilyVerified, true);
    assert.equal(res.releaseResult.status, "verified");
    assert.equal(res.founderDecisions.ankit.packetDigest, res.founderDecisions.cofounder.packetDigest);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
