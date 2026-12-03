import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runStandardWorker } from "../scripts/standard-worker.mjs";

const router = fileURLToPath(new URL("../scripts/agent-router.mjs", import.meta.url));
const worker = fileURLToPath(new URL("../scripts/standard-worker.mjs", import.meta.url));
const id = "groq/openai/gpt-oss-120b";

test("A-ADMIT-01: live router holds standard and unknown modes despite eligible synthetic route metadata", () => {
  const root = mkdtempSync(join(tmpdir(), "runtime-admission-"));
  try {
    const receipt = join(root, "eligibility.json");
    // Only inert routing metadata; the CLI here never invokes a provider.
    writeFileSync(receipt, JSON.stringify({
      eligibleModels: [id], eligibleRoutes: [{
        id, provider: "groq", modelId: "openai/gpt-oss-120b",
        modelFamily: "gpt-oss", apiKeyRequired: false,
        dataClass: "public-source-and-synthetic-only",
        zeroChargeVerified: true, termsVerified: true, paidFallback: false,
      }],
    }));
    const env = { PATH: process.env.PATH, ENGINE_FREE: "true",
      AI_ORG_WORKER_ELIGIBILITY_FILE: receipt, AI_ORG_FREE_MODEL_ROUTING: "{}",
      AI_ORG_PROVIDER_CREDENTIALS: "{}" };
    const base = [router, "--labels", "ai:discovery", "--number", "999",
      "--repo", "appsworld2027/parent-plus-ai-org"];
    function route(args) {
      const result = spawnSync(process.execPath, [...base, ...args], { env, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      return JSON.parse(result.stdout);
    }
    // Positive control: routing for the no-tool readonly synthetic path is not disabled.
    assert.equal(route(["--tool-mode", "readonly"]).action, "run");
    for (const args of [[], ["--tool-mode", "standard"], ["--tool-mode", "unrecognized"]]) {
      const result = route(args);
      assert.equal(result.action, "pause", `must hold mode ${args.join(" ") || "default"}`);
      assert.match(result.reason, /standard execution held|tool-enabled execution held|not admitted/i);
      assert.equal(result.prompt, undefined);
      assert.equal(result.free_model, undefined);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("A-ADMIT-02: direct standard CLI is held before reading provider and task files", () => {
  const root = mkdtempSync(join(tmpdir(), "runtime-cli-admission-"));
  try {
    const inputs = ["route.json", "provider.json", "credentials.json", "prompt.md"].map(name => join(root, name));
    const result = spawnSync(process.execPath, [worker, ...inputs], {
      env: { PATH: process.env.PATH, AI_ORG_ARTIFACT_DIR: join(root, "artifacts") },
      encoding: "utf8",
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /standard execution held|tool-enabled execution held|not admitted/i);
    assert.equal(existsSync(join(root, "artifacts")), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("A-ADMIT-03: explicitly required admission rejects missing or untrusted ledger before broker or artifacts", async () => {
  const root = mkdtempSync(join(tmpdir(), "runtime-ledger-admission-"));
  try {
    const workspaceRoot = join(root, "repo");
    mkdirSync(workspaceRoot);
    const untrusted = join(root, "untrusted.json");
    writeFileSync(untrusted, JSON.stringify({ trustedAdmissionImplemented: false,
      cases: [{ id: "Q-007", fixture: "maya-v1", state: "admitted" }] }));
    for (const [i, admissionPath] of ["", join(root, "missing.json"), untrusted].entries()) {
      let calls = 0;
      const artifactDir = join(root, "artifacts-" + i);
      await assert.rejects(runStandardWorker({
        task: "Synthetic test only", stage: "ai:discovery", role: "maya-ai-pm",
        workspaceRoot, artifactDir, admissionPath, requireAdmittedRole: true,
        adapterOptions: { fetchImpl: async () => { calls++; throw Error("unexpected inference"); } },
      }), /admission|qualification|not admitted/i);
      assert.equal(calls, 0);
      assert.equal(existsSync(artifactDir), false, "unadmitted worker must not create artifacts");
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
