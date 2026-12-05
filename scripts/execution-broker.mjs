// Autonomous model execution broker (P0-A1).
// Coordinates intelligent route selection, provider-neutral inference, controlled
// tool execution, idempotent recovery checkpoints, and trusted receipt creation.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { selectIntelligentModel } from "./model-selector.mjs";
import { createExecutionAdapter } from "./execution-adapter.mjs";
import { createToolBroker } from "./tool-broker.mjs";
import { createExecutionReceipt, canonicalHash } from "./execution-receipts.mjs";
import { selectCapabilityPacks, renderCapabilityPackPrompt } from "./capability-packs.mjs";

const sha256 = (x) => createHash("sha256").update(x).digest("hex");

function normalizeActionKey(toolName, args) {
  return `${toolName}:${sha256(JSON.stringify(args || {}))}`;
}

export async function runExecutionBroker({
  task,
  stage,
  role,
  seat = "",
  runId = "local-1",
  attempt = 1,
  sourceSha = "",
  baseSha = "",
  routes = [],
  credentials = {},
  userOptions = {},
  builderRoute = null,
  dataClass = "public-source-and-synthetic-only",
  toolPolicy,
  toolCapabilities = {},
  adapterOptions = {},
  recordProviderPauses = false,
  maxRounds = 12,
  maxTokensPerTurn = 4096,
  tokenBudget = 60000,
  wallTimeoutMs = 300000,
  signingKey = "",
  checkpoint = null,
  onCheckpoint = null,
  onEvent = null,
  explicitCapabilityPacks = [],
} = {}) {
  if (typeof task !== "string" || !task.trim()) throw new Error("Task prompt is required");
  if (typeof stage !== "string" || !stage.startsWith("ai:")) throw new Error("Valid stage is required");
  if (typeof role !== "string" || !role.trim()) throw new Error("Valid role is required");

  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();
  const taskDigest = sha256(task);

  const selection = selectIntelligentModel({
    role,
    stage,
    routes,
    userOptions,
    builderRoute,
    dataClass,
  });

  if (!selection.ok || !selection.selected) {
    throw new Error(selection.reason || "No eligible model route selected");
  }

  const candidates = selection.fallbackChain.filter(candidate =>
    candidate.id === selection.selected.id ||
    (selection.selected.engine === "free" && candidate.engine === "free" && candidate.billingMode === "free-zero-charge"));
  let route = candidates[0];
  let routeIndex = 0;
  const routeTransitions = [];
  const rateLimitedProviders = new Set();
  const adapter = createExecutionAdapter(adapterOptions);
  const broker = createToolBroker(toolPolicy, toolCapabilities);
  const schemas = broker.toolSchemas();

  const capabilityPacks = selectCapabilityPacks({ role, stage, task, explicitPacks: explicitCapabilityPacks });
  const capabilityPrompt = renderCapabilityPackPrompt(capabilityPacks);

  const completedActions = new Set(Array.isArray(checkpoint?.completedActions) ? checkpoint.completedActions : []);
  const messages = [
    {
      role: "system",
      content: [
        `You are ${role} executing stage ${stage}${seat ? ` (${seat} seat)` : ""}.`,
        "Use only the provided controlled tools to inspect files, run tests, edit authorized files, and verify outcomes.",
        "Never fabricate file contents, command exits, or test results. Read a file before editing it.",
        "Challenge incomplete or contradictory predecessor requirements explicitly.",
        "When finished and verified, provide a clear final summary with exact evidence.",
        ...(capabilityPrompt ? [capabilityPrompt] : []),
      ].join(" "),
    },
    { role: "user", content: task },
  ];

  let totalInput = 0;
  let totalOutput = 0;
  let totalTokens = 0;
  let observedModel = "UNKNOWN";
  let finalText = "";
  let status = "failed";
  let pauseReason = "";
  let retryAfterSeconds = null;

  rounds: for (let round = 0; round < maxRounds; round++) {
    if (Date.now() - startedAtMs > wallTimeoutMs) {
      status = "paused";
      pauseReason = "wall-timeout";
      break;
    }
    if (totalTokens + maxTokensPerTurn > tokenBudget && round > 0) {
      status = "paused";
      pauseReason = "token-budget";
      break;
    }

    const finalizing = round === maxRounds - 1;
    const roundTools = finalizing ? [] : schemas;
    const roundMessages = finalizing
      ? [...messages, { role: "user", content: "Final turn: stop calling tools and provide your complete verified final response." }]
      : messages;

    let response;
    while (!response) {
      onEvent?.({ type: "model_turn_started", round, model: route.id, finalizing });
      try {
        response = await adapter.invoke({
          route,
          apiKey: route.apiKeyRequired ? (credentials[route.provider] || route.apiKey || "") : "",
          messages: roundMessages,
          tools: roundTools,
          maxTokens: maxTokensPerTurn,
          reasoningEffort: userOptions.reasoningEffort || route.reasoningEffort || "",
        });
      } catch (err) {
        const reason = err?.status === 429 ? "quota"
          : err?.code === "PROVIDER_TRANSPORT" ? "transport"
          : err?.status >= 500 && err.status < 600 ? "provider-unavailable"
          : "provider-rejected";
        const transient = reason !== "provider-rejected";
        status = transient ? "paused" : "failed";
        const retryAfter = Number.isSafeInteger(err?.retryAfterSeconds) && err.retryAfterSeconds >= 0
          ? err.retryAfterSeconds : null;
        if (reason === "quota") rateLimitedProviders.add(route.provider);
        onEvent?.({ type: "model_turn_failed", round, status, reason, retryAfterSeconds: retryAfter });
        // Inference failure has no tool effects in the current turn. Reuse its messages
        // only on a different eligible route and never call a rate-limited provider again.
        const nextIndex = transient && Date.now() - startedAtMs < wallTimeoutMs
          ? candidates.findIndex((candidate, index) => index > routeIndex &&
              !rateLimitedProviders.has(candidate.provider) &&
              (round === 0 || ((route.apiFormat || "openai_chat") === "openai_chat" &&
                (candidate.apiFormat || "openai_chat") === "openai_chat")))
          : -1;
        if (nextIndex < 0) {
          if (!transient || !recordProviderPauses) {
            throw Object.assign(new Error(err?.message || "Model invocation failed"), {
              status: err?.status, executionStatus: status,
            });
          }
          pauseReason = reason;
          retryAfterSeconds = retryAfter;
          break rounds;
        }
        const nextRoute = candidates[nextIndex];
        const transition = { from: route.id, to: nextRoute.id, round, reason };
        routeTransitions.push(transition);
        onEvent?.({ type: "model_route_changed", ...transition });
        routeIndex = nextIndex;
        route = nextRoute;
        observedModel = "UNKNOWN";
      }
    }

    observedModel = response.observedModel || observedModel;
    pauseReason = "";
    if (Number.isFinite(response.usage?.inputTokens)) totalInput += response.usage.inputTokens;
    if (Number.isFinite(response.usage?.outputTokens)) totalOutput += response.usage.outputTokens;
    if (Number.isFinite(response.usage?.totalTokens)) totalTokens += response.usage.totalTokens;

    onEvent?.({
      type: "model_turn_completed",
      round,
      observedModel,
      toolCalls: response.toolCalls.length,
      usage: response.usage,
    });

    if (!response.toolCalls.length || finalizing) {
      finalText = response.text || "";
      status = finalText.trim() ? "completed" : "failed";
      break;
    }

    messages.push({
      role: "assistant",
      content: response.text || null,
      tool_calls: response.toolCalls.map((tc) => ({
        id: tc.id,
        type: "function",
        function: { name: tc.name, arguments: JSON.stringify(tc.arguments || {}) },
      })),
    });

    for (const tc of response.toolCalls) {
      const actionKey = normalizeActionKey(tc.name, tc.arguments);
      let toolResult;
      if (["write_file", "edit_file", "create_or_update_pr", "capture_artifact"].includes(tc.name) && completedActions.has(actionKey)) {
        toolResult = { ok: true, skippedDuplicate: true, note: "Action already verified in prior checkpoint" };
      } else {
        toolResult = await broker.execute(tc.name, tc.arguments);
        if (toolResult.ok && ["write_file", "edit_file", "create_or_update_pr", "capture_artifact"].includes(tc.name)) {
          completedActions.add(actionKey);
          onCheckpoint?.({
            stage,
            role,
            round,
            completedActions: [...completedActions],
            audit: broker.audit(),
          });
        }
      }
      onEvent?.({ type: "tool_executed", round, tool: tc.name, ok: toolResult.ok });
      messages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(toolResult),
      });
    }
  }

  const audit = broker.audit();
  const artifacts = [];
  for (const w of audit.writes) {
    const abs = join(toolPolicy.workspaceRoot, w.path);
    const bytes = readFileSync(abs);
    artifacts.push({ path: w.path, sha256: sha256(bytes) });
  }
  for (const a of audit.artifacts) {
    artifacts.push({ path: `artifact:${a.name}`, sha256: a.sha256 });
  }

  const completedAtMs = Date.now();
  const receipt = createExecutionReceipt({
    receiptId: `exec-${runId}-${attempt}-${taskDigest.slice(0, 8)}`,
    runId: String(runId),
    attempt,
    sourceSha,
    baseSha,
    stage,
    role,
    seat,
    taskDigest,
    engine: route.engine || "free",
    provider: route.provider,
    requestedModel: route.modelId,
    observedModel,
    modelFamily: route.modelFamily || "",
    billingMode: route.billingMode || (route.engine === "free" ? "free-zero-charge" : "user-subscription"),
    routeReceiptHash: route.routeReceiptHash || "",
    routeTransitions,
    usage: {
      inputTokens: totalInput || null,
      outputTokens: totalOutput || null,
      totalTokens: totalTokens || null,
      cost: null,
    },
    toolAudit: audit,
    artifacts,
    diffDigest: canonicalHash(audit.writes),
    verification: {
      testsPassed: audit.testsPassed,
      checks: audit.entries.filter((e) => e.tool === "run_command").map((e) => ({ ok: e.ok, resultDigest: e.resultDigest })),
    },
    finalResponseSha256: sha256(finalText),
    status,
    pauseReason: status === "paused" ? (pauseReason || "unknown") : "",
    retryAfterSeconds,
    startedAt,
    completedAt: new Date(completedAtMs).toISOString(),
    durationMs: completedAtMs - startedAtMs,
  }, { signingKey });

  return {
    status,
    pauseReason: status === "paused" ? (pauseReason || "unknown") : "",
    route,
    selection,
    capabilityPacks: capabilityPacks.map((p) => p.id),
    finalText,
    receipt,
    audit,
    completedActions: [...completedActions],
  };
}
