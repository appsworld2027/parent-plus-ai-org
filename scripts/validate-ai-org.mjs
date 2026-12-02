import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../", import.meta.url);
const at = (path) => new URL(path, root);
const fail = (message) => { throw new Error(message); };

const pkg = JSON.parse(readFileSync(at("package.json")));
if (pkg.devDependencies["@open-mercato/cezar"] !== "0.20.0") {
  fail("Cezar must be pinned to stable version 0.20.0");
}

const lock = JSON.parse(readFileSync(at("package-lock.json")));
const installed = lock.packages?.["node_modules/@open-mercato/cezar"]?.version;
if (installed !== "0.20.0") fail(`Installed Cezar version is ${installed || "missing"}`);

const manifest = JSON.parse(readFileSync(at("third_party/superpowers/manifest.json")));
if (manifest.version !== "7.0.2" || !/^[0-9a-f]{40}$/.test(manifest.commit)) {
  fail("Superpowers version and commit must be pinned");
}

if (existsSync(at(".codex"))) fail("Codex agent definitions are retired; .codex/ must not be present");

const skillRoot = at(".ai/skills/superpowers/");
const skillCount = readdirSync(skillRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && existsSync(join(skillRoot.pathname, entry.name, "SKILL.md")))
  .length;
if (skillCount < 15) fail(`Expected at least 15 Superpowers skills, found ${skillCount}`);

for (const path of [
  ".ai/cezar/config.json",
  ".ai/cezar/workflows/one-team-delivery.yaml",
  ".ai/cezar/workflows/two-team-delivery.yaml",
  ".ai/cezar/workflows/pr-independent-qa.yaml",
  ".ai/cezar/workflows/daily-founder-report.yaml",
  ".ai/automation-templates.json",
  ".ai/skills/parent-plus-database.md",
  ".ai/skills/parent-plus-integration.md",
]) {
  if (!existsSync(at(path))) fail(`Missing required AI organization file: ${path}`);
}

const oneTeam = readFileSync(at(".ai/cezar/workflows/one-team-delivery.yaml"), "utf8");
for (const gate of ["writing-plans", "test-driven-development", "verification-before-completion", "npm run ai:verify"]) {
  if (!oneTeam.includes(gate)) fail(`One-team workflow is missing ${gate}`);
}

const prQa = readFileSync(at(".ai/cezar/workflows/pr-independent-qa.yaml"), "utf8");
for (const gate of ["npm run check", "ai-workspace/pilots/parentplus-ai-pilot/feedback.test.mjs", "No recognized deterministic project quality command"]) {
  if (!prQa.includes(gate)) fail(`PR QA workflow is missing portable gate ${gate}`);
}

const automations = JSON.parse(readFileSync(at(".ai/automation-templates.json")));
if (automations.automations?.length !== 2) fail("Expected two portable automations");

