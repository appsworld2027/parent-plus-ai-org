import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  VERIFIED_EVIDENCE_CATALOG,
  buildQualificationCandidateMatrix,
  matrixContentDigest,
  renderQualificationMatrixMarkdown,
  selectQualificationCandidate,
  verifyProviderEvidenceArtifacts,
} from "../scripts/qualification-eligibility-matrix.mjs";
import { checkWorkerEligibility } from "../scripts/course-pilot/eligibility.mjs";
import { fixtures, fixtureHash } from "../scripts/role-qualification.mjs";
import { STAGE_ROLE } from "../scripts/agent-router.mjs";

const now = Date.parse("2026-12-02T11:20:00.000Z");
const verifiedAt = "2026-12-02T11:11:16.182Z";
const expiresAt = "2026-12-09T11:11:16.182Z";

function makeBaseReceiptRaw() {
  const groq = VERIFIED_EVIDENCE_CATALOG.providers.groq;
  return JSON.stringify({
    schema: "ai-org-multi-provider-eligibility/v1",
    paidFallback: false,
    providers: [{
      provider: "groq",
      adapter: VERIFIED_EVIDENCE_CATALOG.adapter,
      adapterArtifactSha256: VERIFIED_EVIDENCE_CATALOG.adapterArtifactSha256,
      baseUrl: "https://api.groq.com/openai/v1",
      apiFormat: "openai_chat",
      apiKeyRequired: true,
      billingGuard: "provider-enforced-no-charge",
      paidFallback: false,
      zeroChargeVerified: true,
      termsVerified: true,
      dataClass: "public-source-and-synthetic-only",
      privateOrCustomerData: false,
      verifiedAt,
      expiresAt,
      billingEvidence: groq.billingEvidence,
      termsEvidence: groq.termsEvidence,
      routes: groq.routes.map((r, i) => ({
        id: r.id,
        observedIdentity: r.modelId,
        toolArtifactVerified: true,
        syntheticQualificationPassed: true,
        receiptSha256: r.receiptSha256,
        run: groq.nativeRun,
        adapterQualificationPassed: true,
        adapterObservedIdentity: r.modelId,
        adapterReceiptSha256: r.adapterReceiptSha256,
        adapterRun: groq.adapterRun,
        modelFamily: r.modelFamily,
        preferenceRank: i,
      })),
    }],
  });
}

function makeKiloNativeSmoke() {
  return {
    schema: "ai-org-free-provider-native-smoke/v1",
    provider: "kilo",
    endpoint: "https://ai-gateway.kilo.ai/api/v1",
    sourceSha: "d134d5d2691b324f592f78faa41fdc62a0041be8",
    run: "https://github.com/appsworld2027/parent-plus-ai-org/actions/runs/46862986680",
    syntheticOnly: true,
    privateOrCustomerData: false,
    paidFallback: false,
    anonymousFreeOnly: true,
    results: [
      {
        requestedModel: "nvidia/nemotron-3.5-super-vl:free",
        observedModel: "nvidia/nemotron-3.5-super-vl:free",
        httpStatus: 200,
        toolArtifactVerified: true,
        catalogPricing: { prompt: "0", completion: "0" },
        zeroPriceVerified: true,
        nativeSmokePassed: true,
        roleAdmission: false,
      },
      {
        requestedModel: "baidu/ernie-5.5-flash-preview:free",
        observedModel: "baidu/ernie-5.5-flash-preview:free",
        httpStatus: 200,
        toolArtifactVerified: true,
        catalogPricing: { prompt: "0", completion: "0" },
        zeroPriceVerified: true,
        nativeSmokePassed: true,
        roleAdmission: false,
      },
    ],
    allPassed: true,
  };
}

