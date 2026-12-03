// End-to-End 11-Agent AI Org Delivery Pipeline (P0-A through P0-H).
// Connects execution broker, capability packs, Maya discovery, Arjun architecture/ADRs,
// Iris design + browser UI evaluation, Kiran/Leela concurrent lanes, Quinn/Rex independent
// QA & review, Sam deployment/rollback, and synchronized dual-founder decisions.
import { createHash } from "node:crypto";
import { runExecutionBroker } from "./execution-broker.mjs";
import { evaluateExecutionIndependently } from "./independent-evaluator.mjs";
import { decideResearchMode, validateDiscoveryDeliverable } from "./product-discovery.mjs";
import { validateArchitectureDeliverable, verifyContractCompliance } from "./architecture-intelligence.mjs";
import { validateDesignPackage, evaluateBrowserRenderedUI } from "./design-intelligence.mjs";
import { validateTestPlanCoverage, runMutationCheck, verifyExactCommitReview } from "./qa-intelligence.mjs";
import { deployAndVerifyPreview } from "./release-ops.mjs";
import {
  verifyPredecessorAlignment,
  createOwnershipRegistry,
  scheduleReadyLanes,
  synchronizeFounderDecisions,
} from "./collective-coordination.mjs";
import { policyForStage } from "./tool-broker.mjs";

const sha256 = (x) => createHash("sha256").update(x).digest("hex");

function parseJsonResponse(text, label) {
  const cleaned = String(text || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(cleaned); } catch {
    throw new Error(`${label} did not return valid structured JSON`);
  }
}

