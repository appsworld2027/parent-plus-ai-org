import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createRecoveryStore, reconcileRecoveryState } from "../scripts/recovery-engine.mjs";

const sha = (x) => createHash("sha256").update(x).digest("hex");

test("recovery-engine: saves idempotent checkpoints, skips applied actions on clean state, and holds on drift", () => {
  const root = mkdtempSync(join(tmpdir(), "recovery-eng-"));
  const workspace = join(root, "repo");
  mkdirSync(join(workspace, "src"), { recursive: true });
  const content = "export const v = 2;\n";
  writeFileSync(join(workspace, "src/index.js"), content);

  const store = createRecoveryStore(join(root, "checkpoints.json"));
  const key = store.checkpointKey({ item: "42", stage: "ai:build", target: "abc:def" });
  store.save(key, {
    runId: "900",
    attempt: 1,
    stage: "ai:build",
    completedActions: ["edit_file:1234"],
    writes: [{ path: "src/index.js", afterSha256: sha(content) }],
  });

  const loaded = store.load(key);
  assert.equal(loaded.runId, "900");

  const clean = reconcileRecoveryState({ checkpoint: loaded, workspaceRoot: workspace });
  assert.equal(clean.canResume, true);
  assert.deepEqual(clean.skipActionKeys, ["edit_file:1234"]);
  assert.deepEqual(clean.driftedFiles, []);

  // Simulate external drift on disk -> hold instead of overwriting
  writeFileSync(join(workspace, "src/index.js"), "export const v = 999;\n");
  const drifted = reconcileRecoveryState({ checkpoint: loaded, workspaceRoot: workspace });
  assert.equal(drifted.canResume, false);
  assert.deepEqual(drifted.driftedFiles, ["src/index.js"]);

  rmSync(root, { recursive: true, force: true });
});
