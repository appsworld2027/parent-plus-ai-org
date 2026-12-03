// Controller-isolated standard worker runner (P0-A7).
// Keeps provider credentials strictly inside controller broker memory,
// runs bounded tasks via tool-broker + execution-broker, persists recovery
// checkpoints, and emits a verifiable execution receipt.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { runExecutionBroker } from "./execution-broker.mjs";
import { policyForStage } from "./tool-broker.mjs";
import { createRecoveryStore, reconcileRecoveryState } from "./recovery-engine.mjs";
import { STANDARD_EXECUTION_HOLD_REASON } from "./agent-router.mjs";

function assertStandardRuntimeAdmission() {
  // There is no trusted controller/admission implementation on current main.
  // A caller-provided ledger (or a present script) cannot confer this authority.
  throw new Error(STANDARD_EXECUTION_HOLD_REASON);
}

const PROVIDER_BASE_URLS = Object.freeze({
  groq: "https://api.groq.com/openai/v1",
  kilo: "https://ai-gateway.kilo.ai/api/v1",
  openrouter: "https://openrouter.ai/api/v1",
  nvidia: "https://integrate.api.nvidia.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  ollama: "http://127.0.0.1:11434/v1",
});

export function buildRoutesFromEligibility(eligibility = {}, routeInfo = {}) {
  const routes = [];
  for (const r of eligibility.eligibleRoutes || []) {
    if (!r?.id || !r.provider || !r.modelId) continue;
    routes.push({
      id: r.id,
      engine: "free",
      provider: r.provider,
      modelId: r.modelId,
      modelFamily: r.modelFamily || "",
      baseUrl: r.baseUrl || PROVIDER_BASE_URLS[r.provider] || "",
      apiFormat: r.apiFormat || "openai_chat",
      billingMode: "free-zero-charge",
      apiKeyRequired: r.apiKeyRequired !== false,
      trialOnly: r.trialOnly === true || r.qualificationOnly === true,
      dataClass: r.dataClass || "public-source-and-synthetic-only",
      routeReceiptHash: r.nativeReceiptSha256 || r.receiptSha256 || "",
      available: true,
    });
  }
  if (!routes.length && routeInfo.free_model && routeInfo.free_provider) {
    const modelId = routeInfo.free_model.slice(routeInfo.free_provider.length + 1);
    const baseUrl = PROVIDER_BASE_URLS[routeInfo.free_provider];
    if (baseUrl) {
      routes.push({
        id: routeInfo.free_model,
        engine: "free",
        provider: routeInfo.free_provider,
        modelId,
        modelFamily: routeInfo.free_model_family || "",
        baseUrl,
        apiFormat: "openai_chat",
        billingMode: "free-zero-charge",
        apiKeyRequired: true,
        available: true,
      });
    }
  }
  return routes;
}