function makeKiloAdapterProofs() {
  const kilo = VERIFIED_EVIDENCE_CATALOG.providers.kilo;
  return kilo.routes.map(r => ({
    routeId: r.id,
    modelFamily: r.modelFamily,
    preferenceRank: r.preferenceRank,
    receiptSha256: r.adapterReceiptSha256,
    run: r.adapterRun,
    proof: {
      schema: "controlled-fcc-diagnostic/v2",
      provider: "kilo",
      mode: "actual",
      allPassed: true,
      adapter: VERIFIED_EVIDENCE_CATALOG.adapter,
      negativeControls: 17,
      roleAdmission: false,
      runtimeAdmission: false,
      results: [{
        id: r.id,
        actualProviderIdentity: true,
        observedIdentity: r.modelId,
        isolationVerified: true,
        toolVerified: true,
        catalogPricing: { prompt: "0", completion: "0" },
      }],
    },
  }));
}

test("verifyProviderEvidenceArtifacts reproduces valid Kilo scoped receipt and rejects tampered evidence", () => {
  const baseRaw = makeBaseReceiptRaw();
  const kilo = VERIFIED_EVIDENCE_CATALOG.providers.kilo;
  const nativeSmoke = makeKiloNativeSmoke();
  const adapterProofs = makeKiloAdapterProofs();

  const receipt = verifyProviderEvidenceArtifacts({
    provider: "kilo",
    nativeSmoke,
    nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs,
    verifiedAt,
    expiresAt,
    billingEvidence: kilo.billingEvidence,
    termsEvidence: kilo.termsEvidence,
    termsRestrictions: kilo.termsRestrictions,
    trialOnly: true,
    baseEligibilityRaw: baseRaw,
    now,
  });

  assert.equal(receipt.scope, "synthetic-role-qualification-only");
  assert.equal(receipt.paidFallback, false);
  assert.equal(receipt.providers[0].trialOnly, true);
  assert.equal(receipt.providers[0].routes.length, 2);

  // Changed upstream model identity fails closed.
  const badIdentity = makeKiloAdapterProofs();
  badIdentity[0].proof.results[0].observedIdentity = "other/model:free";
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs: badIdentity, verifiedAt, expiresAt,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, baseEligibilityRaw: baseRaw, now,
  }), /identity/i);

  // Non-zero catalog price / billing uncertainty fails closed.
  const nonzeroPrice = makeKiloNativeSmoke();
  nonzeroPrice.results[0].catalogPricing = { prompt: "0.001", completion: "0" };
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke: nonzeroPrice, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs, verifiedAt, expiresAt,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, baseEligibilityRaw: baseRaw, now,
  }), /zero-price/i);

  // Reused native receipt SHA for adapter proof fails closed.
  const reusedReceipt = makeKiloAdapterProofs();
  reusedReceipt[0].receiptSha256 = kilo.nativeReceiptSha256;
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs: reusedReceipt, verifiedAt, expiresAt,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, baseEligibilityRaw: baseRaw, now,
  }), /Separate FCC adapter/);

  // Unpinned adapter version fails closed.
  const wrongAdapter = makeKiloAdapterProofs();
  wrongAdapter[0].proof.adapter = "free-claude-code@latest";
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs: wrongAdapter, verifiedAt, expiresAt,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, baseEligibilityRaw: baseRaw, now,
  }), /adapter proof artifact invalid/i);

  // Proof artifact claiming role or runtime admission fails closed.
  const selfAdmitted = makeKiloAdapterProofs();
  selfAdmitted[0].proof.roleAdmission = true;
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs: selfAdmitted, verifiedAt, expiresAt,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, baseEligibilityRaw: baseRaw, now,
  }), /adapter proof artifact invalid/i);

  // Authenticated Kilo (not anonymous free) fails closed.
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs, verifiedAt, expiresAt, apiKeyRequired: true,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, baseEligibilityRaw: baseRaw, now,
  }), /anonymous free-only/);

  // Unconditional receipt validation without baseEligibilityRaw rejects expired window, localhost URL, missing family, duplicate route, non-synthetic smoke, nonzero adapter catalog pricing, or omitted non-kilo baseUrl.
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs, verifiedAt, expiresAt: "2026-12-02T11:00:00Z",
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, now,
  }), /Expired/);
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs, verifiedAt, expiresAt,
    billingEvidence: "http://localhost/billing", termsEvidence: kilo.termsEvidence, now,
  }), /evidence reference/);
  const noFamily = makeKiloAdapterProofs();
  delete noFamily[0].modelFamily;
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs: noFamily, verifiedAt, expiresAt,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, now,
  }), /model family/);
  const duplicateProof = makeKiloAdapterProofs();
  duplicateProof[1] = { ...duplicateProof[0] };
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs: duplicateProof, verifiedAt, expiresAt,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, now,
  }), /Duplicate routeId/);
  const nonSynthetic = makeKiloNativeSmoke();
  nonSynthetic.syntheticOnly = false;
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke: nonSynthetic, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs, verifiedAt, expiresAt,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, now,
  }), /native provider smoke/);
  const nonzeroAdapterPrice = makeKiloAdapterProofs();
  nonzeroAdapterPrice[0].proof.results[0].catalogPricing = { prompt: "0", completion: "0.002" };
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "kilo", nativeSmoke, nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs: nonzeroAdapterPrice, verifiedAt, expiresAt,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, now,
  }), /zero-price/i);
  assert.throws(() => verifyProviderEvidenceArtifacts({
    provider: "other", nativeSmoke: { ...makeKiloNativeSmoke(), provider: "other" },
    nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs, verifiedAt, expiresAt,
    billingEvidence: kilo.billingEvidence, termsEvidence: kilo.termsEvidence, now,
  }), /baseUrl is required/);
});

