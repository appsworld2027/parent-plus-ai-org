// Non-inference preflight for the two exact Q-001 routes.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { checkWorkerEligibility } from "./course-pilot/eligibility.mjs";
import { verifyCurrentQualificationRoute } from "./verify-qualification-route-now.mjs";

export const Q001_ROUTES = Object.freeze({
  builder: "openrouter/nvidia/nemotron-3.5-super-vl:free",
  reviewer: "groq/qwen/qwen3.8-27b",
});

export async function verifyQ001ProviderPreflight({ ownerEligibilityRaw, groqApiKey, fetchImpl = fetch }) {
  if (typeof groqApiKey !== "string" || !groqApiKey.trim()) throw Error("Q-001 reviewer credential is missing");
  const eligibility = checkWorkerEligibility(ownerEligibilityRaw);
  for (const id of Object.values(Q001_ROUTES)) {
    if (eligibility.eligibleModels.filter(candidate => candidate === id).length !== 1) {
      throw Error("Q-001 exact model is missing from current eligibility evidence");
    }
  }
  const builder = await verifyCurrentQualificationRoute(Q001_ROUTES.builder, eligibility, fetchImpl);
  if (builder.currentCatalogZero !== true || builder.toolsListed !== true) {
    throw Error("Q-001 OpenRouter exact route lacks current zero-price and tool evidence");
  }
  const reviewerRoute = eligibility.eligibleRoutes.find(route => route.id === Q001_ROUTES.reviewer);
  if (!reviewerRoute || reviewerRoute.provider !== "groq" || reviewerRoute.modelId !== "qwen/qwen3.8-27b" ||
      reviewerRoute.zeroChargeVerified !== true || reviewerRoute.termsVerified !== true ||
      reviewerRoute.billingGuard !== "provider-enforced-no-charge" || reviewerRoute.paidFallback !== false) {
    throw Error("Q-001 Groq route lacks current no-charge eligibility evidence");
  }

  // This is a credential-scoped model-list GET, never an inference request.
  const response = await fetchImpl("https://api.groq.com/openai/v1/models", {
    method: "GET",
    headers: { Accept: "application/json", Authorization: `Bearer ${groqApiKey}` },
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw Error("Q-001 Groq model availability could not be verified");
  }
  const reader = response.body?.getReader();
  if (!reader) throw Error("Q-001 Groq model catalogue was unavailable");
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1_000_000) {
      await reader.cancel().catch(() => {});
      throw Error("Q-001 Groq model catalogue exceeded its response limit");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let catalog;
  try { catalog = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw Error("Q-001 Groq model catalogue was invalid"); }
  const matches = Array.isArray(catalog?.data) ? catalog.data.filter(row => row?.id === "qwen/qwen3.8-27b") : [];
  if (matches.length !== 1) throw Error("Q-001 exact Groq reviewer model is not uniquely available");

  // The registry and model-list endpoint do not expose account billing records.
  return {
    builder: { route: Q001_ROUTES.builder, currentZeroPriceCatalog: true, toolCallingListed: true },
    reviewer: { route: Q001_ROUTES.reviewer, availableForCredential: true,
      zeroChargeEvidence: "current-owner-registry", billing: "UNKNOWN" },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const ownerEligibilityRaw = readFileSync("governance/PILOT_PROVIDER_REGISTRY.json", "utf8");
    const report = await verifyQ001ProviderPreflight({ ownerEligibilityRaw,
      groqApiKey: process.env.Q001_GROQ_FREE_KEY, fetchImpl: fetch });
    console.log(JSON.stringify(report));
  } catch (error) {
    console.error("Q-001 provider preflight failed: " + error.message);
    process.exitCode = 1;
  }
}
