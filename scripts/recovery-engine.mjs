// Idempotent checkpoint store and recovery reconciliation (P0-A6).
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { dirname, join } from "node:path";

const sha256 = (x) => createHash("sha256").update(x).digest("hex");

export function createRecoveryStore(filePath) {
  function readAll() {
    if (!existsSync(filePath)) return {};
    try { return JSON.parse(readFileSync(filePath, "utf8")); } catch { return {}; }
  }
  function writeAll(data) {
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp-${process.pid}`;
    writeFileSync(tmp, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
    renameSync(tmp, filePath);
  }
  return Object.freeze({
    checkpointKey({ item, stage, target = "default" }) {
      return `${item}:${stage}:${target}`;
    },
    load(key) {
      const all = readAll();
      return all[key] || null;
    },
    save(key, checkpoint) {
      const all = readAll();
      all[key] = { ...checkpoint, updatedAt: new Date().toISOString() };
      writeAll(all);
      return all[key];
    },
    clear(key) {
      const all = readAll();
      delete all[key];
      writeAll(all);
    },
  });
}

export function reconcileRecoveryState({ checkpoint, workspaceRoot } = {}) {
  if (!checkpoint || typeof checkpoint !== "object") {
    return { canResume: true, skipActionKeys: [], driftedFiles: [], missingFiles: [], reason: "Fresh execution without prior checkpoint" };
  }
  const driftedFiles = [];
  const missingFiles = [];
  for (const w of checkpoint.writes || []) {
    if (!w?.path || !w?.afterSha256) continue;
    const abs = join(workspaceRoot, w.path);
    if (!existsSync(abs)) {
      missingFiles.push(w.path);
      continue;
    }
    const currentHash = sha256(readFileSync(abs));
    if (currentHash !== w.afterSha256) {
      driftedFiles.push(w.path);
    }
  }
  if (driftedFiles.length || missingFiles.length) {
    return {
      canResume: false,
      skipActionKeys: [],
      driftedFiles,
      missingFiles,
      reason: `Workspace state drifted since checkpoint (${[...driftedFiles, ...missingFiles].join(", ")})`,
    };
  }
  return {
    canResume: true,
    skipActionKeys: Array.isArray(checkpoint.completedActions) ? [...checkpoint.completedActions] : [],
    driftedFiles: [],
    missingFiles: [],
    reason: "Checkpoint verified against disk; safe to resume idempotently",
  };
}
