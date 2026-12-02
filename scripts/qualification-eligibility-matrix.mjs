// Reproducible W1 qualification eligibility verification, safe fallback selection,
// and 11-role qualification candidate matrix generation for W2.
// Never authorizes paid inference, weakens benchmarks, or approves production runtime.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
  STAGE_ROLE,
  resolveMultiProviderFallbackCatalog,
} from "./agent-router.mjs";
import {
  assertRouteDataScope,
  checkQualificationEligibilityReceipt,
  checkQualificationWorkerEligibility,
  checkWorkerEligibility,
  verifyQualificationRouteScope,
} from "./course-pilot/eligibility.mjs";
import { validateProviderAdapterRoute } from "./provider-adapter.mjs";
import { fixtures } from "./role-qualification.mjs";

const SHA64 = /^[a-f0-9]{64}$/;
const SHA40 = /^[a-f0-9]{40}$/;
const FCC_PIN = "free-claude-code@6.19.56";
const FCC_SHA256 = "aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f";
const REVIEW_ROLES = new Set(["quinn-qa", "rex-reviewer"]);

const zero = value => value === 0 || (typeof value === "string" && /^0(?:\.0+)?$/.test(value));

export const VERIFIED_EVIDENCE_CATALOG = Object.freeze({
  programme: 82,
  adapter: FCC_PIN,
  adapterArtifactSha256: FCC_SHA256,
  providers: Object.freeze({
    groq: Object.freeze({
      provider: "groq",
      registryVariable: "AI_ORG_PROVIDER_ELIGIBILITY",
      approvalScope: "owner-attested-readonly-synthetic-only",
      productionRuntimeApproved: false,
      dataClass: "public-source-and-synthetic-only",
      privateOrCustomerData: false,
      trialOnly: false,
      termsRestrictions: "Public source and synthetic benchmarks only; no customer or personal child data.",
      billingEvidence: "https://console.groq.com/docs/billing-faqs",
      termsEvidence: "https://console.groq.com/docs/your-data",
      verifiedAt: "2026-12-01T04:52:38Z",
      expiresAt: "2026-12-08T04:52:38Z",
      nativeRun: "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46578583639",
      adapterRun: "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46578587451",
      routes: Object.freeze([
        Object.freeze({
          id: "groq/openai/gpt-oss-120b",
          modelId: "openai/gpt-oss-120b",
          modelFamily: "gpt-oss",
          seatClass: "builder",
          receiptSha256: "dfde38f7b8351afc99e67573b673b4d1289611f8789ab8fba2973f83c9d54c64",
          adapterReceiptSha256: "3090d45687f70706558dbec28d4a385f6df0601e4efb2ba4c19f4da69e872a1c",
          observedExecutions: Object.freeze([
            Object.freeze({
              caseId: "Q-001",
              fixture: "kiran-v1",
              run: "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46862191266",
              outcome: "failed-objective-screen-3-of-5",
              trustedQualification: false,
            }),
            Object.freeze({
              caseId: "SMOKE-93",
              fixture: "ai:discovery-smoke",
              run: "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46863738099",
              outcome: "failed-exit-1-turns-3-output-1024",
              trustedQualification: false,
            }),
          ]),
        }),
        Object.freeze({
          id: "groq/qwen/qwen3.8-27b",
          modelId: "qwen/qwen3.8-27b",
          modelFamily: "qwen",
          seatClass: "independent-reviewer",
          receiptSha256: "56bbc6005f05ac9a0db0bffba39b0c33045250989e547bf732c392db70107b6e",
          adapterReceiptSha256: "325b93eb954e861a3c5e0acb325055c65bd8566d2ac011caf71654ba1b653b25",
          observedExecutions: Object.freeze([]),
        }),
      ]),
    }),
    kilo: Object.freeze({
      provider: "kilo",
      registryVariable: "AI_ORG_QUALIFICATION_PROVIDER_ELIGIBILITY",
      approvalScope: "synthetic-role-qualification-only",
      productionRuntimeApproved: false,
      baseUrl: "https://ai-gateway.kilo.ai/api/v1",
      apiFormat: "openai_chat",
      apiKeyRequired: false,
      dataClass: "public-source-and-synthetic-only",
      privateOrCustomerData: false,
      trialOnly: true,
      termsRestrictions: "Anonymous :free zero-billing gateway; NVIDIA free endpoints restricted to trial use only, no personal or confidential data.",
      billingEvidence: "https://kilo.ai/docs/gateway/usage-and-billing",
      termsEvidence: "https://kilo.ai/docs/gateway/models-and-providers",
      authEvidence: "https://kilo.ai/docs/gateway/authentication",
      verifiedAt: "2026-12-02T11:11:16.182Z",
      expiresAt: "2026-12-09T11:11:16.182Z",
      nativeRun: "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46862986680",
      nativeArtifactId: 15592689413,
      nativeReceiptSha256: "cc34d962b0095ccfd87ad3ad5b92bf26ba7db339f04ca137736f4f3770422202",
      routes: Object.freeze([
        Object.freeze({
          id: "kilo/nvidia/nemotron-3.5-super-vl:free",
          modelId: "nvidia/nemotron-3.5-super-vl:free",
          modelFamily: "nemotron",
          seatClass: "builder",
          preferenceRank: 0,
          adapterRun: "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46862715801",
          adapterArtifactId: 15595060569,
          adapterReceiptSha256: "3c5a0e152c69b3e1e3a91cb9ff5dd1d800cacc98602864b55c0c82c553c4c3f7",
          nativeTokens: 407,
          adapterTokens: 407,
          negativeControls: 17,
        }),
        Object.freeze({
          id: "kilo/baidu/ernie-5.5-flash-preview:free",
          modelId: "baidu/ernie-5.5-flash-preview:free",
          modelFamily: "ernie",
          seatClass: "independent-reviewer",
          preferenceRank: 1,
          adapterRun: "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46788159065",
          adapterArtifactId: 15559922582,
          adapterReceiptSha256: "aaa1ef15e8696399390d8ad3e6975fe8d6d9a3b37ec5693368d22b94de128633",
          nativeTokens: 164,
          adapterTokens: 288,
          negativeControls: 17,
        }),
      ]),
    }),
  }),
});