test("selectQualificationCandidate safely rotates failed routes across all 11 roles and pauses when exhausted", () => {
  const baseEligibility = checkWorkerEligibility(makeBaseReceiptRaw(), now);
  const kilo = VERIFIED_EVIDENCE_CATALOG.providers.kilo;
  const qualReceipt = verifyProviderEvidenceArtifacts({
    provider: "kilo",
    nativeSmoke: makeKiloNativeSmoke(),
    nativeSmokeReceiptSha256: kilo.nativeReceiptSha256,
    adapterProofs: makeKiloAdapterProofs(),
    verifiedAt,
    expiresAt,
    billingEvidence: kilo.billingEvidence,
    termsEvidence: kilo.termsEvidence,
    termsRestrictions: kilo.termsRestrictions,
    trialOnly: true,
    now,
  });
  const qualificationEligibility = {
    eligibleRoutes: qualReceipt.providers[0].routes.map(r => ({
      ...r,
      provider: "kilo",
      modelId: r.id.slice("kilo/".length),
      baseUrl: kilo.baseUrl,
      apiFormat: kilo.apiFormat,
      adapter: VERIFIED_EVIDENCE_CATALOG.adapter,
      adapterArtifactSha256: VERIFIED_EVIDENCE_CATALOG.adapterArtifactSha256,
      apiKeyRequired: false,
      billingGuard: "provider-enforced-no-charge",
      paidFallback: false,
      zeroChargeVerified: true,
      termsVerified: true,
      dataClass: "public-source-and-synthetic-only",
      privateOrCustomerData: false,
      trialOnly: true,
      termsRestrictions: kilo.termsRestrictions,
      toolCallingQualified: true,
      adapterQualified: true,
      qualificationOnly: true,
    })),
  };

  // Builder fallback after Groq Q-001 failure selects Kilo Nemotron, never paid fallback.
  const kiranFallback = selectQualificationCandidate({
    role: "kiran-pjm-a",
    stage: "ai:lane-a",
    baseEligibility,
    qualificationEligibility,
    failedRoutes: ["groq/openai/gpt-oss-120b"],
    freeProviders: { groq: true, kilo: true },
  });
  assert.equal(kiranFallback.action, "run");
  assert.equal(kiranFallback.selected, "kilo/nvidia/nemotron-3.5-super-vl:free");
  assert.equal(kiranFallback.eligibilityTier, "experimental-synthetic-qualification-only");
  assert.equal(kiranFallback.productionRuntimeApproved, false);
  assert.equal(kiranFallback.paidFallbackAttempted, false);

  // Reviewer fallback after Groq Qwen failure selects Kilo ERNIE, never Nemotron/gpt-oss.
  const rexFallback = selectQualificationCandidate({
    role: "rex-reviewer",
    stage: "ai:review",
    baseEligibility,
    qualificationEligibility,
    failedRoutes: ["groq/qwen/qwen3.8-27b"],
    builderModel: "kilo/nvidia/nemotron-3.5-super-vl:free",
    freeProviders: { groq: true, kilo: true },
  });
  assert.equal(rexFallback.action, "run");
  assert.equal(rexFallback.selected, "kilo/baidu/ernie-5.5-flash-preview:free");
  assert.equal(rexFallback.modelFamily, "ernie");
  assert.equal(rexFallback.productionRuntimeApproved, false);

  // Quinn author seat (ai:tests) vs challenger seat (ai:tests-review) keep strict seat separation.
  const quinnAuthor = selectQualificationCandidate({
    role: "quinn-qa",
    stage: "ai:tests",
    baseEligibility,
    qualificationEligibility,
    failedRoutes: ["groq/openai/gpt-oss-120b"],
    freeProviders: { groq: true, kilo: true },
  });
  assert.equal(quinnAuthor.selected, "kilo/nvidia/nemotron-3.5-super-vl:free");
  const quinnChallenger = selectQualificationCandidate({
    role: "quinn-qa",
    stage: "ai:tests-review",
    baseEligibility,
    qualificationEligibility,
    failedRoutes: ["groq/qwen/qwen3.8-27b"],
    builderModel: quinnAuthor.selected,
    freeProviders: { groq: true, kilo: true },
  });
  assert.equal(quinnChallenger.selected, "kilo/baidu/ernie-5.5-flash-preview:free");

  // Unavailable providers pause cleanly with zero paid fallback.
  const unavailable = selectQualificationCandidate({
    role: "kiran-pjm-a",
    stage: "ai:lane-a",
    baseEligibility,
    qualificationEligibility,
    freeProviders: {},
  });
  assert.equal(unavailable.action, "pause");
  assert.equal(unavailable.selected, null);
  assert.equal(unavailable.paidFallbackAttempted, false);

  // Quota exhaustion across all eligible models pauses cleanly.
  const exhausted = selectQualificationCandidate({
    role: "dev-coder",
    stage: "ai:build",
    baseEligibility,
    qualificationEligibility,
    failedRoutes: ["groq/openai/gpt-oss-120b", "kilo/nvidia/nemotron-3.5-super-vl:free"],
    freeProviders: { groq: true, kilo: true },
  });
  assert.equal(exhausted.action, "pause");
  assert.equal(exhausted.paidFallbackAttempted, false);

  // Trial-only / experimental routes are blocked for private data or production runtime.
  const privateDataDenied = selectQualificationCandidate({
    role: "dev-coder",
    stage: "ai:build",
    baseEligibility: null,
    qualificationEligibility,
    freeProviders: { kilo: true },
    dataClass: "private-or-confidential",
  });
  assert.equal(privateDataDenied.action, "pause");

  const prodRuntimeDenied = selectQualificationCandidate({
    role: "dev-coder",
    stage: "ai:build",
    baseEligibility,
    qualificationEligibility,
    freeProviders: { groq: true, kilo: true },
    runtimeMode: "production-runtime",
  });
  assert.equal(prodRuntimeDenied.action, "pause");

  // Reviewer-only pool with no builderModel and no builder route fails closed.
  const reviewerOnlyBase = {
    eligibleRoutes: baseEligibility.eligibleRoutes.filter(r => r.id === "groq/qwen/qwen3.8-27b"),
  };
  const reviewerOnlyQual = {
    eligibleRoutes: qualificationEligibility.eligibleRoutes.filter(r => r.id === "kilo/baidu/ernie-5.5-flash-preview:free"),
  };
  const noBuilderContext = selectQualificationCandidate({
    role: "rex-reviewer",
    stage: "ai:review",
    baseEligibility: reviewerOnlyBase,
    qualificationEligibility: reviewerOnlyQual,
    freeProviders: { groq: true, kilo: true },
  });
  assert.equal(noBuilderContext.action, "pause");

  // Verify safe fallback across all 11 canonical AI Org roles.
  const allRoles = [...new Set(Object.values(STAGE_ROLE))];
  assert.equal(allRoles.length, 11);
  for (const role of allRoles) {
    const stage = Object.entries(STAGE_ROLE).find(([, r]) => r === role)[0];
    const isRev = ["quinn-qa", "rex-reviewer"].includes(role) && stage !== "ai:tests";
    const first = selectQualificationCandidate({
      role, stage, baseEligibility, qualificationEligibility,
      builderModel: isRev ? "groq/openai/gpt-oss-120b" : "",
      freeProviders: { groq: true, kilo: true },
    });
    assert.equal(first.action, "run", role);
    const second = selectQualificationCandidate({
      role, stage, baseEligibility, qualificationEligibility,
      failedRoutes: [first.selected],
      builderModel: isRev ? "kilo/nvidia/nemotron-3.5-super-vl:free" : "",
      freeProviders: { groq: true, kilo: true },
    });
    assert.equal(second.action, "run", role);
    assert.notEqual(second.selected, first.selected, role);
    assert.equal(second.productionRuntimeApproved, false, role);
  }

  // Tampered receipt route (billing uncertainty or identity drift) is rejected.
  const tamperedQual = {
    eligibleRoutes: [{
      ...qualificationEligibility.eligibleRoutes[0],
      zeroChargeVerified: false,
    }],
  };
  const tamperedRejected = selectQualificationCandidate({
    role: "dev-coder",
    stage: "ai:build",
    baseEligibility: null,
    qualificationEligibility: tamperedQual,
    freeProviders: { kilo: true },
  });
  assert.equal(tamperedRejected.action, "pause");
  assert.equal(tamperedRejected.skipped[0].reason, "terms-data-scope-or-receipt-rejected");
});

