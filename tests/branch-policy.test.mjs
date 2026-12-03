import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseDocument } from "yaml";
import {
  toolForBranch,
  validateToolBranchName,
  auditBranchInventory,
  classifyBranchDisposition,
  renderBranchRegisterMarkdown,
  runBranchPolicy,
} from "../scripts/branch-policy.mjs";

test("toolForBranch and validateToolBranchName enforce case-sensitive prefixes and kebab-case purpose", () => {
  assert.equal(toolForBranch("Gemini-cross-repo-policy")?.id, "Gemini");
  assert.equal(toolForBranch("chatgpt-durable-recovery")?.id, "chatgpt");
  assert.equal(toolForBranch("Claude-fix-auth")?.id, "Claude");
  assert.equal(toolForBranch("main"), null);
  assert.equal(toolForBranch("MM/development"), null);

  assert.equal(validateToolBranchName("Gemini-cross-repo-policy").valid, true);
  assert.equal(validateToolBranchName("chatgpt-studio-audit-fixes").valid, true);
  assert.equal(validateToolBranchName("Claude-workflow-fix").valid, true);
  assert.equal(validateToolBranchName("main").valid, true);

  assert.equal(validateToolBranchName("gemini/lowercase").valid, false);
  assert.equal(validateToolBranchName("gemini-wrong-case").valid, false);
  assert.equal(validateToolBranchName("ChatGPT/Coach-Plus-Product-QA-20261202").valid, false);
  assert.equal(validateToolBranchName("Gemini-UpperCase").valid, false);
  assert.equal(validateToolBranchName("Gemini-").valid, false);
});

test("auditBranchInventory counts all remote tool refs including merged refs and catches naming/cap violations", () => {
  const ok = auditBranchInventory([
    "main",
    "Gemini-w1-qualification-routing-matrix",
    "Gemini-cross-repo-branch-policy",
    "chatgpt-durable-recovery",
    "chatgpt-model-routing-audit",
    "fix/other",
  ]);
  assert.equal(ok.ok, true);
  assert.equal(ok.byTool.Gemini.length, 2);
  assert.equal(ok.remainingSlots.Gemini, 1);
  assert.equal(ok.byTool.chatgpt.length, 2);

  const violations = auditBranchInventory([
    "main",
    "chatgpt-a",
    "chatgpt-b",
    "chatgpt-c",
    "chatgpt-d",
    "ChatGPT/legacy-slash",
  ]);
  assert.equal(violations.ok, false);
  assert.equal(violations.violations.length, 1);
  assert.equal(violations.violations[0].tool, "chatgpt");
  assert.equal(violations.violations[0].count, 5);
  assert.equal(violations.invalidNames.length, 1);
  assert.equal(violations.invalidNames[0].branch, "ChatGPT/legacy-slash");
});

test("classifyBranchDisposition and renderBranchRegisterMarkdown never mark ahead/open-PR branches safe to retire", () => {
  assert.equal(classifyBranchDisposition({ aheadBy: 0, behindBy: 1, openPrs: [] }), "MERGED_RETIREMENT_CANDIDATE");
  assert.equal(classifyBranchDisposition({ aheadBy: 5, behindBy: 0, openPrs: [297] }), "BLOCKED_OPEN_PR");
  assert.equal(classifyBranchDisposition({ aheadBy: 1, behindBy: 6, openPrs: [] }), "RETAIN_DIVERGED_UNIQUE_WORK");
  assert.equal(classifyBranchDisposition({ aheadBy: 0, behindBy: 75, openPrs: [], validName: false }), "RETIREMENT_CANDIDATE_INVALID_NAME");

  const md = renderBranchRegisterMarkdown({
    generatedAt: "2026-12-02T18:05:00Z",
    repositories: [
      {
        repository: "appsworld2027/Parent-plus-",
        branches: [
          { branch: "main", headSha: "301c398", protectedDefault: true },
          { branch: "ChatGPT/Coach-Plus-Product-QA-20261202", parent: "MM/development", headSha: "40654e4", aheadBy: 0, behindBy: 75, changedFiles: 0 },
        ],
      },
    ],
  });
  assert.match(md, /appsworld2027\/Parent-plus-/);
  assert.match(md, /RETIREMENT_CANDIDATE_INVALID_NAME/);
  assert.match(md, /Naming violations/);
});

test("runBranchPolicy paginates branch inventory and fails closed on over-cap or invalid branch names", async () => {
  const fakeFetch = async () => ({
    ok: true,
    json: async () => [
      { name: "main" },
      { name: "Gemini-a" },
      { name: "Gemini-b" },
    ],
  });
  const ok = await runBranchPolicy(
    { GITHUB_REPOSITORY: "appsworld2027/parent-plus-ai-org", GITHUB_TOKEN: "test-token", POLICY_CURRENT_BRANCH: "Gemini-a" },
    fakeFetch
  );
  assert.equal(ok.ok, true);

  await assert.rejects(
    runBranchPolicy(
      { GITHUB_REPOSITORY: "appsworld2027/parent-plus-ai-org", GITHUB_TOKEN: "test-token", POLICY_CURRENT_BRANCH: "gemini/bad" },
      fakeFetch
    ),
    /Invalid Gemini branch name/
  );
});

test("reusable-branch-policy.yml and branch-policy.yml expose workflow_call with read-only permissions", () => {
  const reusable = parseDocument(readFileSync(new URL("../.github/workflows/reusable-branch-policy.yml", import.meta.url), "utf8")).toJS();
  assert.ok(reusable.on.workflow_call);
  assert.deepEqual(reusable.permissions, { contents: "read" });
  assert.equal(reusable.jobs["branch-policy"].steps[0].with.repository, "appsworld2027/parent-plus-ai-org");

  const caller = parseDocument(readFileSync(new URL("../.github/workflows/branch-policy.yml", import.meta.url), "utf8")).toJS();
  assert.equal(caller.jobs["branch-policy"].uses, "./.github/workflows/reusable-branch-policy.yml");
  assert.deepEqual(caller.permissions, { contents: "read" });
});
