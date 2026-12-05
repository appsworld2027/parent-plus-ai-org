// Non-inference preflight for the two exact Q-001 routes.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { checkWorkerEligibility } from "./course-pilot/eligibility.mjs";
import { verifyCurrentQualificationRoute } from "./verify-qualification-route-now.mjs";
import { createQ001SigningProof, deriveQ001ControllerKey, verifyQ001SigningProof } from "./q001-signing.mjs";

export const Q001_ROUTES = Object.freeze({
  builder: "openrouter/nvidia/nemotron-3.5-super-vl:free",
  reviewer: "groq/qwen/qwen3.8-27b",
});

async function readJsonLimited(response, label) {
  const reader = response.body?.getReader();
  if (!reader) throw Error(`Q-001 ${label} response was unavailable`);
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1_000_000) {
      await reader.cancel().catch(() => {});
      throw Error(`Q-001 ${label} response exceeded its limit`);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw Error(`Q-001 ${label} response was invalid`); }
}

export async function verifyQ001ProviderPreflight({ mode, ownerEligibilityRaw, openRouterApiKey, groqApiKey,
  controllerRootKey, builderSigningProof, signingBinding, fetchImpl = fetch }) {
  if (!['builder', 'reviewer'].includes(mode)) throw Error("Q-001 preflight mode is invalid");
  deriveQ001ControllerKey(controllerRootKey);
  if (mode === 'builder' && (typeof openRouterApiKey !== "string" || !openRouterApiKey.trim())) {
    throw Error("Q-001 builder credential is missing");
  }
  if (mode === 'reviewer' && (typeof groqApiKey !== "string" || !groqApiKey.trim())) {
    throw Error("Q-001 reviewer credential is missing");
  }
  if (mode === 'reviewer' && !verifyQ001SigningProof(controllerRootKey, builderSigningProof, signingBinding)) {
    throw Error("Q-001 signing keys do not match across environments");
  }
  const eligibility = checkWorkerEligibility(ownerEligibilityRaw);
  for (const id of Object.values(Q001_ROUTES)) {
    if (eligibility.eligibleModels.filter(candidate => candidate === id).length !== 1) {
      throw Error("Q-001 exact model is missing from current eligibility evidence");
    }
  }
  if (mode === 'builder') {
    const builder = await verifyCurrentQualificationRoute(Q001_ROUTES.builder, eligibility, fetchImpl);
    if (builder.currentCatalogZero !== true || builder.toolsListed !== true) {
      throw Error("Q-001 OpenRouter exact route lacks current zero-price and tool evidence");
    }
    // Credential-scoped GET validates the existing provider key without inference.
    const response = await fetchImpl("https://openrouter.ai/api/v1/key", {
      method: "GET", headers: { Accept: "application/json", Authorization: `Bearer ${openRouterApiKey}` },
      redirect: "error", signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw Error("Q-001 OpenRouter credential could not be verified");
    }
    const account = await readJsonLimited(response, "OpenRouter credential check");
    if (!account || typeof account.data !== "object" || account.data === null || Array.isArray(account.data)) {
      throw Error("Q-001 OpenRouter credential response was invalid");
    }
    return { mode, builder: { route: Q001_ROUTES.builder, currentZeroPriceCatalog: true,
      toolCallingListed: true, credentialAvailable: true }, signingProof: createQ001SigningProof(controllerRootKey, signingBinding) };
  }

  const reviewerRoute = eligibility.eligibleRoutes.find(route => route.id === Q001_ROUTES.reviewer);
  if (!reviewerRoute || reviewerRoute.provider !== "groq" || reviewerRoute.modelId !== "qwen/qwen3.8-27b" ||
      reviewerRoute.zeroChargeVerified !== true || reviewerRoute.termsVerified !== true ||
      reviewerRoute.billingGuard !== "provider-enforced-no-charge" || reviewerRoute.paidFallback !== false) {
    throw Error("Q-001 Groq route lacks current no-charge eligibility evidence");
  }

  // This is a credential-scoped model-list GET, never an inference request.
  const response = await fetchImpl("https://api.groq.com/openai/v1/models", {
    method: "GET", headers: { Accept: "application/json", Authorization: `Bearer ${groqApiKey}` },
    redirect: "error", signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw Error("Q-001 Groq model availability could not be verified");
  }
  const catalog = await readJsonLimited(response, "Groq model catalogue");
  const matches = Array.isArray(catalog?.data) ? catalog.data.filter(row => row?.id === "qwen/qwen3.8-27b") : [];
  if (matches.length !== 1) throw Error("Q-001 exact Groq reviewer model is not uniquely available");

  // Provider API and registry cannot establish per-request billing.
  return { mode, reviewer: { route: Q001_ROUTES.reviewer, availableForCredential: true,
    zeroChargeEvidence: "current-owner-registry", billing: "UNKNOWN" }, signingKeyParityVerified: true };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const ownerEligibilityRaw = readFileSync("governance/PILOT_PROVIDER_REGISTRY.json", "utf8");
    const mode = process.env.Q001_PREFLIGHT_MODE;
    const report = await verifyQ001ProviderPreflight({ mode, ownerEligibilityRaw,
      openRouterApiKey: process.env.OPEN_ROUTER_KEY, groqApiKey: process.env.GROQ_API_KEY,
      controllerRootKey: process.env.AI_ORG_RECEIPT_HMAC_KEY,
      builderSigningProof: process.env.BUILDER_SIGNING_PROOF,
      signingBinding: { runId: process.env.RUN_ID, sourceSha: process.env.SOURCE_SHA, attempt: Number(process.env.RUN_ATTEMPT) },
      fetchImpl: fetch });
    if (mode === "builder") {
      const output = process.env.GITHUB_OUTPUT;
      if (!output || !/^[a-f0-9]{64}$/.test(report.signingProof)) throw Error("Q-001 signing preflight output is unavailable");
      const { appendFileSync } = await import("node:fs");
      appendFileSync(output, `signing_proof=${report.signingProof}\n`, { mode: 0o600 });
      console.log("Q-001 builder credential and signing preflight passed");
    } else {
      console.log("Q-001 reviewer credential and signing parity preflight passed");
    }
  } catch (error) {
    console.error("Q-001 provider preflight failed: " + error.message);
    process.exitCode = 1;
  }
}