test("QUALIFICATION_CANDIDATE_MATRIX artifacts are reproducible, cover 11 roles / 33 fixtures, and preserve all holds", () => {
  const matrix = buildQualificationCandidateMatrix({ now });
  const storedJson = readFileSync(new URL("../governance/QUALIFICATION_CANDIDATE_MATRIX.json", import.meta.url), "utf8");
  const storedMd = readFileSync(new URL("../governance/QUALIFICATION_CANDIDATE_MATRIX.md", import.meta.url), "utf8");

  assert.equal(storedJson, JSON.stringify(matrix, null, 2) + "\n");
  assert.equal(storedMd, renderQualificationMatrixMarkdown(matrix));
  assert.match(matrixContentDigest(matrix), /^[a-f0-9]{64}$/);

  assert.equal(matrix.rolesCovered, 11);
  assert.equal(matrix.fixturesCovered, 33);
  assert.equal(matrix.trustedAdmissions, 0);
  assert.equal(matrix.productionRuntimeApproved, false);
  assert.equal(matrix.paidFallbackAllowed, false);
  assert.equal(matrix.dataClassPolicy, "public-source-and-synthetic-only");

  const allCases = matrix.roles.flatMap(r => r.fixtures);
  assert.equal(allCases.length, 33);
  assert.deepEqual(allCases.map(c => c.fixtureId).sort(), fixtures.map(f => f.id).sort());
  for (const roleEntry of matrix.roles) {
    assert.ok(roleEntry.stages.every(s => STAGE_ROLE[s] === roleEntry.role));
    assert.equal(roleEntry.primaryBaselineRoute.productionRuntimeApproved, false);
    assert.equal(roleEntry.alternateQualificationRoutes[0].productionRuntimeApproved, false);
    assert.equal(roleEntry.alternateQualificationRoutes[0].trialOnly, true);
    assert.ok(roleEntry.fixtures.every(c => c.admissionState === "not-admitted"));
  }

  // Benchmarks in ROLE_QUALIFICATION_FIXTURES.json remain unmodified and strict.
  const kiran = fixtures.find(f => f.id === "kiran-v1");
  assert.equal(Object.keys(kiran.expected).length, 5);
  assert.match(fixtureHash(kiran), /^[a-f0-9]{64}$/);
});
