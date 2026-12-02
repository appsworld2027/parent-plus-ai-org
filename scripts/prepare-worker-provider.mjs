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
export function prepareWorkerProvider({ route, credentials = {}, legacyGroqKey = "" }) {
  if (!route || typeof route !== "object" || !route.id) throw new Error("Qualified provider route is required");
  const apiKey = route.apiKeyRequired === false ? "" : (credentials[route.provider] || (route.provider === "groq" ? legacyGroqKey : ""));
  if (route.apiKeyRequired !== false && (typeof apiKey !== "string" || !apiKey.trim())) {
    throw new Error("No credential is configured for the selected free provider");
  }
  const env = buildFccEnvironment(route, apiKey);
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
  const route = (eligibility.eligibleRoutes || []).find(item => item.id === routeId);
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
  const prepared = prepareWorkerProvider({ route, credentials, legacyGroqKey: credentialsPath ? "" : (env.GROQ_API_KEY || "") });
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
