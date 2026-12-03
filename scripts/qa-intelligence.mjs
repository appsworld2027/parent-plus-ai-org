// Independent QA, Mutation Testing, Exact-Commit Review & Defect Recurrence Engine (P0-F).
import { mkdtempSync, readFileSync, writeFileSync, rmSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const REQUIRED_TEST_CATEGORIES = Object.freeze([
  "functional",
  "integration",
  "regression",
  "edge_cases",
  "negative",
  "security",
  "performance",
  "accessibility",
  "browser",
  "data_integrity",
  "recovery",
  "release",
]);

export function validateTestPlanCoverage({ tests = [], requiredCategories = REQUIRED_TEST_CATEGORIES } = {}) {
  const covered = new Set();
  let testsFirstRedCount = 0;
  let adversarialCount = 0;
  for (const t of tests) {
    if (Array.isArray(t.categories)) {
      for (const c of t.categories) covered.add(c);
    }
    if (t.testsFirstRedVerified === true) testsFirstRedCount++;
    if (t.adversarial === true) adversarialCount++;
  }
  const missingCategories = requiredCategories.filter((c) => !covered.has(c));
  return {
    ok: missingCategories.length === 0 && testsFirstRedCount > 0 && adversarialCount > 0,
    missingCategories,
    testsFirstRedCount,
    adversarialCount,
  };
}

export async function runMutationCheck({
  workspaceRoot,
  targetRelativePath,
  mutations = [],
  runTests,
} = {}) {
  if (!workspaceRoot || !targetRelativePath || typeof runTests !== "function") {
    throw new Error("runMutationCheck requires workspaceRoot, targetRelativePath, and runTests");
  }
  if (!Array.isArray(mutations) || mutations.length === 0) {
    throw new Error("At least one mutation is required");
  }

  const results = [];
  let killed = 0;

  for (const mut of mutations) {
    const tempDir = mkdtempSync(join(tmpdir(), "qa-mutant-"));
    try {
      cpSync(workspaceRoot, tempDir, { recursive: true });
      const file = join(tempDir, targetRelativePath);
      const original = readFileSync(file, "utf8");
      if (!original.includes(mut.find)) {
        results.push({ id: mut.id, status: "unapplicable", killed: false });
        continue;
      }
      const mutated = original.replace(mut.find, mut.replace);
      writeFileSync(file, mutated, "utf8");
      const testOutcome = await runTests(tempDir);
      const isKilled = testOutcome.passed === false;
      if (isKilled) killed++;
      results.push({ id: mut.id, description: mut.description || mut.id, killed: isKilled });
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }

  const applicable = results.filter((r) => r.status !== "unapplicable").length;
  const mutationScore = applicable ? Math.round((killed / applicable) * 100) : 0;
  return {
    ok: applicable > 0 && killed === applicable,
    killed,
    totalApplicable: applicable,
    mutationScore,
    results,
  };
}

export function verifyExactCommitReview({
  commitSha,
  workspaceHeadSha,
  reviewerModelFamily,
  builderModelFamily,
  touchedFiles = [],
  lockedTestPaths = ["tests/acceptance/"],
  defects = [],
} = {}) {
  const issues = [];
  if (!/^[a-f0-9]{40}$/.test(commitSha || "") || commitSha !== workspaceHeadSha) {
    issues.push("Review commit SHA does not match exact workspace HEAD SHA");
  }
  if (!reviewerModelFamily || !builderModelFamily || reviewerModelFamily.toLowerCase() === builderModelFamily.toLowerCase()) {
    issues.push("Independent review requires a distinct model family from builder");
  }
  const tamperedLocked = touchedFiles.filter((f) => lockedTestPaths.some((lp) => f.startsWith(lp)));
  if (tamperedLocked.length > 0) {
    issues.push(`Locked acceptance test files modified: ${tamperedLocked.join(", ")}`);
  }
  const blockingDefects = (defects || []).filter((d) => ["critical", "high", "must-fix"].includes(String(d.severity || "").toLowerCase()));
  return {
    ok: issues.length === 0 && blockingDefects.length === 0,
    verdict: issues.length === 0 && blockingDefects.length === 0 ? "APPROVE" : "REJECT",
    issues,
    blockingDefects,
  };
}

export function trackDefectRecurrence(history = [], newDefects = []) {
  const counts = new Map();
  for (const item of history) {
    if (!item?.fingerprint) continue;
    counts.set(item.fingerprint, (counts.get(item.fingerprint) || 0) + 1);
  }
  const recurring = [];
  for (const d of newDefects) {
    if (!d?.fingerprint) continue;
    const prev = counts.get(d.fingerprint) || 0;
    counts.set(d.fingerprint, prev + 1);
    if (prev >= 1) {
      recurring.push({ fingerprint: d.fingerprint, occurrences: prev + 1, title: d.title || d.fingerprint });
    }
  }
  return {
    hasRecurrence: recurring.length > 0,
    recurring,
    updatedCounts: Object.fromEntries(counts),
  };
}

export function evaluateRoleVariantMatrix(slots = [], { expectedSlots = 33, minScore = 90 } = {}) {
  if (!Array.isArray(slots) || slots.length !== expectedSlots) {
    return { ok: false, reason: `Expected ${expectedSlots} role-variant slots, got ${slots?.length ?? 0}`, failingSlots: [] };
  }
  // Never average away failures: every single slot must pass >= minScore and clear all mandatory gates.
  const failingSlots = slots.filter(
    (s) => !s || s.hardGatesPassed !== true || !Number.isFinite(s.score) || s.score < minScore
  );
  return {
    ok: failingSlots.length === 0,
    totalSlots: slots.length,
    passingSlots: slots.length - failingSlots.length,
    failingSlots: failingSlots.map((s) => ({ role: s?.role, variant: s?.variant, score: s?.score, hardGatesPassed: s?.hardGatesPassed })),
    reason: failingSlots.length === 0
      ? "All 33 role-variant slots passed >= 90/100 with all mandatory gates clear"
      : `${failingSlots.length} slot(s) failed; failures cannot be averaged away`,
  };
}
