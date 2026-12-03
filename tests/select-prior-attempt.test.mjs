import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync, writeFileSync, rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {distinctReviewerId, selectPriorAttempt} from "../scripts/select-prior-attempt.mjs";

const target = "a".repeat(40) + ":" + "b".repeat(40);

test("a fresh control-plane PR task does not require a product manifest", () => {
  const root = mkdtempSync(join(tmpdir(), "prior-attempt-no-manifest-"));
  try {
    const commentsPath = join(root, "comments.json");
    const itemPath = join(root, "item.json");
    writeFileSync(commentsPath, "[]\n");
    writeFileSync(itemPath, JSON.stringify({ number: 306, user: { id: 99 } }));
    const script = fileURLToPath(new URL("../scripts/select-prior-attempt.mjs", import.meta.url));
    const result = spawnSync(process.execPath, [
      script, commentsPath, "ai:review", "standard", "900", "1", target, itemPath,
    ], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, GITHUB_REPOSITORY: "appsworld2027/parent-plus-ai-org" },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, "");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("missing reviewer manifest never clears an uncertain prior attempt", () => {
  const comments = [{
    id: 10,
    created_at: "2026-12-03T00:00:00.000Z",
    user: { login: "github-actions[bot]", type: "Bot" },
    body: [
      `<!-- ai-org:runtime:v1 state=started stage=ai:review run=800 attempt=1 mode=standard -->`,
      `<!-- ai-org:runtime-target ${target} -->`,
    ].join("\n"),
  }];
  const result = selectPriorAttempt(comments, {
    stage: "ai:review",
    mode: "standard",
    run: "900",
    attempt: "1",
    target,
    issue: 306,
    reviewerId: null,
    authorId: 99,
  }, () => ({
    id: "800",
    run_attempt: 1,
    status: "completed",
    conclusion: "failure",
  }));
  assert.equal(result.disposition, "HOLD");
  assert.match(result.problems.join(" "), /unverified terminal state or effects/);
});

test("reviewer ID is accepted only when uniquely configured", () => {
  assert.equal(distinctReviewerId({ loop: { aiVerdictReviewerIds: { rex: 42, maya: 43 } } }), 42);
  assert.equal(distinctReviewerId({ loop: { aiVerdictReviewerIds: { rex: 42, maya: 42 } } }), null);
  assert.equal(distinctReviewerId({}), null);
});
