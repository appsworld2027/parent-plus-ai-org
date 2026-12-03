import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDeploymentHistoryStore, deployAndVerifyPreview } from "../scripts/release-ops.mjs";

test("release-ops: verifies exact deployed commit, smoke & health, and auto-rolls back on failure", async () => {
  const root = mkdtempSync(join(tmpdir(), "release-ops-"));
  const store = createDeploymentHistoryStore(join(root, "deployments.json"));
  const commit = "a".repeat(40);

  try {
    const okRun = await deployAndVerifyPreview({
      environment: "preview",
      targetCommitSha: commit,
      requiredEnvKeys: ["APP_ORIGIN"],
      presentEnvKeys: ["APP_ORIGIN"],
      buildFn: async () => ({ ok: true, artifactSha: "b".repeat(64) }),
      deployFn: async () => ({ deploymentId: "dep-1", url: "https://preview-1.example.invalid", runningCommitSha: commit }),
      smokeFn: async () => ({ ok: true }),
      healthFn: async () => ({ ok: true }),
      rollbackFn: async () => ({ ok: true }),
      historyStore: store,
    });
    assert.equal(okRun.ok, true);
    assert.equal(okRun.status, "verified");
    assert.equal(okRun.rolledBack, false);

    // Failed smoke triggers automatic rollback and records history
    let rolledBack = false;
    const failedSmoke = await deployAndVerifyPreview({
      environment: "preview",
      targetCommitSha: commit,
      buildFn: async () => ({ ok: true, artifactSha: "b".repeat(64) }),
      deployFn: async () => ({ deploymentId: "dep-2", url: "https://preview-2.example.invalid", runningCommitSha: commit }),
      smokeFn: async () => ({ ok: false, reason: "HTTP 500 on /inbox" }),
      healthFn: async () => ({ ok: true }),
      rollbackFn: async () => { rolledBack = true; return { ok: true }; },
      historyStore: store,
    });
    assert.equal(failedSmoke.ok, false);
    assert.equal(failedSmoke.status, "rolled-back");
    assert.equal(rolledBack, true);

    // Production without explicit release authorization is rolled back / blocked
    const prodBlocked = await deployAndVerifyPreview({
      environment: "production",
      targetCommitSha: commit,
      releaseAuthorized: false,
      buildFn: async () => ({ ok: true, artifactSha: "b".repeat(64) }),
      deployFn: async () => ({ deploymentId: "dep-3", url: "https://app.example.invalid", runningCommitSha: commit }),
      smokeFn: async () => ({ ok: true }),
      healthFn: async () => ({ ok: true }),
      rollbackFn: async () => ({ ok: true }),
      historyStore: store,
    });
    assert.equal(prodBlocked.ok, false);
    assert.match(prodBlocked.reason, /release authorization/i);
    assert.equal(store.list().length, 3);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
