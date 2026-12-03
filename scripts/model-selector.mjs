// Capability-based intelligent model selector across qualified free providers
// and user-configured engines/options (P0-A1/A2/H).
// Enforces distinct model families for independent reviewers and no silent paid fallback.

export const ROLE_CAPABILITY_PROFILES = Object.freeze({
  "maya-ai-pm": { reasoning: 3, product: 3, writing: 3, review: 1, coding: 0, toolUse: 2, speed: 1 },
  "arjun-cpto": { reasoning: 3, coding: 3, review: 3, product: 2, writing: 2, toolUse: 2, speed: 1 },
  "kiran-pjm-a": { reasoning: 2, writing: 2, product: 1, speed: 3, toolUse: 2, coding: 0, review: 1 },
  "leela-pjm-b": { reasoning: 2, writing: 2, product: 1, speed: 3, toolUse: 2, coding: 0, review: 1 },
  "iris-design": { product: 3, writing: 3, reasoning: 2, coding: 2, toolUse: 2, review: 1, speed: 1 },
  "dev-coder": { coding: 3, toolUse: 3, reasoning: 2, review: 1, writing: 1, product: 1, speed: 2 },
  "tara-database": { coding: 3, reasoning: 3, toolUse: 2, review: 2, writing: 1, product: 0, speed: 1 },
  "ravi-integration": { coding: 3, toolUse: 3, reasoning: 2, review: 2, writing: 1, product: 0, speed: 2 },
  "quinn-qa": { review: 3, reasoning: 3, coding: 2, toolUse: 3, writing: 2, product: 2, speed: 1 },
  "rex-reviewer": { review: 3, reasoning: 3, coding: 2, writing: 2, toolUse: 2, product: 1, speed: 1 },
  "sam-release": { toolUse: 3, reasoning: 2, coding: 2, speed: 3, review: 2, writing: 1, product: 0 },
});

export const DEFAULT_MODEL_CAPABILITIES = Object.freeze({
  "gpt-oss": { reasoning: 3, coding: 3, review: 2, product: 2, writing: 2, toolUse: 3, speed: 2 },
  "qwen": { reasoning: 2, coding: 2, review: 3, product: 2, writing: 2, toolUse: 2, speed: 2 },
  "nemotron": { reasoning: 3, coding: 2, review: 2, product: 2, writing: 2, toolUse: 2, speed: 2 },
  "ernie": { reasoning: 2, coding: 2, review: 3, product: 2, writing: 2, toolUse: 2, speed: 3 },
  "deepseek": { reasoning: 3, coding: 3, review: 2, product: 2, writing: 2, toolUse: 3, speed: 2 },
  "gemma": { reasoning: 2, coding: 2, review: 2, product: 2, writing: 3, toolUse: 2, speed: 3 },
  "mistral": { reasoning: 2, coding: 2, review: 3, product: 2, writing: 2, toolUse: 2, speed: 2 },
  "claude": { reasoning: 3, coding: 3, review: 3, product: 3, writing: 3, toolUse: 3, speed: 2 },
  "codex": { reasoning: 3, coding: 3, review: 3, product: 2, writing: 2, toolUse: 3, speed: 2 },
  "gemini": { reasoning: 3, coding: 3, review: 3, product: 3, writing: 3, toolUse: 3, speed: 3 },
});

const INDEPENDENT_REVIEW_STAGES = new Set(["ai:review", "ai:qa", "ai:tests-review"]);

function capabilityScore(role, route) {
  const weights = ROLE_CAPABILITY_PROFILES[role] || { reasoning: 2, coding: 2, toolUse: 2, review: 1, writing: 1, product: 1, speed: 1 };
  const fam = String(route.modelFamily || "").toLowerCase();
  const caps = route.capabilities || DEFAULT_MODEL_CAPABILITIES[fam] || { reasoning: 2, coding: 2, review: 2, product: 2, writing: 2, toolUse: 2, speed: 2 };
  let total = 0;
  for (const [dim, weight] of Object.entries(weights)) {
    total += weight * (Number(caps[dim]) || 0);
  }
  const billingBonus = route.billingMode === "free-zero-charge" ? 1 : 0;
  return total * 10 + billingBonus;
}