/**
 * Structural preflight for a candidate scoped receipt. Supplied receipt digests
 * and run URLs are not independently authenticated here; only the owner-approved
 * registry may authorize actual inference. Never promote this draft automatically.
 */
export function verifyProviderEvidenceArtifacts({
  provider = "kilo",
  nativeSmoke,
  nativeSmokeReceiptSha256,
  adapterProofs,
  verifiedAt,
  expiresAt,
  billingEvidence,
  termsEvidence,
  termsRestrictions = "Trial use only; public-source-and-synthetic-only, no personal or confidential data.",
  trialOnly = true,
  baseUrl = provider === "kilo" ? "https://ai-gateway.kilo.ai/api/v1" : "",
  apiFormat = "openai_chat",
  apiKeyRequired = false,
  baseEligibilityRaw = null,
  now = Date.now(),
}) {
  if (!nativeSmoke || nativeSmoke.schema !== "ai-org-free-provider-native-smoke/v1" ||
      nativeSmoke.provider !== provider || nativeSmoke.syntheticOnly !== true ||
      nativeSmoke.privateOrCustomerData !== false || nativeSmoke.paidFallback !== false ||
      nativeSmoke.allPassed !== true || !SHA40.test(nativeSmoke.sourceSha || "") ||
      typeof nativeSmoke.run !== "string" || !nativeSmoke.run.startsWith("https://github.com/")) {
    throw new Error("Invalid or incomplete native provider smoke artifact");
  }
  if (!SHA64.test(nativeSmokeReceiptSha256 || "")) {
    throw new Error("Native smoke receipt SHA-256 is required");
  }
  if (typeof baseUrl !== "string" || !baseUrl.trim()) {
    throw new Error("Provider baseUrl is required");
  }
  if (provider === "kilo" && (nativeSmoke.anonymousFreeOnly !== true || apiKeyRequired !== false ||
      nativeSmoke.endpoint !== "https://ai-gateway.kilo.ai/api/v1" || baseUrl !== "https://ai-gateway.kilo.ai/api/v1")) {
    throw new Error("Kilo evidence must prove anonymous free-only endpoint without credentials");
  }
  if (!Array.isArray(adapterProofs) || adapterProofs.length === 0) {
    throw new Error("At least one FCC adapter proof artifact is required");
  }

  const seenRouteIds = new Set();
  const routes = adapterProofs.map((entry, idx) => {
    const { routeId, modelFamily, preferenceRank = idx, proof, receiptSha256, run } = entry || {};
    if (typeof routeId !== "string" || !routeId.startsWith(provider + "/")) {
      throw new Error("Adapter proof routeId does not match provider");
    }
    if (seenRouteIds.has(routeId)) {
      throw new Error("Duplicate routeId in adapter proofs: " + routeId);
    }
    seenRouteIds.add(routeId);
    const modelId = routeId.slice(provider.length + 1);
    if (provider === "kilo" && !modelId.endsWith(":free")) {
      throw new Error("Kilo route must be an exact :free model");
    }
    const nativeResult = (nativeSmoke.results || []).find(r => r?.requestedModel === modelId);
    if (!nativeResult || nativeResult.observedModel !== modelId || nativeResult.toolArtifactVerified !== true ||
        nativeResult.nativeSmokePassed !== true || nativeResult.roleAdmission !== false) {
      throw new Error("Native smoke proof missing or failed for " + routeId);
    }
    if (provider === "kilo" && (nativeResult.zeroPriceVerified !== true ||
        !zero(nativeResult.catalogPricing?.prompt) || !zero(nativeResult.catalogPricing?.completion))) {
      throw new Error("Native catalog zero-price proof failed for " + routeId);
    }

    if (!proof || proof.schema !== "controlled-fcc-diagnostic/v2" || proof.provider !== provider ||
        proof.mode !== "actual" || proof.allPassed !== true || proof.adapter !== FCC_PIN ||
        proof.roleAdmission !== false || proof.runtimeAdmission !== false ||
        !Number.isSafeInteger(proof.negativeControls) || proof.negativeControls < 1) {
      throw new Error("FCC adapter proof artifact invalid or did not pass for " + routeId);
    }
    if (!SHA64.test(receiptSha256 || "") || receiptSha256 === nativeSmokeReceiptSha256) {
      throw new Error("Separate FCC adapter artifact SHA-256 is required for " + routeId);
    }
    if (typeof run !== "string" || !run.startsWith("https://github.com/") || run === nativeSmoke.run) {
      throw new Error("Separate FCC adapter run URL is required for " + routeId);
    }
    const adapterResult = (proof.results || []).find(r => r?.id === routeId);
    if (!adapterResult || adapterResult.actualProviderIdentity !== true ||
        adapterResult.observedIdentity !== modelId || adapterResult.isolationVerified !== true ||
        adapterResult.toolVerified !== true) {
      throw new Error("FCC adapter observed identity, isolation or tool verification failed for " + routeId);
    }
    if (provider === "kilo" && (!zero(adapterResult.catalogPricing?.prompt) || !zero(adapterResult.catalogPricing?.completion))) {
      throw new Error("FCC adapter zero-price catalog verification failed for " + routeId);
    }

    return {
      id: routeId,
      observedIdentity: modelId,
      toolArtifactVerified: true,
      syntheticQualificationPassed: true,
      receiptSha256: nativeSmokeReceiptSha256,
      run: nativeSmoke.run,
      adapterQualificationPassed: true,
      adapterObservedIdentity: modelId,
      adapterReceiptSha256: receiptSha256,
      adapterRun: run,
      modelFamily,
      preferenceRank,
    };
  });

  const receipt = {
    schema: "ai-org-multi-provider-eligibility/v1",
    scope: "synthetic-role-qualification-only",
    paidFallback: false,
    providers: [
      {
        provider,
        adapter: FCC_PIN,
        adapterArtifactSha256: FCC_SHA256,
        baseUrl,
        apiFormat,
        apiKeyRequired,
        billingGuard: "provider-enforced-no-charge",
        paidFallback: false,
        zeroChargeVerified: true,
        termsVerified: true,
        dataClass: "public-source-and-synthetic-only",
        privateOrCustomerData: false,
        trialOnly,
        termsRestrictions,
        verifiedAt,
        expiresAt,
        billingEvidence,
        termsEvidence,
        routes,
      },
    ],
  };

  const receiptRaw = JSON.stringify(receipt);
  const validated = checkQualificationEligibilityReceipt(receiptRaw, now);
  for (const r of validated.eligibleRoutes) {
    validateProviderAdapterRoute(r);
    verifyQualificationRouteScope(r);
  }
  if (baseEligibilityRaw) {
    for (const r of routes) {
      checkQualificationWorkerEligibility(baseEligibilityRaw, receiptRaw, r.id, now);
    }
  }
  return receipt;
}

