import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runStandardWorker, buildRoutesFromEligibility } from "../scripts/standard-worker.mjs";

const router = fileURLToPath(new URL("../scripts/agent-router.mjs", import.meta.url));
const worker = fileURLToPath(new URL("../scripts/standard-worker.mjs", import.meta.url));
const id = "groq/openai/gpt-oss-120b";

test("development router permits standard tool-enabled stages when a provider route is available", () => {
  const root = mkdtempSync(join(tmpdir(), "runtime-enabled-"));
  try {
    const receipt = join(root, "eligibility.json");
    writeFileSync(receipt, JSON.stringify({ eligibleModels: [id], eligibleRoutes: [{
      id, provider: "groq", modelId: "openai/gpt-oss-120b", modelFamily: "gpt-oss",
      apiKeyRequired: false, dataClass: "public-source-and-synthetic-only",
    }] }));
    const result = spawnSync(process.execPath, [router, "--labels", "ai:discovery", "--number", "999",
      "--repo", "appsworld2027/parent-plus-ai-org", "--tool-mode", "standard"], {
      env: { PATH: process.env.PATH, ENGINE_FREE: "true", AI_ORG_WORKER_ELIGIBILITY_FILE: receipt,
        AI_ORG_FREE_MODEL_ROUTING: "{}", AI_ORG_PROVIDER_CREDENTIALS: "{}" }, encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    const routed = JSON.parse(result.stdout);
    assert.equal(routed.action, "run");
    assert.equal(routed.stage, "ai:discovery");
    assert.equal(routed.engine, "free");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("canonical development routing can use an explicitly configured provider without an admission receipt", () => {
  const root = mkdtempSync(join(tmpdir(), "maya-provider-route-"));
  try {
    const result = spawnSync(process.execPath, [router, "--labels", "ai:discovery", "--number", "999",
      "--repo", "appsworld2027/parent-plus-ai-org", "--tool-mode", "standard"], {
      env: { PATH: process.env.PATH, ENGINE_FREE: "true", AI_ORG_PROVIDER_CREDENTIALS: JSON.stringify({ groq: "synthetic-test-key" }) }, encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    const routed = JSON.parse(result.stdout);
    assert.equal(routed.action, "run");
    assert.equal(routed.stage, "ai:discovery");
    assert.equal(routed.free_provider, "groq");
    assert.match(routed.free_model, /^groq\//);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("standard worker CLI reaches input validation instead of an admission hold", () => {
  const root = mkdtempSync(join(tmpdir(), "runtime-cli-enabled-"));
  try {
    const result = spawnSync(process.execPath, [worker, join(root, "route.json"), join(root, "eligibility.json"), "", join(root, "prompt.md")], {
      env: { PATH: process.env.PATH, AI_ORG_ARTIFACT_DIR: join(root, "artifacts") }, encoding: "utf8",
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /ENOENT.*route\.json/);
    assert.doesNotMatch(result.stderr, /standard execution held|controller.*isolation.*held|not admitted/i);
    assert.equal(existsSync(join(root, "artifacts")), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("runtime no longer rejects standard work based on a role-admission ledger", async () => {
  const root = mkdtempSync(join(tmpdir(), "runtime-ledger-debt-"));
  try {
    const workspaceRoot = join(root, "repo");
    const artifactDir = join(root, "artifacts");
    mkdirSync(workspaceRoot);
    const routes = buildRoutesFromEligibility({ eligibleRoutes: [{
      id, provider: "groq", modelId: "openai/gpt-oss-120b", modelFamily: "gpt-oss",
      apiKeyRequired: true, dataClass: "public-source-and-synthetic-only",
    }] });
    const untrusted = join(root, "untrusted.json");
    writeFileSync(untrusted, JSON.stringify({ trustedAdmissionImplemented: false, cases: [] }));
    let calls = 0;
    const result = await runStandardWorker({
      task: "Synthetic test only", stage: "ai:discovery", role: "maya-ai-pm", workspaceRoot,
      artifactDir, admissionPath: untrusted, requireAdmittedRole: true, routes,
      credentials: { groq: "synthetic-test-key" },
      adapterOptions: { fetchImpl: async () => { calls++; throw new Error("synthetic transport reached"); } },
    });
    assert.equal(result.status, "paused");
    assert.equal(result.pauseReason, "transport");
    assert.equal(result.receipt.payload.model.observedModel, "UNKNOWN");
    assert.ok(calls >= 1, "worker reached the model transport without role admission");
    assert.equal(existsSync(artifactDir), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
