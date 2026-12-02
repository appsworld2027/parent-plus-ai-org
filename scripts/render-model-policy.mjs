import { readFileSync, writeFileSync } from "node:fs";

const policyPath = new URL("../governance/AUTONOMY_POLICY.json", import.meta.url);
const docsPath = new URL("../governance/FREE_MODEL_ROUTING.md", import.meta.url);
export function renderRoutingPolicy(policy) {
  const e = policy.execution, p = e.providerPolicy, freedom = e.modelFreedom;
  return [
    "# Free-model routing (generated)",
    "",
    "Generated from AUTONOMY_POLICY.json. Do not edit manually; run npm run ai:policy:docs.",
    "Configured routes are not proof of provider availability, free entitlement or model qualification.",
    "",
    "| Setting | Authority |",
    "|---|---|",
    "| Allowed engines | " + e.allowedEngines.join(", ") + " |",
    "| Legacy ordinary builder preference | " + p.builderPreference.join(", ") + " |",
    "| Legacy independent reviewer preference | " + p.independentReviewer + " |",
    "| Supervised synthetic evaluation builders | " + p.evaluationBuilderPreference.join(", ") + " |",
    "| Legacy NVIDIA runtime mode | " + p.nvidiaMode + " |",
    "| Legacy NVIDIA reviewer route enabled | " + p.nvidiaReviewerEnabled + " |",
    "| Distinct reviewer model family | " + p.reviewerModelFamilyMustDifferFromBuilder + " |",
    "| Subscription authentication | " + p.subscriptionAuthentication + " |",
    "| Provider eligibility | " + p.eligibilityRequired + " via " + p.eligibilityVariable + " (" + p.billingGuard + "; missing/expired/invalid → " + p.unverifiedAction + ") |",
    "| Provider selection | " + freedom.providerSelection + " |",
    "| Provider allowlist | " + (freedom.providerAllowlist.length ? freedom.providerAllowlist.join(", ") : "none") + " |",
    "| Model allowlist | " + (freedom.modelAllowlist.length ? freedom.modelAllowlist.join(", ") : "none") + " |",
    "| Provider/model discovery | providers=" + freedom.discoverProviders + "; models=" + freedom.discoverModels + " |",
    "| Preferences | advisory=" + freedom.preferencesAreAdvisory + " |",
    "| Free-route fallback | " + freedom.fallback + " |",
    "| Adapter qualification | required=" + freedom.requireAdapterQualification + "; tool calling=" + freedom.requireToolCallingQualification + " |",
    "| Paid inference | allowed=" + freedom.paidInferenceAllowed + "; paid fallback=" + freedom.paidFallbackAllowed + " |",
    "| Runtime migration | " + freedom.runtimeMigration + " |",
    "| Paid fallback | " + p.paidFallback + " |",
    "| Quota exhaustion | " + p.quotaExhaustion + " |",
    "| Legacy bootstrap candidates (advisory only) | " + (p.freeFallbackCatalog?.providers?.join(", ") || "none") + " (not an allowlist; zero-charge eligibility required) |",
    "| Legacy builder preference chain | " + (p.freeFallbackCatalog?.builderFallbackChain?.join(" → ") || "none") + " |",
    "| Legacy reviewer preference chain | " + (p.freeFallbackCatalog?.reviewerFallbackChain?.join(" → ") || "none") + " |",
    "",
    "GitHub Actions is the canonical unattended orchestrator. Studio model recommendations are advisory.",
    ""
  ].join("\n");
}

const expected = renderRoutingPolicy(JSON.parse(readFileSync(policyPath, "utf8")));
if (process.argv.includes("--check")) {
  if (readFileSync(docsPath, "utf8") !== expected) throw Error("Generated free-model routing documentation is stale; run npm run ai:policy:docs.");
} else {
  writeFileSync(docsPath, expected);
}