function normalizeEligibilityPool(baseEligibility, qualificationEligibility) {
  const seen = new Map();
  const baseRoutes = Array.isArray(baseEligibility?.eligibleRoutes) ? baseEligibility.eligibleRoutes : [];
  for (const route of baseRoutes) {
    if (!route?.id || seen.has(route.id)) continue;
    seen.set(route.id, { ...route, qualificationOnly: route.qualificationOnly === true });
  }
  const qualRoutes = Array.isArray(qualificationEligibility?.eligibleRoutes) ? qualificationEligibility.eligibleRoutes : [];
  for (const route of qualRoutes) {
    if (!route?.id || seen.has(route.id)) continue;
    seen.set(route.id, { ...route, qualificationOnly: true });
  }
  return [...seen.values()];
}

/**
 * Safely select the next eligible alternative free model for qualification when
 * the preferred model fails, without falling back to paid routes, weakening
 * distinct-family review rules, or violating provider terms/data restrictions.
 */
export function selectQualificationCandidate({
  role,
  stage,
  baseEligibility = null,
  qualificationEligibility = null,
  failedRoutes = [],
  preferredRoute = "",
  builderModel = "",
  freeProviders = {},
  dataClass = "public-source-and-synthetic-only",
  runtimeMode = "synthetic-qualification",
} = {}) {
  if (!role || !stage || STAGE_ROLE[stage] !== role) {
    throw new Error("Valid role and stage mapping required for qualification candidate selection");
  }
  const catalog = resolveMultiProviderFallbackCatalog();
  const reviewerSeat = REVIEW_ROLES.has(role) && stage !== "ai:tests";
  const seatType = reviewerSeat ? "independent-reviewer" : "builder";
  if (!["synthetic-qualification", "synthetic-smoke", "readonly-synthetic"].includes(runtimeMode)) {
    return {
      action: "pause",
      role,
      stage,
      seatType,
      selected: null,
      provider: null,
      modelFamily: null,
      eligibilityTier: null,
      productionRuntimeApproved: false,
      paidFallbackAttempted: false,
      alternatives: [],
      skipped: [],
      reason: "Qualification route selector is restricted to synthetic qualification and smoke modes; production or general runtime is prohibited.",
    };
  }
  const failed = new Set((Array.isArray(failedRoutes) ? failedRoutes : []).map(x => String(x).split("@")[0]));
  const pool = normalizeEligibilityPool(baseEligibility, qualificationEligibility);
  const families = { ...catalog.modelFamilies };
  for (const r of pool) {
    if (r?.id && r.modelFamily) {
      if (catalog.modelFamilies[r.id] && catalog.modelFamilies[r.id] !== r.modelFamily) continue;
      families[r.id] = r.modelFamily;
    }
  }

  let effectiveBuilder = typeof builderModel === "string" ? builderModel.split("@")[0] : "";
  if (reviewerSeat && !effectiveBuilder) {
    const isBuilderCandidate = r =>
      !catalog.reviewerFallbackChain.includes(r.id) &&
      r.seatClass !== "independent-reviewer";
    const activeBuilder = pool.find(r =>
      !failed.has(r.id) &&
      isBuilderCandidate(r) &&
      freeProviders[r.provider] === true
    ) || pool.find(isBuilderCandidate);
    effectiveBuilder = activeBuilder?.id || "";
  }
  const builderFamily = effectiveBuilder ? (families[effectiveBuilder] || "") : "";

  const chainOrder = reviewerSeat ? catalog.reviewerFallbackChain : catalog.builderFallbackChain;
  const rankOf = r => {
    const idx = chainOrder.indexOf(r.id);
    const tierOffset = r.qualificationOnly ? 1000 : 0;
    const pref = Number.isSafeInteger(r.preferenceRank) ? r.preferenceRank : 500;
    return tierOffset + (idx >= 0 ? idx : 500 + pref);
  };

  const valid = [];
  const skipped = [];
  for (const r of pool) {
    if (failed.has(r.id)) {
      skipped.push({ id: r.id, reason: "previously-failed-or-exhausted" });
      continue;
    }
    try {
      validateProviderAdapterRoute(r);
      assertRouteDataScope(r, { dataClass, runtimeMode });
      if (r.qualificationOnly) verifyQualificationRouteScope(r);
    } catch {
      skipped.push({ id: r.id, reason: "terms-data-scope-or-receipt-rejected" });
      continue;
    }
    if (catalog.modelFamilies[r.id] && catalog.modelFamilies[r.id] !== r.modelFamily) {
      skipped.push({ id: r.id, reason: "conflicting-model-family" });
      continue;
    }
    if (freeProviders[r.provider] !== true) {
      skipped.push({ id: r.id, reason: "provider-credential-unavailable" });
      continue;
    }
    if (reviewerSeat) {
      if (catalog.builderFallbackChain.includes(r.id)) {
        skipped.push({ id: r.id, reason: "builder-seat-model" });
        continue;
      }
      if (!builderFamily || !r.modelFamily || r.id === effectiveBuilder || r.modelFamily === builderFamily) {
        skipped.push({ id: r.id, reason: "reviewer-family-conflict" });
        continue;
      }
    } else if (catalog.reviewerFallbackChain.includes(r.id)) {
      skipped.push({ id: r.id, reason: "reviewer-seat-model" });
      continue;
    }
    valid.push(r);
  }

  valid.sort((a, b) => {
    if (preferredRoute && a.id === preferredRoute && b.id !== preferredRoute) return -1;
    if (preferredRoute && b.id === preferredRoute && a.id !== preferredRoute) return 1;
    return rankOf(a) - rankOf(b);
  });

  if (!valid.length) {
    return {
      action: "pause",
      role,
      stage,
      seatType,
      selected: null,
      provider: null,
      modelFamily: null,
      eligibilityTier: null,
      productionRuntimeApproved: false,
      paidFallbackAttempted: false,
      alternatives: [],
      skipped,
      reason: reviewerSeat
        ? "No distinct-family zero-charge alternative is eligible and available for independent review."
        : "No zero-charge alternative is eligible and available for qualification.",
    };
  }

  const chosen = valid[0];
  return {
    action: "run",
    role,
    stage,
    seatType,
    selected: chosen.id,
    provider: chosen.provider,
    modelFamily: chosen.modelFamily,
    eligibilityTier: chosen.qualificationOnly ? "experimental-synthetic-qualification-only" : "owner-verified-synthetic-candidate",
    productionRuntimeApproved: false,
    paidFallbackAttempted: false,
    alternatives: valid.map(r => r.id),
    skipped,
  };
}