const autonomy = JSON.parse(readFileSync(at("governance/AUTONOMY_POLICY.json")));
const providerPolicy = autonomy.execution?.providerPolicy;
const modelFreedom = autonomy.execution?.modelFreedom;
if (modelFreedom?.providerSelection !== "provider-agnostic" ||
    !Array.isArray(modelFreedom.providerAllowlist) || modelFreedom.providerAllowlist.length !== 0 ||
    !Array.isArray(modelFreedom.modelAllowlist) || modelFreedom.modelAllowlist.length !== 0 ||
    modelFreedom.discoverProviders !== true || modelFreedom.discoverModels !== true ||
    modelFreedom.preferencesAreAdvisory !== true ||
    modelFreedom.paidInferenceAllowed !== false || modelFreedom.paidFallbackAllowed !== false ||
    autonomy.execution.legacyModelPreferencesOnly !== true || autonomy.execution.providerPolicy?.legacyBootstrapPreferencesOnly !== true) {
  fail("Founder model policy must remain provider/model agnostic and free-only");
}
const modelFreedomSpec = readFileSync(at("governance/MODEL_PROVIDER_AGNOSTIC_ROUTING.md"), "utf8");
if (!existsSync(at("governance/PROVIDER_ELIGIBILITY_RECEIPT_SCHEMA.md"))) {
  fail("Generic provider eligibility receipt schema is missing");
}
if (!existsSync(at("scripts/provider-adapter.mjs"))) {
  fail("Provider-neutral FCC adapter builder is missing");
}
if (!existsSync(at("scripts/prepare-worker-provider.mjs"))) {
  fail("Dynamic provider credential preparation helper is missing");
}
if (!modelFreedomSpec.includes("There is no provider allowlist or model allowlist") ||
    !modelFreedomSpec.includes("The canonical worker's read-only synthetic path is now provider-neutral")) {
  fail("Provider-agnostic model routing specification is missing or inconsistent");
}
if (providerPolicy?.eligibilityRequired !== true ||
    providerPolicy?.eligibilityVariable !== "AI_ORG_PROVIDER_ELIGIBILITY" ||
    providerPolicy?.billingGuard !== "provider-enforced-no-charge" ||
    providerPolicy?.unverifiedAction !== "pause" ||
    providerPolicy?.receiptMaxAgeDays !== 30) {
  fail("Free inference must require a current provider-enforced zero-charge eligibility receipt");
}
const worker = readFileSync(at(".github/workflows/agent-worker.yml"), "utf8");
if (!worker.includes("AI_ORG_PROVIDER_ELIGIBILITY: ${{ vars.AI_ORG_PROVIDER_ELIGIBILITY }}") ||
    !worker.includes("steps.provider_eligibility.outputs.eligible == 'true'") ||
    !worker.includes("AI_ORG_PROVIDER_CREDENTIALS: ${{ secrets.AI_ORG_PROVIDER_CREDENTIALS }}") ||
    !worker.includes("prepare-worker-provider.mjs") ||
    !worker.includes("Actual FCC provider tool-call preflight: PASS") ||
    worker.includes("Only the provider-eligible Groq") || worker.includes("Only the verified Groq route")) {
  fail("Canonical agent worker is missing provider-neutral, receipt-gated FCC routing");
}
const charter = readFileSync(at("FOUNDER_OPERATING_CHARTER.md"), "utf8");
const handbook = readFileSync(at("AGENTS.md"), "utf8");
if (!charter.includes("Chat assistants, coding agents and work agents from any AI tool") ||
    !charter.includes("AI_ORG_PROVIDER_ELIGIBILITY") ||
    !charter.includes("does not expand external repository or production permissions") ||
    !handbook.includes("Use browser control after suitable direct routes")) {
  fail("Canonical governance must define tool delegation, browser fallback and free inference");
}
const legacyRunner = readFileSync(at("org.py"), "utf8");
if (/subprocess\.run|codex\s+exec|\.codex\/agents/.test(legacyRunner) ||
    !legacyRunner.includes("Legacy Codex execution is disabled")) {
  fail("Legacy Codex execution must remain retired");
}

const cezarConfig = JSON.parse(readFileSync(at(".ai/cezar/config.json"), "utf8"));
if (cezarConfig.defaultRunner === "codex" || cezarConfig.defaultRunner !== "claude") {
  fail(`Cezar defaultRunner must not be codex (expected claude, got ${cezarConfig.defaultRunner})`);
}
for (const wf of [
  ".ai/cezar/workflows/one-team-delivery.yaml",
  ".ai/cezar/workflows/two-team-delivery.yaml",
  ".ai/cezar/workflows/pr-independent-qa.yaml",
  ".ai/cezar/workflows/daily-founder-report.yaml",
]) {
  const content = readFileSync(at(wf), "utf8");
  if (/^\s*runner:\s*codex\b/im.test(content)) {
    fail(`Cezar workflow ${wf} still references retired codex runner`);
  }
}
const historicalRoles = JSON.parse(readFileSync(at("pilot/evidence/live-roles.json"), "utf8"));
if (historicalRoles.currentQualification !== false) {
  fail("pilot/evidence/live-roles.json must explicitly record currentQualification: false");
}

const dashboard = readFileSync(at(".github/workflows/dashboard.yml"), "utf8");
if (!dashboard.includes("scripts/course-pilot/eligibility.mjs") ||
    !dashboard.includes("AI_ORG_PROVIDER_ELIGIBILITY") ||
    dashboard.includes("NVIDIA_NIM_API_KEY")) {
  fail("Dashboard workflow must gate ENGINE_FREE on verified AI_ORG_PROVIDER_ELIGIBILITY, never NVIDIA_NIM_API_KEY");
}

const workflowDir = at(".github/workflows/");
for (const file of readdirSync(workflowDir).filter((name) => /\.ya?ml$/.test(name))) {
  const text = readFileSync(new URL(file, workflowDir), "utf8");
  if (/CODEX_AUTH|\bcodex\s+exec\b|runner:\s*codex\b/i.test(text)) {
    fail(`GitHub workflow ${file} contains prohibited Codex runner reference`);
  }
}

console.log(`AI organization valid: Cezar ${installed} (mock-only live gate), Superpowers ${manifest.version}, ${skillCount} skills, 4 workflows, 2 automations, provider eligibility fail-closed.`);
