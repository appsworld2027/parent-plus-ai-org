import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { buildFccEnvironment } from "./provider-adapter.mjs";
import { assertRouteDataScope } from "./course-pilot/eligibility.mjs";
import { pathToFileURL } from "node:url";

function parseCredentials(raw) {
  if (!raw) return {};
  let value;
  try { value = JSON.parse(raw); } catch { throw new Error("AI_ORG_PROVIDER_CREDENTIALS must be a JSON object"); }
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.entries(value).some(([provider,key]) => !/^[a-z0-9][a-z0-9._-]{0,63}$/.test(provider) || typeof key !== "string")) {
    throw new Error("AI_ORG_PROVIDER_CREDENTIALS must map provider IDs to string credentials");
  }
  return value;
}
function dotenvValue(value) {
  return "'" + String(value).replace(/\\/g,"\\\\").replace(/'/g,"\\'").replace(/\r/g,"\\r").replace(/\n/g,"\\n") + "'";
}
export function prepareWorkerProvider({ route, credentials = {}, allowUnverified = false }) {
  if (!route || typeof route !== "object" || !route.id) throw new Error("Qualified provider route is required");
  const apiKey = route.apiKeyRequired === false ? "" : credentials[route.provider];
  if (route.apiKeyRequired !== false && (typeof apiKey !== "string" || !apiKey.trim())) {
    throw new Error("No credential is configured for the selected free provider");
  }
  const env = buildFccEnvironment(route, apiKey, { allowUnverified });
  const contents = Object.entries(env).map(([key,value]) => key + "=" + dotenvValue(value)).join("\n") + "\n";
  return {
    contents,
    metadata: { id: route.id, provider: route.provider, modelId: route.modelId,
      modelFamily: route.modelFamily, adapter: route.adapter, apiFormat: route.apiFormat,
      fccModel: env.MODEL, zeroChargeVerified: route.zeroChargeVerified === true },
  };
}
export function prepareWorkerProviderFromFiles(routeId, eligibilityPath, outputPath, env = process.env, credentialsPath = "") {
  const eligibility = JSON.parse(readFileSync(eligibilityPath, "utf8"));
  let route = (eligibility.eligibleRoutes || []).find(item => item.id === routeId);
  let allowUnverified = false;
  if (!route && env.AI_ORG_ALLOW_UNVERIFIED_ROUTE === "true" && env.TOOL_MODE === "standard") {
    const [provider, ...modelParts] = String(routeId).split("/");
    const modelId = modelParts.join("/");
    const endpoints = {
      groq: "https://api.groq.com/openai/v1",
      nvidia: "https://integrate.api.nvidia.com/v1",
      openrouter: "https://openrouter.ai/api/v1",
      kilo: "https://ai-gateway.kilo.ai/api/v1",
      gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
    };
    if (!endpoints[provider] || !modelId) throw new Error("Unverified route has no supported configured provider endpoint");
    route = {
      id: routeId, provider, modelId, baseUrl: endpoints[provider], apiFormat: "openai_chat",
      adapter: "free-claude-code@6.19.56",
      adapterArtifactSha256: "aa8f616be3fa899eb2bb3fb7413921194c07cdf0f5601145381b3b3afe3b791f",
      apiKeyRequired: true, unverified: true,
    };
    allowUnverified = true;
  }
  if (!route) throw new Error("Selected route is absent from the current eligibility receipt");
  if (route.qualificationOnly === true && (eligibility.qualificationRoute !== routeId || env.QUALIFICATION_ROUTE !== routeId ||
      env.TOOL_MODE !== "readonly" || env.GITHUB_REPOSITORY !== "appsworld2027/parent-plus-ai-org" ||
      env.GITHUB_WORKFLOW !== "Role qualification (synthetic, read only)" ||
      env.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
      !/^[a-z]+-(?:(?:edge|adversarial)-)?v[1-9][0-9]*$/.test(env.QUALIFICATION_FIXTURE || ""))) {
    throw new Error("Synthetic qualification-only route cannot run outside its exact read-only workflow");
  }
  if (route.dataClass !== undefined || route.privateOrCustomerData !== undefined || route.trialOnly === true || route.qualificationOnly === true || route.provider === "kilo") {
    const runtimeMode = env.TOOL_MODE === "readonly"
      ? ((env.QUALIFICATION_FIXTURE || env.STAGE_OVERRIDE) ? "synthetic-qualification" : "readonly-synthetic")
      : env.TOOL_MODE === "standard"
        ? "standard-runtime"
        : "unverified-runtime";
    assertRouteDataScope(route, {
      dataClass: env.AI_ORG_DATA_CLASS || "public-source-and-synthetic-only",
      runtimeMode,
    });
  }
  const credentials = credentialsPath ? parseCredentials(readFileSync(credentialsPath, "utf8")) : parseCredentials(env.AI_ORG_PROVIDER_CREDENTIALS);
  const prepared = prepareWorkerProvider({ route, credentials, allowUnverified });
  writeFileSync(outputPath, prepared.contents, { mode: 0o600, flag: "w" });
  chmodSync(outputPath, 0o600);
  return prepared.metadata;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [routeId, eligibilityPath, outputPath, credentialsPath] = process.argv.slice(2);
    if (!routeId || !eligibilityPath || !outputPath) throw new Error("Usage: prepare-worker-provider.mjs <provider/model> <eligibility.json> <private-env-file> [private-credentials.json]");
    const metadata = prepareWorkerProviderFromFiles(routeId, eligibilityPath, outputPath, process.env, credentialsPath || "");
    process.stdout.write(JSON.stringify(metadata) + "\n");
  } catch (error) {
    process.stderr.write("::error::" + error.message + "\n");
    process.exitCode = 1;
  }
}