/**
 * Build the complete 11-role, 33-fixture qualification-ready model candidate
 * matrix for W2 from verified evidence and canonical fixtures.
 */
export function buildQualificationCandidateMatrix({ now = Date.now() } = {}) {
  const groqEvidence = VERIFIED_EVIDENCE_CATALOG.providers.groq;
  const kiloEvidence = VERIFIED_EVIDENCE_CATALOG.providers.kilo;

  const baseReceiptRaw = JSON.stringify({
    schema: "ai-org-multi-provider-eligibility/v1",
    paidFallback: false,
    providers: [
      {
        provider: "groq",
        adapter: FCC_PIN,
        adapterArtifactSha256: FCC_SHA256,
        baseUrl: "https://api.groq.com/openai/v1",
        apiFormat: "openai_chat",
        apiKeyRequired: true,
        billingGuard: "provider-enforced-no-charge",
        paidFallback: false,
        zeroChargeVerified: true,
        termsVerified: true,
        dataClass: groqEvidence.dataClass,
        privateOrCustomerData: groqEvidence.privateOrCustomerData,
        trialOnly: groqEvidence.trialOnly,
        termsRestrictions: groqEvidence.termsRestrictions,
        verifiedAt: groqEvidence.verifiedAt,
        expiresAt: groqEvidence.expiresAt,
        billingEvidence: groqEvidence.billingEvidence,
        termsEvidence: groqEvidence.termsEvidence,
        routes: groqEvidence.routes.map((r, i) => ({
          id: r.id,
          observedIdentity: r.modelId,
          toolArtifactVerified: true,
          syntheticQualificationPassed: true,
          receiptSha256: r.receiptSha256,
          run: groqEvidence.nativeRun,
          adapterQualificationPassed: true,
          adapterObservedIdentity: r.modelId,
          adapterReceiptSha256: r.adapterReceiptSha256,
          adapterRun: groqEvidence.adapterRun,
          modelFamily: r.modelFamily,
          preferenceRank: i,
        })),
      },
    ],
  });

  const kiloReceiptObj = {
    schema: "ai-org-multi-provider-eligibility/v1",
    scope: "synthetic-role-qualification-only",
    paidFallback: false,
    providers: [
      {
        provider: "kilo",
        adapter: FCC_PIN,
        adapterArtifactSha256: FCC_SHA256,
        baseUrl: kiloEvidence.baseUrl,
        apiFormat: kiloEvidence.apiFormat,
        apiKeyRequired: false,
        billingGuard: "provider-enforced-no-charge",
        paidFallback: false,
        zeroChargeVerified: true,
        termsVerified: true,
        dataClass: kiloEvidence.dataClass,
        privateOrCustomerData: kiloEvidence.privateOrCustomerData,
        trialOnly: kiloEvidence.trialOnly,
        termsRestrictions: kiloEvidence.termsRestrictions,
        verifiedAt: kiloEvidence.verifiedAt,
        expiresAt: kiloEvidence.expiresAt,
        billingEvidence: kiloEvidence.billingEvidence,
        termsEvidence: kiloEvidence.termsEvidence,
        routes: kiloEvidence.routes.map(r => ({
          id: r.id,
          observedIdentity: r.modelId,
          toolArtifactVerified: true,
          syntheticQualificationPassed: true,
          receiptSha256: kiloEvidence.nativeReceiptSha256,
          run: kiloEvidence.nativeRun,
          adapterQualificationPassed: true,
          adapterObservedIdentity: r.modelId,
          adapterReceiptSha256: r.adapterReceiptSha256,
          adapterRun: r.adapterRun,
          modelFamily: r.modelFamily,
          preferenceRank: r.preferenceRank,
        })),
      },
    ],
  };

  const baseEligibility = checkWorkerEligibility(baseReceiptRaw, now);
  const verifiedQualRoutes = [];
  for (const r of kiloEvidence.routes) {
    const validated = checkQualificationWorkerEligibility(baseReceiptRaw, JSON.stringify(kiloReceiptObj), r.id, now);
    const routeObj = validated.eligibleRoutes.find(item => item.id === r.id);
    if (routeObj) verifiedQualRoutes.push(routeObj);
  }
  const combinedQualification = { eligibleRoutes: verifiedQualRoutes };

  const roleOrder = [
    "kiran-pjm-a",
    "leela-pjm-b",
    "maya-ai-pm",
    "arjun-cpto",
    "iris-design",
    "dev-coder",
    "tara-database",
    "ravi-integration",
    "quinn-qa",
    "rex-reviewer",
    "sam-release",
  ];
  const stagesByRole = new Map();
  for (const [stage, role] of Object.entries(STAGE_ROLE)) {
    if (!stagesByRole.has(role)) stagesByRole.set(role, []);
    stagesByRole.get(role).push(stage);
  }

  const roles = roleOrder.map((role, index) => {
    const roleFixtures = fixtures.filter(f => f.role === role);
    const primaryStage = roleFixtures[0].stage;
    const isReviewerRole = REVIEW_ROLES.has(role);
    const baseline = selectQualificationCandidate({
      role,
      stage: primaryStage,
      baseEligibility,
      qualificationEligibility: combinedQualification,
      failedRoutes: [],
      freeProviders: { groq: true, kilo: true },
    });
    const afterBaselineFailure = selectQualificationCandidate({
      role,
      stage: primaryStage,
      baseEligibility,
      qualificationEligibility: combinedQualification,
      failedRoutes: [baseline.selected],
      builderModel: isReviewerRole ? "kilo/nvidia/nemotron-3.5-super-vl:free" : "",
      freeProviders: { groq: true, kilo: true },
    });

    const groqRouteId = baseline.selected;
    const kiloRouteId = afterBaselineFailure.selected;
    const groqMeta = groqEvidence.routes.find(r => r.id === groqRouteId);
    const kiloMeta = kiloEvidence.routes.find(r => r.id === kiloRouteId);

    return {
      order: index + 1,
      role,
      stages: stagesByRole.get(role) || [primaryStage],
      primaryQualificationStage: primaryStage,
      seatClass: role === "quinn-qa" ? "mixed-author-and-independent-challenger" : isReviewerRole ? "independent-reviewer" : "builder",
      fixtures: roleFixtures.map((f, i) => ({
        caseId: "Q-" + String(index * 3 + i + 1).padStart(3, "0"),
        fixtureId: f.id,
        version: f.version,
        stage: f.stage,
        admissionState: "not-admitted",
      })),
      primaryBaselineRoute: {
        id: groqRouteId,
        provider: "groq",
        modelFamily: groqMeta.modelFamily,
        receiptSha256: groqMeta.receiptSha256,
        adapterReceiptSha256: groqMeta.adapterReceiptSha256,
        nativeRun: groqEvidence.nativeRun,
        adapterRun: groqEvidence.adapterRun,
        observedStatus: groqMeta.observedExecutions.length ? groqMeta.observedExecutions[0].outcome : "untested-on-role-benchmark",
        experimentalQualificationEligible: true,
        productionRuntimeApproved: false,
      },
      alternateQualificationRoutes: [
        {
          id: kiloRouteId,
          provider: "kilo",
          modelFamily: kiloMeta.modelFamily,
          scope: "synthetic-role-qualification-only",
          apiKeyRequired: false,
          dataClass: kiloEvidence.dataClass,
          trialOnly: true,
          termsRestrictions: kiloEvidence.termsRestrictions,
          nativeRun: kiloEvidence.nativeRun,
          nativeReceiptSha256: kiloEvidence.nativeReceiptSha256,
          adapterRun: kiloMeta.adapterRun,
          adapterReceiptSha256: kiloMeta.adapterReceiptSha256,
          experimentalQualificationEligible: true,
          productionRuntimeApproved: false,
        },
      ],
      independentReviewerRequirement: isReviewerRole
        ? {
            requiredDistinctFrom: ["gpt-oss", "nemotron"],
            qualifiedFamilies: ["qwen", "ernie"],
            ...(role === "quinn-qa"
              ? {
                  authorSeatRoutes: {
                    stage: "ai:tests",
                    primaryBaseline: "groq/openai/gpt-oss-120b",
                    alternateQualificationRoute: "kilo/nvidia/nemotron-3.5-super-vl:free",
                    modelFamily: "nemotron",
                  },
                }
              : {}),
          }
        : {
            qualifiedReviewerRoutes: [
              { id: "groq/qwen/qwen3.8-27b", modelFamily: "qwen", scope: "owner-attested-readonly-synthetic-only" },
              { id: "kilo/baidu/ernie-5.5-flash-preview:free", modelFamily: "ernie", scope: "synthetic-role-qualification-only" },
            ],
          },
    };
  });

  return {
    schema: "ai-org-qualification-candidate-matrix/v1",
    programme: 82,
    adapter: FCC_PIN,
    adapterArtifactSha256: FCC_SHA256,
    rolesCovered: roles.length,
    fixturesCovered: fixtures.length,
    trustedAdmissions: 0,
    productionRuntimeApproved: false,
    paidFallbackAllowed: false,
    dataClassPolicy: "public-source-and-synthetic-only",
    evidenceSummary: {
      groqBaseline: {
        variable: groqEvidence.registryVariable,
        approvalScope: groqEvidence.approvalScope,
        nativeRun: groqEvidence.nativeRun,
        adapterRun: groqEvidence.adapterRun,
        q001Outcome: "failed-3-of-5-objective-checks",
        subsequentKiloObjectiveEvidence: [
          {caseId:"Q-001",run:46871608690,outcome:"passed-5-of-5-objective-checks",trustedQualification:false},
          {caseId:"Q-002",run:46878762705,outcome:"passed-5-of-5-objective-checks",trustedQualification:false},
          {caseId:"Q-003",run:46879059332,outcome:"failed-objective-checks",trustedQualification:false},
        ],
        discoverySmokeOutcome: "failed-exit-1-turns-3-output-1024",
      },
      kiloExperimental: {
        proposedVariable: kiloEvidence.registryVariable,
        approvalScope: kiloEvidence.approvalScope,
        nativeRun: kiloEvidence.nativeRun,
        nativeArtifactId: kiloEvidence.nativeArtifactId,
        nativeReceiptSha256: kiloEvidence.nativeReceiptSha256,
        nemotronAdapterRun: kiloEvidence.routes[0].adapterRun,
        nemotronAdapterReceiptSha256: kiloEvidence.routes[0].adapterReceiptSha256,
        ernieAdapterRun: kiloEvidence.routes[1].adapterRun,
        ernieAdapterReceiptSha256: kiloEvidence.routes[1].adapterReceiptSha256,
        termsRestrictions: kiloEvidence.termsRestrictions,
      },
    },
    roles,
  };
}

