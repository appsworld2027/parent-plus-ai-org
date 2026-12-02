// Autonomous Deployment, Smoke Verification, Rollback & History Store for Sam (P0-G).
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { dirname } from "node:path";

const SHA40 = /^[a-f0-9]{40}$/;

export function verifyReleaseReadiness({
  environment = "preview",
  targetCommitSha,
  deployedCommitSha,
  buildArtifactSha = "",
  independentReviewPassed = false,
  qaEvaluationPassed = false,
  secretScanClean = false,
  requiredEnvKeys = [],
  presentEnvKeys = [],
  releaseAuthorized = false,
} = {}) {
  const blockers = [];
  if (!["development", "staging", "preview", "production"].includes(environment)) {
    blockers.push(`Unknown environment: ${environment}`);
  }
  if (!SHA40.test(targetCommitSha || "")) blockers.push("Invalid targetCommitSha");
  if (!SHA40.test(deployedCommitSha || "") || deployedCommitSha !== targetCommitSha) {
    blockers.push("Exact deployed commit does not match targetCommitSha");
  }
  if (!buildArtifactSha) blockers.push("Missing build/package artifact digest");
  if (!independentReviewPassed) blockers.push("Independent review approval missing");
  if (!qaEvaluationPassed) blockers.push("Independent QA verification missing");
  if (!secretScanClean) blockers.push("Secret hygiene scan did not pass");
  const missingEnv = (requiredEnvKeys || []).filter((k) => !(presentEnvKeys || []).includes(k));
  if (missingEnv.length) blockers.push(`Missing required environment configuration: ${missingEnv.join(", ")}`);
  if (environment === "production" && !releaseAuthorized) {
    blockers.push("Production release authorization missing");
  }
  return { ok: blockers.length === 0, blockers };
}

export function createDeploymentHistoryStore(filePath) {
  function readAll() {
    if (!existsSync(filePath)) return [];
    try { return JSON.parse(readFileSync(filePath, "utf8")); } catch { return []; }
  }
  function writeAll(rows) {
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = `${filePath}.tmp-${process.pid}`;
    writeFileSync(tmp, JSON.stringify(rows, null, 2) + "\n", { mode: 0o600 });
    renameSync(tmp, filePath);
  }
  return Object.freeze({
    list: () => readAll(),
    append: (entry) => {
      const rows = readAll();
      const row = { id: `dep-${rows.length + 1}`, recordedAt: new Date().toISOString(), ...entry };
      rows.push(row);
      writeAll(rows);
      return row;
    },
  });
}

export async function deployAndVerifyPreview({
  environment = "preview",
  targetCommitSha,
  buildFn,
  deployFn,
  smokeFn,
  healthFn,
  rollbackFn,
  historyStore = null,
  independentReviewPassed = true,
  qaEvaluationPassed = true,
  secretScanClean = true,
  requiredEnvKeys = [],
  presentEnvKeys = [],
  releaseAuthorized = false,
} = {}) {
  const build = await buildFn({ commitSha: targetCommitSha, environment });
  if (!build?.ok || !build.artifactSha) {
    const failed = { ok: false, stage: "build", reason: "Application build/packaging failed", rolledBack: false };
    historyStore?.append({ environment, targetCommitSha, status: "build-failed", rolledBack: false });
    return failed;
  }

  const deployed = await deployFn({
    environment,
    commitSha: targetCommitSha,
    artifactSha: build.artifactSha,
  });

  const readiness = verifyReleaseReadiness({
    environment,
    targetCommitSha,
    deployedCommitSha: deployed?.runningCommitSha || "",
    buildArtifactSha: build.artifactSha,
    independentReviewPassed,
    qaEvaluationPassed,
    secretScanClean,
    requiredEnvKeys,
    presentEnvKeys,
    releaseAuthorized,
  });

  const smoke = readiness.ok ? await smokeFn({ url: deployed.url, commitSha: targetCommitSha }) : { ok: false, reason: "Readiness failed" };
  const health = readiness.ok && smoke?.ok ? await healthFn({ url: deployed.url }) : { ok: false, reason: smoke?.reason || "Smoke failed" };

  if (!readiness.ok || !smoke?.ok || !health?.ok) {
    const rollback = await rollbackFn({ environment, deploymentId: deployed?.deploymentId, targetCommitSha });
    const reason = !readiness.ok
      ? readiness.blockers.join("; ")
      : !smoke?.ok
        ? `Post-deployment smoke failed: ${smoke?.reason || "unknown"}`
        : `Health check failed: ${health?.reason || "unknown"}`;
    historyStore?.append({
      environment,
      targetCommitSha,
      deployedCommitSha: deployed?.runningCommitSha || "",
      deploymentId: deployed?.deploymentId || "",
      previewUrl: deployed?.url || "",
      status: "rolled-back",
      rolledBack: Boolean(rollback?.ok),
      reason,
    });
    return {
      ok: false,
      status: "rolled-back",
      rolledBack: Boolean(rollback?.ok),
      reason,
      readiness,
      smoke,
      health,
    };
  }

  const record = historyStore?.append({
    environment,
    targetCommitSha,
    deployedCommitSha: deployed.runningCommitSha,
    deploymentId: deployed.deploymentId,
    previewUrl: deployed.url,
    artifactSha: build.artifactSha,
    status: "verified",
    rolledBack: false,
  });

  return {
    ok: true,
    status: "verified",
    environment,
    previewUrl: deployed.url,
    deployedCommitSha: deployed.runningCommitSha,
    artifactSha: build.artifactSha,
    rolledBack: false,
    historyRecord: record || null,
  };
}