export function selectIntelligentModel({
  role,
  stage = "",
  routes = [],
  userOptions = {},
  builderRoute = null,
  dataClass = "public-source-and-synthetic-only",
} = {}) {
  const {
    preferredEngine = "",
    requestedModel = "",
    roleOverrides = {},
    allowUserEngines = true,
    allowPaidFallback = false,
  } = userOptions || {};

  const isReviewerSeat = INDEPENDENT_REVIEW_STAGES.has(stage) || role === "rex-reviewer";
  const builderFamily = String(builderRoute?.modelFamily || "").toLowerCase();
  const builderId = String(builderRoute?.id || "");

  const permitted = (routes || []).filter((r) => {
    if (!r || !r.id || r.available === false) return false;
    const billingMode = r.billingMode || (r.engine === "free" ? "free-zero-charge" : "user-subscription");
    if (billingMode !== "free-zero-charge" && !allowUserEngines) return false;
    if (billingMode === "user-authorized-api" && !allowPaidFallback && requestedModel !== r.id && roleOverrides[role] !== r.id) {
      return false;
    }
    if (dataClass !== "public-source-and-synthetic-only" && (r.trialOnly === true || r.dataClass === "public-source-and-synthetic-only")) {
      return false;
    }
    return true;
  });

  if (!permitted.length) {
    return {
      ok: false,
      selected: null,
      fallbackChain: [],
      reason: "No permitted model route is available for the requested data scope and billing policy",
    };
  }

  const independentPool = isReviewerSeat && builderFamily
    ? permitted.filter((r) => String(r.modelFamily || "").toLowerCase() !== builderFamily && r.id !== builderId)
    : permitted;

  const candidatePool = independentPool.length ? independentPool : (isReviewerSeat ? [] : permitted);
  if (!candidatePool.length) {
    return {
      ok: false,
      selected: null,
      fallbackChain: [],
      reason: `Independent evaluation requires a model family distinct from builder (${builderFamily})`,
    };
  }

  // Respect explicit role override or requestedModel if permitted
  const overrideId = roleOverrides[role] || requestedModel || "";
  if (overrideId) {
    const exact = permitted.find((r) => r.id === overrideId);
    if (exact) {
      const breaksIndependence = isReviewerSeat && builderFamily && String(exact.modelFamily || "").toLowerCase() === builderFamily;
      if (!breaksIndependence || userOptions.allowSameFamilyOverride === true) {
        const rest = candidatePool.filter((r) => r.id !== exact.id)
          .sort((a, b) => capabilityScore(role, b) - capabilityScore(role, a));
        return {
          ok: true,
          selected: exact,
          fallbackChain: allowPaidFallback ? [exact, ...rest] : [exact, ...rest.filter((r) => (r.billingMode || "free-zero-charge") === (exact.billingMode || "free-zero-charge"))],
          overridden: true,
          breaksIndependence,
          reason: breaksIndependence
            ? "User override applied (warning: shares builder model family)"
            : "Selected by user option override",
        };
      }
    }
  }

  // Score by role capability + preferred engine boost
  const scored = candidatePool
    .map((r) => {
      let score = capabilityScore(role, r);
      if (preferredEngine && r.engine === preferredEngine) score += 25;
      return { route: r, score };
    })
    .sort((a, b) => b.score - a.score || a.route.id.localeCompare(b.route.id));

  const primary = scored[0].route;
  const primaryBilling = primary.billingMode || "free-zero-charge";
  const fallbackChain = scored
    .map((x) => x.route)
    .filter((r) => allowPaidFallback || (r.billingMode || "free-zero-charge") === primaryBilling || (r.billingMode || "free-zero-charge") === "free-zero-charge");

  return {
    ok: true,
    selected: primary,
    fallbackChain,
    overridden: false,
    overrideRejected: Boolean(overrideId),
    breaksIndependence: false,
    reason: `Selected ${primary.id} (${primary.engine}) for ${role} based on capability fit`,
  };
}
