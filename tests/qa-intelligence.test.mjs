import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  REQUIRED_TEST_CATEGORIES,
  validateTestPlanCoverage,
  runMutationCheck,
  verifyExactCommitReview,
  trackDefectRecurrence,
  evaluateRoleVariantMatrix,
} from "../scripts/qa-intelligence.mjs";

test("qa-intelligence: verifies 12 test categories, mutation killing, exact-commit review, recurrence, and strict 33-slot non-averaging", async () => {
  const coverage = validateTestPlanCoverage({
    tests: [
      { id: "t1", categories: REQUIRED_TEST_CATEGORIES.slice(0, 6), testsFirstRedVerified: true, adversarial: false },
      { id: "t2", categories: REQUIRED_TEST_CATEGORIES.slice(6), testsFirstRedVerified: false, adversarial: true },
    ],
  });
  assert.equal(coverage.ok, true);

  const root = mkdtempSync(join(tmpdir(), "qa-mut-"));
  mkdirSync(join(root, "src"), { recursive: true });
  writeFileSync(join(root, "src/guard.js"), "export const canAccess = (userTenant, rowTenant) => userTenant === rowTenant;\n");
  try {
    const mutResult = await runMutationCheck({
      workspaceRoot: root,
      targetRelativePath: "src/guard.js",
      mutations: [{ id: "m1", description: "Bypass tenant check", find: "userTenant === rowTenant", replace: "true" }],
      runTests: async (dir) => {
        const src = readFileSync(join(dir, "src/guard.js"), "utf8");
        return { passed: !src.includes("true;") && src.includes("userTenant === rowTenant") };
      },
    });
    assert.equal(mutResult.ok, true);
    assert.equal(mutResult.mutationScore, 100);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }

  const head = "a".repeat(40);
  assert.equal(verifyExactCommitReview({
    commitSha: head,
    workspaceHeadSha: head,
    reviewerModelFamily: "qwen",
    builderModelFamily: "gpt-oss",
    touchedFiles: ["src/guard.js"],
    defects: [],
  }).verdict, "APPROVE");

  assert.equal(verifyExactCommitReview({
    commitSha: head,
    workspaceHeadSha: "b".repeat(40),
    reviewerModelFamily: "qwen",
    builderModelFamily: "gpt-oss",
  }).verdict, "REJECT");

  const rec = trackDefectRecurrence([{ fingerprint: "missing-tenant-filter" }], [{ fingerprint: "missing-tenant-filter", title: "Cross-tenant leak" }]);
  assert.equal(rec.hasRecurrence, true);
  assert.equal(rec.recurring[0].occurrences, 2);

  // 32 slots at 100 and 1 slot at 85 (avg ~99.5) MUST still fail
  const slots = Array.from({ length: 33 }, (_, i) => ({
    role: `role-${Math.floor(i / 3)}`,
    variant: ["normal", "edge", "adversarial"][i % 3],
    score: i === 32 ? 85 : 100,
    hardGatesPassed: true,
  }));
  const matrix = evaluateRoleVariantMatrix(slots);
  assert.equal(matrix.ok, false);
  assert.equal(matrix.failingSlots.length, 1);
});