export function renderQualificationMatrixMarkdown(matrix) {
  const lines = [
    "# 11-Role Qualification Model Candidate Matrix (W1 → W2 Handover)",
    "",
    "- **Programme:** #82 (AI Org Launch Readiness)",
    `- **Adapter Pin:** \`${matrix.adapter}\` (\`sha256:${matrix.adapterArtifactSha256}\`)`,
    `- **Roles Covered:** ${matrix.rolesCovered} / 11 | **Fixtures Covered:** ${matrix.fixturesCovered} / 33 | **Trusted Admissions:** ${matrix.trustedAdmissions} / 33`,
    `- **Production Runtime Approved:** \`${matrix.productionRuntimeApproved}\` | **Paid Fallback Allowed:** \`${matrix.paidFallbackAllowed}\``,
    `- **Permitted Data Class:** \`${matrix.dataClassPolicy}\` (Kilo NVIDIA free endpoints are trial-only; no personal or confidential data)`,
    "",
    "## Verified Evidence Boundary",
    "",
    "- **Owner baseline (`AI_ORG_PROVIDER_ELIGIBILITY`):** Groq `openai/gpt-oss-120b` (`gpt-oss`) and `qwen/qwen3.8-27b` (`qwen`) via runs `46578583639` and `46578587451`. Kiran `Q-001` (`46862191266`) failed 2/5 objective fields (`3/5` passed); Maya discovery smoke (`46863738099`) failed `exit 1` (`turns=3, output=1024`).",
    "- **Subsequent Kilo objective screens:** Q-001 run 46871608690 and Q-002 run 46878762705 passed 5/5 objective checks; Q-003 run 46879059332 failed. All remain unadmitted; billing is unverified.",
    "- **Experimental synthetic qualification (`AI_ORG_QUALIFICATION_PROVIDER_ELIGIBILITY`):** Kilo anonymous `:free` gateway (`apiKeyRequired: false`, zero prompt/completion catalog pricing) via native run `46862986680` (artifact `15592689413`, `sha256:cc34d962b0095ccfd87ad3ad5b92bf26ba7db339f04ca137736f4f3770422202`) and FCC adapter runs `46862715801` (`kilo/nvidia/nemotron-3.5-super-vl:free`, artifact `15595060569`) and `46788159065` (`kilo/baidu/ernie-5.5-flash-preview:free`, artifact `15559922582`).",
    "- **Strict separation:** Experimental qualification eligibility is NOT role admission and NOT production runtime approval.",
    "",
    "## Role Candidate Matrix",
    "",
    "| # | Role | Primary Stage | Seat Class | Cases | Primary Baseline | Alternate Qualification Route | Family | Trusted Admitted |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  for (const r of matrix.roles) {
    const firstCase = r.fixtures[0].caseId;
    const lastCase = r.fixtures[r.fixtures.length - 1].caseId;
    const alt = r.alternateQualificationRoutes[0];
    const admittedCount = r.fixtures.filter(f => f.admissionState === "admitted").length;
    lines.push(
      `| ${r.order} | \`${r.role}\` | \`${r.primaryQualificationStage}\` | ${r.seatClass} | ${firstCase}–${lastCase} | \`${r.primaryBaselineRoute.id}\` | \`${alt.id}\` | \`${alt.modelFamily}\` | ${admittedCount}/${r.fixtures.length} |`
    );
  }
  lines.push(
    "",
    "## Reviewer Independence Pairing",
    "",
    "- Builder family `gpt-oss` (`groq/openai/gpt-oss-120b`) pairs with `qwen` (`groq/qwen/qwen3.8-27b`) or `ernie` (`kilo/baidu/ernie-5.5-flash-preview:free`).",
    "- Builder family `nemotron` (`kilo/nvidia/nemotron-3.5-super-vl:free`) pairs with `ernie` (`kilo/baidu/ernie-5.5-flash-preview:free`) or `qwen` (`groq/qwen/qwen3.8-27b`).",
    "- `quinn-qa` uses builder routes when authoring (`ai:tests`) and strictly distinct-family reviewer routes when challenging/verifying (`ai:tests-review`, `ai:qa`).",
    ""
  );
  return lines.join("\n");
}

