// Product Discovery Intelligence Framework for Maya (P0-C).
// Ensures every substantial idea undergoes full product discovery rather than
// mechanically converting a sentence into a thin PRD.

export const REQUIRED_DISCOVERY_SECTIONS = Object.freeze([
  "opportunityAssessment",
  "customerProblemAnalysis",
  "competitiveLandscape",
  "productStrategy",
  "solutionAlternatives",
  "recommendedSolution",
  "mvpScope",
  "productRequirements",
  "successMetrics",
  "assumptionsAndRisks",
]);

export function decideResearchMode({
  idea = "",
  hasMarketCompetitorUnknowns = false,
  involvesMonetizationOrPricing = false,
  isInternalBugOrDeterministicRefactor = false,
} = {}) {
  const lower = String(idea).toLowerCase();
  if (isInternalBugOrDeterministicRefactor && !hasMarketCompetitorUnknowns && !involvesMonetizationOrPricing) {
    return {
      mode: "deterministic-sufficient",
      reason: "Internal workflow/bug scope with known requirements; deterministic repo & feedback analysis suffices.",
    };
  }
  const signals = [];
  if (hasMarketCompetitorUnknowns || /\b(market|competitor|alternative|category|launch|new product|b2b|saas)\b/.test(lower)) {
    signals.push("competitive-and-market-context");
  }
  if (involvesMonetizationOrPricing || /\b(pric|monetiz|tier|subscription|billing|revenue)\b/.test(lower)) {
    signals.push("monetization-benchmarks");
  }
  if (signals.length > 0) {
    return {
      mode: "research-required",
      signals,
      reason: `External/market signals present (${signals.join(", ")}); conduct structured competitive and user research before locking strategy.`,
    };
  }
  return {
    mode: "deterministic-sufficient",
    signals: [],
    reason: "Bounded product enhancement with clear internal evidence; deterministic discovery analysis is sufficient.",
  };
}

const nonempty = (v) => typeof v === "string" && v.trim().length > 0;

export function validateDiscoveryDeliverable(doc = {}) {
  const missingFields = [];
  const weaknesses = [];

  for (const key of REQUIRED_DISCOVERY_SECTIONS) {
    if (!doc || doc[key] === undefined || doc[key] === null) {
      missingFields.push(key);
    }
  }

  // Validate depth of each section
  if (doc.opportunityAssessment && !nonempty(doc.opportunityAssessment.businessOpportunity)) {
    weaknesses.push("opportunityAssessment.businessOpportunity missing");
  }
  if (doc.customerProblemAnalysis) {
    if (!Array.isArray(doc.customerProblemAnalysis.targetSegments) || doc.customerProblemAnalysis.targetSegments.length < 1) {
      weaknesses.push("customerProblemAnalysis.targetSegments must name target customer segments");
    }
    if (!Array.isArray(doc.customerProblemAnalysis.painPoints) || doc.customerProblemAnalysis.painPoints.length < 1) {
      weaknesses.push("customerProblemAnalysis.painPoints must list concrete pain points");
    }
    if (!nonempty(doc.customerProblemAnalysis.problemStatement)) {
      weaknesses.push("customerProblemAnalysis.problemStatement missing");
    }
  }
  if (doc.competitiveLandscape) {
    if (!["research-required", "deterministic-sufficient"].includes(doc.competitiveLandscape.researchMode)) {
      weaknesses.push("competitiveLandscape.researchMode must state research-required or deterministic-sufficient");
    }
    if (!Array.isArray(doc.competitiveLandscape.alternatives) || doc.competitiveLandscape.alternatives.length < 1) {
      weaknesses.push("competitiveLandscape.alternatives must analyze existing alternatives/competitors");
    }
  }
  if (doc.productStrategy && !nonempty(doc.productStrategy.differentiation)) {
    weaknesses.push("productStrategy.differentiation missing");
  }
  if (!Array.isArray(doc.solutionAlternatives) || doc.solutionAlternatives.length < 2) {
    weaknesses.push("solutionAlternatives must compare at least 2 distinct solution options");
  }
  if (doc.recommendedSolution && (!nonempty(doc.recommendedSolution.choice) || !nonempty(doc.recommendedSolution.rationale))) {
    weaknesses.push("recommendedSolution must specify choice and rationale");
  }
  if (doc.mvpScope) {
    if (!Array.isArray(doc.mvpScope.inScope) || doc.mvpScope.inScope.length < 1) weaknesses.push("mvpScope.inScope required");
    if (!Array.isArray(doc.mvpScope.nonGoals) || doc.mvpScope.nonGoals.length < 1) weaknesses.push("mvpScope.nonGoals required");
    if (!Array.isArray(doc.mvpScope.roadmapPhases) || doc.mvpScope.roadmapPhases.length < 1) weaknesses.push("mvpScope.roadmapPhases required");
  }
  if (doc.productRequirements) {
    if (!Array.isArray(doc.productRequirements.userJourneys) || doc.productRequirements.userJourneys.length < 1) {
      weaknesses.push("productRequirements.userJourneys required");
    }
    if (!Array.isArray(doc.productRequirements.acceptanceCriteria) || doc.productRequirements.acceptanceCriteria.length < 2) {
      weaknesses.push("productRequirements.acceptanceCriteria must include >= 2 testable criteria");
    }
    if (!Array.isArray(doc.productRequirements.edgeCases) || doc.productRequirements.edgeCases.length < 1) {
      weaknesses.push("productRequirements.edgeCases must identify edge cases before implementation");
    }
    if (!Array.isArray(doc.productRequirements.nonFunctional) || doc.productRequirements.nonFunctional.length < 1) {
      weaknesses.push("productRequirements.nonFunctional requirements required");
    }
  }
  if (doc.successMetrics) {
    if (!nonempty(doc.successMetrics.primaryMetric) || !nonempty(doc.successMetrics.guardrailMetric)) {
      weaknesses.push("successMetrics must define primaryMetric and guardrailMetric");
    }
  }
  if (doc.assumptionsAndRisks) {
    if (!Array.isArray(doc.assumptionsAndRisks.challengedAssumptions) || doc.assumptionsAndRisks.challengedAssumptions.length < 1) {
      weaknesses.push("assumptionsAndRisks.challengedAssumptions must challenge founding assumptions");
    }
    if (!Array.isArray(doc.assumptionsAndRisks.unresolvedRisks) || doc.assumptionsAndRisks.unresolvedRisks.length < 1) {
      weaknesses.push("assumptionsAndRisks.unresolvedRisks required");
    }
  }

  const totalChecks = REQUIRED_DISCOVERY_SECTIONS.length + 14;
  const failures = missingFields.length + weaknesses.length;
  const score = Math.max(0, Math.round(((totalChecks - failures) / totalChecks) * 100));

  return {
    ok: missingFields.length === 0 && weaknesses.length === 0,
    score,
    missingFields,
    weaknesses,
  };
}