export async function runStandardWorker({
  task,
  stage,
  role,
  seat = "",
  itemNumber = "1",
  runId = "local-1",
  attempt = 1,
  sourceSha = "",
  runtimeTarget = "default",
  workspaceRoot,
  artifactDir,
  routes = [],
  credentials = {},
  userOptions = {},
  admissionPath = "",
  requireAdmittedRole = true,
  signingKey = "",
  adapterOptions = {},
  toolCapabilities = {},
  maxRounds = 16,
} = {}) {
  // Only deterministic controller tests may expressly opt out and inject their transport.
  // Real CLI/runtime paths cannot opt out; no default live transport is reachable.
  if (requireAdmittedRole !== false || typeof adapterOptions.fetchImpl !== "function") {
    assertStandardRuntimeAdmission();
  }

  mkdirSync(artifactDir, { recursive: true });
  const checkpointStore = createRecoveryStore(join(artifactDir, "recovery-checkpoints.json"));
  const cpKey = checkpointStore.checkpointKey({ item: itemNumber, stage, target: runtimeTarget });
  const priorCheckpoint = checkpointStore.load(cpKey);
  const reconciliation = reconcileRecoveryState({ checkpoint: priorCheckpoint, workspaceRoot });
  if (!reconciliation.canResume) {
    return {
      ok: false,
      status: "blocked",
      reason: reconciliation.reason,
      reconciliation,
    };
  }

  const toolPolicy = policyForStage({
    stage,
    role,
    workspaceRoot,
    artifactRoot: artifactDir,
    allowedCommands: [
      { executable: process.execPath, argsPrefixes: [["--test"], ["scripts/"], ["tests/"], ["test/"]] },
      { executable: "npm", argsPrefixes: [["test"], ["run", "test"], ["run", "check"]] },
    ],
    maxCalls: 60,
  });

  const brokerResult = await runExecutionBroker({
    task,
    stage,
    role,
    seat,
    runId,
    attempt,
    sourceSha,
    routes,
    credentials,
    userOptions,
    toolPolicy,
    toolCapabilities,
    adapterOptions,
    maxRounds,
    signingKey,
    checkpoint: priorCheckpoint
      ? { ...priorCheckpoint, completedActions: reconciliation.skipActionKeys }
      : null,
    onCheckpoint: (cp) => {
      checkpointStore.save(cpKey, {
        runId,
        attempt,
        stage,
        completedActions: cp.completedActions,
        writes: cp.audit.writes,
      });
    },
  });

  const receiptPath = join(artifactDir, "execution-receipt.json");
  writeFileSync(receiptPath, JSON.stringify(brokerResult.receipt, null, 2) + "\n", { mode: 0o600 });
  const reportPath = join(artifactDir, "standard-report.md");
  const pauseReport = [
    "Execution paused before completion; no final agent deliverable was produced.",
    `Reason: ${brokerResult.pauseReason || "unknown"}.`,
    `Observed route: ${brokerResult.receipt.payload.model.provider}/${brokerResult.receipt.payload.model.observedModel}.`,
    `Usage: ${brokerResult.receipt.payload.usage.totalTokens ?? "unknown"} tokens.`,
    `Tool calls: ${brokerResult.receipt.payload.toolAudit.callCount}; writes: ${brokerResult.receipt.payload.toolAudit.writes.length}.`,
    "Do not treat this attempt as completed. Reconcile the exact receipt and resume with a bounded packet.",
  ].join("\n");
  const reportText = brokerResult.finalText || (brokerResult.status === "paused" ? pauseReport : "");
  writeFileSync(reportPath, reportText + "\n", { mode: 0o600 });

  if (brokerResult.status === "completed") {
    checkpointStore.clear(cpKey);
  }

  return {
    ok: brokerResult.status === "completed",
    status: brokerResult.status,
    pauseReason: brokerResult.pauseReason || "",
    route: brokerResult.route,
    finalText: brokerResult.finalText,
    receipt: brokerResult.receipt,
    receiptPath,
    reportPath,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    assertStandardRuntimeAdmission(); // before reading task, routes, or credential files
    const routeFile = process.argv[2] || "/tmp/route.json";
    const eligibilityFile = process.argv[3] || "/tmp/provider-eligibility.json";
    const credentialsFile = process.argv[4] || "";
    const promptFile = process.argv[5] || "/tmp/standard-prompt.md";
    const artifactDir = process.env.AI_ORG_ARTIFACT_DIR || "/tmp/agent-logs";

    const routeInfo = JSON.parse(readFileSync(routeFile, "utf8"));
    const eligibility = existsSync(eligibilityFile) ? JSON.parse(readFileSync(eligibilityFile, "utf8")) : {};
    const credentials = credentialsFile && existsSync(credentialsFile)
      ? JSON.parse(readFileSync(credentialsFile, "utf8"))
      : {};
    const task = readFileSync(promptFile, "utf8");
    const candidateIds = new Set(routeInfo.free_worker_candidates || []);
    const routes = buildRoutesFromEligibility(eligibility, routeInfo).filter(route =>
      candidateIds.has(route.id) && route.trialOnly !== true &&
      (!route.apiKeyRequired || Boolean(credentials[route.provider])));

    const result = await runStandardWorker({
      task,
      stage: routeInfo.stage,
      role: routeInfo.role,
      seat: routeInfo.seat || "",
      itemNumber: process.env.NUMBER || "1",
      runId: process.env.GITHUB_RUN_ID || "1",
      attempt: Number(process.env.GITHUB_RUN_ATTEMPT || 1),
      sourceSha: process.env.GITHUB_SHA || "",
      runtimeTarget: process.env.RUNTIME_TARGET || "default",
      workspaceRoot: process.env.GITHUB_WORKSPACE || process.cwd(),
      artifactDir,
      routes,
      credentials,
      userOptions: {
        requestedModel: routeInfo.free_model || "",
        allowUserEngines: false,
        allowPaidFallback: false,
      },
      signingKey: process.env.AI_ORG_RECEIPT_HMAC_KEY || "",
    });

    const workerResult = { exitCode: result.ok ? 0 : 1, kind: result.ok ? "completed" : result.status };
    if (result.status === "paused") workerResult.pauseReason = result.pauseReason || "unknown";
    writeFileSync(
      join(artifactDir, "worker-result.json"),
      JSON.stringify(workerResult) + "\n",
      { mode: 0o600 }
    );
    if (!result.ok) process.exitCode = 1;
  })().catch((err) => {
    console.error("::error::" + (err?.message || "Standard worker failed"));
    process.exitCode = 1;
  });
}