export function matrixContentDigest(matrix) {
  return createHash("sha256").update(JSON.stringify(matrix)).digest("hex");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2] || "--check";
  const matrix = buildQualificationCandidateMatrix({ now: Date.parse("2026-12-02T11:20:00.000Z") });
  const jsonText = JSON.stringify(matrix, null, 2) + "\n";
  const mdText = renderQualificationMatrixMarkdown(matrix);
  const jsonPath = new URL("../governance/QUALIFICATION_CANDIDATE_MATRIX.json", import.meta.url);
  const mdPath = new URL("../governance/QUALIFICATION_CANDIDATE_MATRIX.md", import.meta.url);

  if (mode === "--write") {
    writeFileSync(jsonPath, jsonText, "utf8");
    writeFileSync(mdPath, mdText, "utf8");
    console.log("Wrote qualification candidate matrix (" + matrix.rolesCovered + " roles, " + matrix.fixturesCovered + " fixtures).");
  } else if (mode === "--check") {
    const existingJson = readFileSync(jsonPath, "utf8");
    const existingMd = readFileSync(mdPath, "utf8");
    if (existingJson !== jsonText || existingMd !== mdText) {
      console.error("::error::QUALIFICATION_CANDIDATE_MATRIX artifacts are out of sync with scripts/qualification-eligibility-matrix.mjs");
      process.exitCode = 1;
    } else {
      console.log("Qualification candidate matrix verified (" + matrix.rolesCovered + " roles, " + matrix.fixturesCovered + " fixtures, sha256:" + matrixContentDigest(matrix) + ").");
    }
  } else {
    throw new Error("Usage: qualification-eligibility-matrix.mjs [--check|--write]");
  }
}
