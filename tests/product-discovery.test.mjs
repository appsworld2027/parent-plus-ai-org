import test from "node:test";
import assert from "node:assert/strict";
import { decideResearchMode, validateDiscoveryDeliverable } from "../scripts/product-discovery.mjs";

test("product-discovery: chooses research vs deterministic mode and rejects thin sentence-to-PRD output", () => {
  const research = decideResearchMode({
    idea: "Launch a new B2B pricing tier competing with Linear and Jira",
    hasMarketCompetitorUnknowns: true,
    involvesMonetizationOrPricing: true,
  });
  assert.equal(research.mode, "research-required");

  const deterministic = decideResearchMode({
    idea: "Fix unread message counter race condition in Parent Home",
    isInternalBugOrDeterministicRefactor: true,
  });
  assert.equal(deterministic.mode, "deterministic-sufficient");

  const thin = validateDiscoveryDeliverable({
    productRequirements: { acceptanceCriteria: ["AC-1 works"] },
  });
  assert.equal(thin.ok, false);
  assert.ok(thin.missingFields.length >= 9);

  const complete = validateDiscoveryDeliverable({
    opportunityAssessment: { businessOpportunity: "Reduce missed parent alerts by 40%", monetizationModel: "Included in Plus tier" },
    customerProblemAnalysis: {
      targetSegments: ["Busy parents of 2+ students"],
      painPoints: ["Unread alerts silently cleared when Home opens"],
      problemStatement: "Parents lose track of unread coach messages because mounting Home marks all threads read.",
    },
    competitiveLandscape: {
      researchMode: "deterministic-sufficient",
      alternatives: [{ name: "Manual thread badge", gap: "No per-thread isolation" }],
    },
    productStrategy: { differentiation: "Explicit read receipts only on deliberate thread open" },
    solutionAlternatives: [
      { name: "Option A: Explicit open-thread markRead", pros: ["Simple"], cons: ["Needs view tracking"] },
      { name: "Option B: Unread filter banner", pros: ["Visible"], cons: ["Extra UI chrome"] },
    ],
    recommendedSolution: { choice: "Option A", rationale: "Lowest friction, preserves intent." },
    mvpScope: {
      inScope: ["Stop auto-marking read on Home mount", "Mark read when thread opened"],
      nonGoals: ["Push notification redesign"],
      roadmapPhases: ["Phase 1: Read-intent fix", "Phase 2: Unread filter"],
    },
    productRequirements: {
      userJourneys: ["Parent opens Home -> sees 2 unread threads -> opens 1 -> count becomes 1"],
      functional: ["GET /threads returns unreadCount", "POST /threads/:id/read marks single thread"],
      nonFunctional: ["p95 < 150ms", "Idempotent mark-read"],
      acceptanceCriteria: ["AC-1: Home mount does not mark threads read", "AC-2: Opening thread decrements unread count by 1"],
      edgeCases: ["Offline retry on mark-read", "Multi-device concurrent read"],
    },
    successMetrics: { primaryMetric: "7-day message read accuracy >= 99%", guardrailMetric: "Home load latency < 300ms" },
    assumptionsAndRisks: {
      challengedAssumptions: ["Assumed users want silent auto-read on scroll — rejected"],
      unresolvedRisks: ["Legacy cached clients may still call old endpoint"],
    },
  });
  assert.equal(complete.ok, true);
  assert.equal(complete.score, 100);
});