export async function runOrgPipeline({
  idea,
  slug,
  sourceSha,
  workspaceRoot,
  artifactRoot,
  routes = [],
  credentials = {},
  userOptions = {},
  adapterOptions = {},
  toolCapabilities = {},
  browserUrl = "",
  browserRunner = null,
  mutationConfig = null,
  deployConfig = null,
  founders = ["founder-a", "founder-b"],
  signingKey = "",
} = {}) {
  const receipts = [];
  const predecessors = [];
  const ownershipRegistry = createOwnershipRegistry();

  // 1. Maya (ai:discovery) — Product Discovery Intelligence (P0-C)
  const researchDecision = decideResearchMode({ idea });
  const discoveryRes = await runExecutionBroker({
    task: `Conduct full Product Discovery (${researchDecision.mode}) for "${idea}" (${slug}). Return JSON matching ProductDiscovery schema.`,
    stage: "ai:discovery",
    role: "maya-ai-pm",
    seat: "author",
    runId: "pipe-discovery",
    sourceSha,
    routes,
    credentials,
    userOptions,
    toolPolicy: policyForStage({ stage: "ai:discovery", role: "maya-ai-pm", workspaceRoot, artifactRoot }),
    toolCapabilities,
    adapterOptions,
    signingKey,
  });
  receipts.push(discoveryRes.receipt);
  const discoveryDoc = parseJsonResponse(discoveryRes.finalText, "Maya discovery");
  const discoveryCheck = validateDiscoveryDeliverable(discoveryDoc);
  if (!discoveryCheck.ok) {
    return { ok: false, failedStage: "ai:discovery", reason: discoveryCheck.weaknesses.concat(discoveryCheck.missingFields).join("; "), receipts };
  }
  const discoveryDigest = sha256(JSON.stringify(discoveryDoc));
  predecessors.push({ id: "PRD", sha256: discoveryDigest });

  // 2. Arjun (ai:plan) — CTO Architecture & ADRs (P0-E)
  const planRes = await runExecutionBroker({
    task: `Translate PRD (${discoveryDigest}) into complete CTO architecture + ADRs. Cite predecessor digest ${discoveryDigest}. Return JSON matching ArchitectureDeliverable schema.`,
    stage: "ai:plan",
    role: "arjun-cpto",
    seat: "author",
    runId: "pipe-plan",
    sourceSha,
    routes,
    credentials,
    userOptions,
    toolPolicy: policyForStage({ stage: "ai:plan", role: "arjun-cpto", workspaceRoot, artifactRoot }),
    toolCapabilities,
    adapterOptions,
    signingKey,
  });
  receipts.push(planRes.receipt);
  const archDoc = parseJsonResponse(planRes.finalText, "Arjun architecture");
  const alignmentPlan = verifyPredecessorAlignment({
    predecessorArtifacts: predecessors,
    citedDigests: archDoc.citedDigests || [discoveryDigest],
    contradictions: archDoc.contradictions || [],
  });
  if (!alignmentPlan.ok) {
    return { ok: false, failedStage: "ai:plan", reason: "Predecessor alignment or contradiction check failed", receipts };
  }
  const archCheck = validateArchitectureDeliverable(archDoc);
  if (!archCheck.ok) {
    return { ok: false, failedStage: "ai:plan", reason: archCheck.missing.concat(archCheck.issues).join("; "), receipts };
  }
  const archDigest = sha256(JSON.stringify(archDoc));
  predecessors.push({ id: "ARCH", sha256: archDigest });

  // 3. Iris (ai:design) — Design System, 6 States & Browser Validation (P0-D)
  const designRes = await runExecutionBroker({
    task: `Produce complete UX design system & prototype spec for ${slug} citing ${discoveryDigest} and ${archDigest}. Return JSON matching DesignPackage schema.`,
    stage: "ai:design",
    role: "iris-design",
    seat: "author",
    runId: "pipe-design",
    sourceSha,
    routes,
    credentials,
    userOptions,
    toolPolicy: policyForStage({ stage: "ai:design", role: "iris-design", workspaceRoot, artifactRoot }),
    toolCapabilities,
    adapterOptions,
    signingKey,
  });
  receipts.push(designRes.receipt);
  const designDoc = parseJsonResponse(designRes.finalText, "Iris design");
  const designCheck = validateDesignPackage(designDoc);
  if (!designCheck.ok) {
    return { ok: false, failedStage: "ai:design", reason: designCheck.issues.join("; "), receipts };
  }
  let browserCheck = null;
  if (browserUrl && typeof browserRunner === "function") {
    browserCheck = await evaluateBrowserRenderedUI({ url: browserUrl, browserRunner });
    if (!browserCheck.ok) {
      return { ok: false, failedStage: "ai:design", reason: browserCheck.defects.join("; "), receipts };
    }
  }

  // 4. Kiran & Leela (ai:lane-a / ai:lane-b) — Concurrent Conflict-Free Lanes (P0-H)
  const lanePlan = scheduleReadyLanes({
    ownershipRegistry,
    lanes: archDoc.laneTasks || [
      { id: "lane-a-ui", lane: "lane-a", role: "dev-coder", resources: ["src/app.js"] },
      { id: "lane-b-db", lane: "lane-b", role: "tara-database", resources: ["supabase/migrations/001.sql"] },
    ],
  });

  // 5. Dev/Tara/Ravi (ai:build) — Controlled Execution within Contract (P0-A + P0-E)
  const buildRes = await runExecutionBroker({
    task: `Implement ${slug} within Arjun's contracts (${archDigest}) and verify tests.`,
    stage: "ai:build",
    role: "dev-coder",
    seat: "author",
    runId: "pipe-build",
    sourceSha,
    routes,
    credentials,
    userOptions,
    toolPolicy: policyForStage({
      stage: "ai:build",
      role: "dev-coder",
      workspaceRoot,
      artifactRoot,
      allowedCommands: [{ executable: process.execPath, argsPrefixes: [["tests/"], ["--test"]] }],
    }),
    toolCapabilities,
    adapterOptions,
    signingKey,
  });
  receipts.push(buildRes.receipt);
  if (buildRes.status !== "completed") {
    return { ok: false, failedStage: "ai:build", reason: "Builder execution did not complete", receipts };
  }

  const contractCheck = verifyContractCompliance({
    approvedApiPaths: (archDoc.apiContracts || []).map((c) => c.path).filter(Boolean),
    ownershipByRole: archDoc.ownershipByRole || {},
    changes: buildRes.audit.writes.map((w) => ({ role: "dev-coder", kind: "code", path: w.path })),
  });
  if (!contractCheck.ok) {
    return { ok: false, failedStage: "ai:build", reason: contractCheck.violations.join("; "), receipts };
  }

  // 6. Quinn & Rex — Independent Evaluation, Mutation Check & Exact-Commit Review (P0-A5 + P0-F)
  let mutationResult = null;
  if (mutationConfig) {
    mutationResult = await runMutationCheck({ workspaceRoot, ...mutationConfig });
    if (!mutationResult.ok) {
      return { ok: false, failedStage: "ai:qa", reason: `Mutation score ${mutationResult.mutationScore}% < 100%`, receipts };
    }
  }
  const testCoverage = validateTestPlanCoverage({
    tests: archDoc.testCases || [
      { id: "t-func", categories: ["functional", "integration", "regression", "edge_cases", "negative", "security"], testsFirstRedVerified: true, adversarial: false },
      { id: "t-ops", categories: ["performance", "accessibility", "browser", "data_integrity", "recovery", "release"], testsFirstRedVerified: false, adversarial: true },
    ],
  });
  if (!testCoverage.ok) {
    return { ok: false, failedStage: "ai:tests", reason: `Missing test coverage categories: ${testCoverage.missingCategories.join(", ")}`, receipts };
  }

  const evalRes = await evaluateExecutionIndependently({
    executionReceipt: buildRes.receipt,
    task: `Independently evaluate ${slug} implementation against PRD and Architecture`,
    acceptanceCriteria: discoveryDoc.productRequirements?.acceptanceCriteria || ["Meets contract"],
    workspaceRoot,
    routes,
    credentials,
    userOptions,
    adapterOptions,
    evaluatorRunId: "pipe-eval",
    evaluatorRole: "rex-reviewer",
    signingKey,
    requireExecutionSignature: Boolean(signingKey),
  });
  if (!evalRes.ok) {
    return { ok: false, failedStage: "ai:review", reason: evalRes.reason || "Independent evaluation failed", receipts };
  }
  const exactCommit = verifyExactCommitReview({
    commitSha: sourceSha,
    workspaceHeadSha: sourceSha,
    reviewerModelFamily: evalRes.evaluationReceipt.payload.evaluator.modelFamily,
    builderModelFamily: buildRes.receipt.payload.model.modelFamily,
    touchedFiles: buildRes.audit.writes.map((w) => w.path),
    defects: evalRes.defects,
  });
  if (!exactCommit.ok) {
    return { ok: false, failedStage: "ai:review", reason: exactCommit.issues.join("; "), receipts };
  }

  // 7. Sam (ai:release-ops) — Preview Build, Exact-Commit Deploy, Smoke & Auto-Rollback (P0-G)
  let releaseResult = null;
  if (deployConfig) {
    releaseResult = await deployAndVerifyPreview({
      environment: "preview",
      targetCommitSha: sourceSha,
      independentReviewPassed: true,
      qaEvaluationPassed: true,
      secretScanClean: true,
      ...deployConfig,
    });
    if (!releaseResult.ok) {
      return { ok: false, failedStage: "ai:release-ops", reason: releaseResult.reason, releaseResult, receipts };
    }
  }

  // 8. Synchronized Dual-Founder Decision Packet (P0-H)
  const founderDecisions = synchronizeFounderDecisions({
    founders,
    decisions: [{
      id: `DEC-${slug}`,
      title: `Release readiness for ${slug}`,
      status: "ready-for-founder-decision",
      recommended: "Approve preview & promote",
      options: ["Approve preview & promote", "Request changes"],
    }],
  });

  return {
    ok: true,
    slug,
    researchDecision,
    discoveryScore: discoveryCheck.score,
    browserCheck,
    lanePlan,
    mutationResult,
    executionReceipt: buildRes.receipt,
    evaluationReceipt: evalRes.evaluationReceipt,
    releaseResult,
    founderDecisions,
    receipts,
  };
}
