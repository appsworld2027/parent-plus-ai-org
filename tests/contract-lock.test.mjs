// Tests for scripts/contract-lock.mjs (AGENTS.md §7A rule 4). Run: node --test tests/contract-lock.test.mjs
// Skip/focus samples are split with "+" so contract-lock never flags this file itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkContractLock, parseNameStatus, parseAddedLines, isContractCommit } from "../scripts/contract-lock.mjs";
import { evaluateIndependentReview } from "../scripts/independent-review.mjs";

const M = (path) => ({ status: "M", path });

test("build PR that does not touch locked tests passes", () => {
  const r = checkContractLock({ changes: [M("src/app.ts"), M("README.md")] });
  assert.equal(r.ok, true);
  assert.equal(r.isContractPR, false);
});

test("build PR that edits a locked test fails", () => {
  const r = checkContractLock({ changes: [M("src/app.ts"), M("tests/acceptance/list.spec.ts")] });
  assert.equal(r.ok, false);
  assert.match(r.violations[0], /changed in a non-contract PR: tests\/acceptance\/list\.spec\.ts/);
});

test("build PR that deletes a locked test fails and says deleted", () => {
  const r = checkContractLock({ changes: [{ status: "D", path: "tests/acceptance/list.spec.ts" }] });
  assert.equal(r.ok, false);
  assert.match(r.violations[0], /deleted/);
});

test("contract PR may change the contract and its tests", () => {
  const r = checkContractLock({
    labels: ["ai:contract"],
    changes: [M("docs/product/delete-item/ACCEPTANCE.md"), M("tests/acceptance/delete-item.spec.ts")],
  });
  assert.equal(r.ok, true);
  assert.equal(r.isContractPR, true);
});

test("contract PR that also changes app code fails", () => {
  const r = checkContractLock({ labels: ["ai:contract"], changes: [M("tests/acceptance/a.spec.ts"), M("src/app.ts")] });
  assert.equal(r.ok, false);
  assert.match(r.violations[0], /may only contain the contract/);
});

test("adding .only or .skip to any test file fails, in any PR type", () => {
  for (const labels of [[], ["ai:contract"]]) {
    const r = checkContractLock({
      labels,
      changes: [M("src/list.test.ts")],
      addedLines: { "src/list.test.ts": ["  it" + ".only('works', () => {})"], "e2e/x.ts": ["test.describe" + ".skip('x', () => {})"] },
    });
    assert.equal(r.ok, false);
    assert.equal(r.violations.filter((v) => v.startsWith("Test skipped or focused")).length, 2);
  }
});

test("xit / xdescribe are caught", () => {
  const r = checkContractLock({ changes: [], addedLines: { "src/a.spec.js": ["x" + "it('later', () => {})"] } });
  assert.equal(r.ok, false);
});

test("skip-like text in a non-test file is ignored", () => {
  const r = checkContractLock({ changes: [M("README.md")], addedLines: { "README.md": ["never use test" + ".skip( in PRs"] } });
  assert.equal(r.ok, true);
});

test("custom locked path from the product manifest is enforced", () => {
  const r = checkContractLock({ changes: [M("e2e/acceptance/a.spec.ts")], lockedPaths: ["e2e/acceptance/"] });
  assert.equal(r.ok, false);
});

test("rename out of the locked folder is caught (both old and new paths checked)", () => {
  const changes = parseNameStatus("R100\ttests/acceptance/a.spec.ts\tsrc/old/a.spec.ts\nM\tsrc/app.ts\n");
  assert.deepEqual(changes.map((c) => c.path), ["tests/acceptance/a.spec.ts", "src/old/a.spec.ts", "src/app.ts"]);
  assert.equal(checkContractLock({ changes }).ok, false);
});

test("parseAddedLines reads added lines per file and ignores deleted files", () => {
  const diff = [
    "diff --git a/src/a.test.ts b/src/a.test.ts",
    "--- a/src/a.test.ts",
    "+++ b/src/a.test.ts",
    "@@ -1,0 +2 @@",
    "+it" + ".only('x', () => {})",
    "diff --git a/gone.ts b/gone.ts",
    "--- a/gone.ts",
    "+++ /dev/null",
    "@@ -1 +0,0 @@",
    "-old",
  ].join("\n");
  assert.deepEqual(parseAddedLines(diff), { "src/a.test.ts": ["it" + ".only('x', () => {})"] });
});

// --- delivery PRs (label ai:delivery): contract + merged build, the final stacked PR ---
const L = ["e2e/acceptance/"];
const contractCommit = { sha: "c0ffee1", files: ["docs/product/x/ACCEPTANCE.md", "e2e/acceptance/x.spec.ts"] };
const buildCommit = { sha: "b1d0001", files: ["App.tsx", "src/x.ts"] };

test("delivery PR with contract commit + untouched tests + app code passes", () => {
  const r = checkContractLock({ labels: ["ai:delivery"], lockedPaths: L, changes: [M("App.tsx"), M("e2e/acceptance/x.spec.ts")], commits: [buildCommit, contractCommit] });
  assert.equal(r.ok, true);
  assert.equal(r.isDeliveryPR, true);
});

test("delivery PR fails if a build commit touched a locked test", () => {
  const r = checkContractLock({ labels: ["ai:delivery"], lockedPaths: L, changes: [], commits: [{ sha: "bad0001", files: ["src/x.ts", "e2e/acceptance/x.spec.ts"] }, contractCommit] });
  assert.equal(r.ok, false);
  assert.match(r.violations[0], /Build commit bad0001 changed locked test/);
});

test("delivery PR fails if locked tests differ from the contract commit (e.g. changed via a merge)", () => {
  const r = checkContractLock({ labels: ["ai:delivery"], lockedPaths: L, changes: [], commits: [buildCommit, contractCommit], lockedDrift: ["e2e/acceptance/x.spec.ts"] });
  assert.equal(r.ok, false);
  assert.match(r.violations[0], /differs from the approved contract commit/);
});

test("delivery PR without a contract commit fails", () => {
  const r = checkContractLock({ labels: ["ai:delivery"], lockedPaths: L, changes: [M("App.tsx")], commits: [buildCommit] });
  assert.equal(r.ok, false);
  assert.match(r.violations[0], /no contract commit/);
});

test("delivery PR still rejects skipped or focused tests", () => {
  const r = checkContractLock({ labels: ["ai:delivery"], lockedPaths: L, changes: [], commits: [contractCommit], addedLines: { "src/x.test.ts": ["it" + ".only('x', () => {})"] } });
  assert.equal(r.ok, false);
});

test("isContractCommit: only contract docs + locked tests, and at least one locked test", () => {
  assert.equal(isContractCommit(contractCommit.files, L), true);
  assert.equal(isContractCommit(["docs/product/x/ACCEPTANCE.md"], L), false);
  assert.equal(isContractCommit(["e2e/acceptance/x.spec.ts", "App.tsx"], L), false);
});
test("v3: contract PR may carry handover packets and CPTO-approved product memory, but not app code", () => {
  const ok = checkContractLock({ labels: ["ai:contract"], changes: [M("docs/product/x/handoffs/01-ai-tests-quinn-qa-author.md"), M("docs/ai-memory/TEST_KNOWLEDGE.md"), M("tests/acceptance/x.spec.ts")] });
  assert.equal(ok.ok, true, ok.violations.join(" / "));
  const bad = checkContractLock({ labels: ["ai:contract"], changes: [M("docs/ai-memory/LESSONS.md"), M("src/App.tsx")] });
  assert.equal(bad.ok, false);
});


/* F010 independent diagnostic probes: coordinator-authored, not an agent-owned
 * acceptance contract. Isolated synthetic repositories; no network or provider
 * calls. These are intended to expose current false accepts, not certify F010.
 */
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";

const gate = fileURLToPath(new URL("../scripts/contract-lock.mjs", import.meta.url));
const sample = "src/sample.test.js";
const locked = "tests/acceptance/locked.spec.js";
const meaningful = "import assert from 'node:assert/strict';\nconst actual = 2;\nassert.equal(actual, 2);\n";
const zeroCoverageButMeaningful = "import assert from 'node:assert/strict';\nassert.equal(2 + 2, 4);\n";
const coverage = branches => JSON.stringify({ jest: { coverageThreshold: { global: { branches, lines: 80 } } } }, null, 2) + "\n";
const floorMissing = JSON.stringify({ jest: { coverageThreshold: { global: { lines: 80 } } } }, null, 2) + "\n";

function driftProbe(t, { delivery = false, independentReviewApproved = false, requireIndependentReview = true, prepare = () => {}, mutate, ok, diagnostic }) {
  const root = mkdtempSync(join(tmpdir(), "f010-drift-probe-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const put = (path, text) => {
    const p = join(root, path);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, text);
  };
  const del = path => rmSync(join(root, path));
  const move = (from, to) => {
    mkdirSync(dirname(join(root, to)), { recursive: true });
    renameSync(join(root, from), join(root, to));
  };
  function commit(message) {
    git("add", "-A");
    git("commit", "-qm", message);
  }
  git("init", "-q");
  git("config", "user.email", "fixture@example.invalid");
  git("config", "user.name", "F010 Synthetic Fixture");
  put(sample, meaningful);
  put("src/pure.test.js", zeroCoverageButMeaningful);
  put(locked, meaningful);
  put("src/app.js", "export const result = 2;\n");
  put("package.json", coverage(80));
  put("settings.json", JSON.stringify({ branches: 80 }));
  prepare({ put, del, move });
  commit("baseline");
  const base = git("rev-parse", "HEAD");
  if (delivery) {
    put("docs/product/example/ACCEPTANCE.md", "# Fixture acceptance\n");
    put(locked, meaningful + "assert.equal(actual + 1, 3);\n");
    commit("approved-style contract fixture");
  }
  mutate({ put, del, move });
  commit("candidate");
  const result = spawnSync(process.execPath, [gate], {
    cwd: root, encoding: "utf8",
    env: { ...process.env, BASE_REF: base, CONTRACT_LOCK_HEAD: "HEAD", CONTRACT_LOCK_PATHS: "tests/acceptance/", PR_LABELS: delivery ? "ai:delivery" : "", INDEPENDENT_REVIEW_APPROVED: independentReviewApproved ? "true" : "false", REQUIRE_INDEPENDENT_REVIEW: requireIndependentReview ? "true" : "false", PR_HEAD_SHA: "a".repeat(40), INDEPENDENT_REVIEW_COMMIT_SHA: independentReviewApproved ? "a".repeat(40) : "", INDEPENDENT_REVIEWER: independentReviewApproved ? "independent-reviewer" : "", PR_AUTHOR: "fixture-author", GITHUB_STEP_SUMMARY: "" },
  });
  assert.equal(result.error, undefined);
  assert.match(result.stdout, /contract-lock: (PASS|FAIL)/, result.stderr || "Gate did not reach its decision");
  assert.equal(result.status, ok ? 0 : 1, result.stdout + result.stderr);
  if (diagnostic) assert.ok(result.stdout.includes(diagnostic), result.stdout);
}

const probes = [
  { name: "constant true assertion", mutate: ({put}) => put(sample, "import assert from 'node:assert/strict';\nassert.ok(true);\n"), ok: false, diagnostic: sample },
  { name: "weaken equality to truthiness", mutate: ({put}) => put(sample, meaningful.replace("assert.equal(actual, 2)", "assert.ok(actual)")), ok: false, diagnostic: sample },
  { name: "remove an assertion", mutate: ({put}) => put(sample, meaningful.replace("assert.equal(actual, 2);", "// assertion removed")), ok: false, diagnostic: sample },
  { name: "delete assertion-bearing test with no app coverage", mutate: ({del}) => del("src/pure.test.js"), ok: false, diagnostic: "src/pure.test.js" },
  { name: "lower configured Jest branch floor", mutate: ({put}) => put("package.json", coverage(70)), ok: false, diagnostic: "package.json" },
  { name: "remove configured Jest branch floor", mutate: ({put}) => put("package.json", floorMissing), ok: false, diagnostic: "package.json" },
  { name: "rename locked test out of locked folder", mutate: ({move,put}) => { move(locked, "outside/locked.spec.js"); put("src/app.js", "export const result = 3;\n"); }, ok: false, diagnostic: locked },
  { name: "skip a test", mutate: ({put}) => put(sample, meaningful + "test" + ".skip('ignored', () => {});\n"), ok: false, diagnostic: sample },
  { name: "app-only positive control", mutate: ({put}) => put("src/app.js", "export const result = 3;\n"), ok: true },
  { name: "legitimate new test positive control", mutate: ({put}) => put("src/added.test.js", meaningful), ok: true },
  { name: "unchanged branch floor positive control", mutate: ({put}) => put("package.json", coverage(80).replace('"jest":', '"name":"fixture", "jest":')), ok: true },
  { name: "raised branch floor positive control", mutate: ({put}) => put("package.json", coverage(90)), ok: true },
  { name: "unrelated branches setting positive control", mutate: ({put}) => put("settings.json", JSON.stringify({ branches: 70 })), ok: true },
];
for (const delivery of [false, true]) {
  for (const probe of probes) {
    test("F010 independent " + (delivery ? "delivery" : "ordinary") + ": " + probe.name, t => {
      driftProbe(t, { ...probe, delivery });
    });
  }
}

/* Independent follow-up red probes from the first model proposal.
 * These extend the fixture matrix; prior probes and expectations are preserved.
 */
const multiline = "const actual = 2;\nexpect(actual)\n  .toBe(2);\n";
const packageExtra = custom => JSON.stringify({jest:{coverageThreshold:{global:{branches:80,lines:80}}},custom:{branches:custom}},null,2)+"\n";
const followupProbes = [
  { name: "direct constant assertion", mutate: ({put}) => put(sample, meaningful + "assert(true);\n"), ok: false, diagnostic: sample },
  { name: "multiline matcher weakening", prepare: ({put}) => put(sample, multiline), mutate: ({put}) => put(sample, multiline.replace(".toBe(2)", ".toBeTruthy()")), ok: false, diagnostic: sample },
  { name: "renamed assertion-bearing ordinary test to non-test path", mutate: ({move}) => move(sample, "src/sample.js"), ok: false, diagnostic: sample },
  { name: "unrelated package.json branches setting positive control", prepare: ({put}) => put("package.json", packageExtra(80)), mutate: ({put}) => put("package.json", packageExtra(70)), ok: true },
  { name: "negative Jest maximum uncovered limit relaxed", prepare: ({put}) => put("package.json", coverage(-5)), mutate: ({put}) => put("package.json", coverage(-10)), ok: false, diagnostic: "package.json" },
  { name: "negative Jest maximum uncovered limit strengthened positive control", prepare: ({put}) => put("package.json", coverage(-10)), mutate: ({put}) => put("package.json", coverage(-5)), ok: true },
  { name: "comment containing example trivial assertion positive control", mutate: ({put}) => put(sample, meaningful + "// Example to avoid: assert.ok(true);\n"), ok: true },
  { name: "trivial assertion in spaced test path", mutate: ({put}) => put("src/spaced example.test.js", meaningful + "assert.ok(true);\n"), ok: false, diagnostic: "src/spaced example.test.js" },
  { name: "removed entire supported Jest threshold", mutate: ({put}) => put("package.json", JSON.stringify({jest:{}},null,2)+"\n"), ok: false, diagnostic: "package.json" },
];
for (const delivery of [false, true]) {
  for (const probe of followupProbes) {
    test("F010 independent follow-up " + (delivery ? "delivery" : "ordinary") + ": " + probe.name, t => {
      driftProbe(t, { ...probe, delivery });
    });
  }
}

/* Additional independent scope/lexical tests on the first green candidate.
 * All prior probes and expected results remain unchanged.
 */
const nested = "const actual = 2;\nexpect(read(actual))\n  .toBe(2);\n";
const notChain = "const actual = 2;\nexpect(actual).not.toBe(3);\n";
const directAssert = "import assert from 'node:assert/strict';\nconst actual = 2;\nassert(actual === 2);\n";
const scopedCoverage = branches => JSON.stringify({jest:{coverageThreshold:{global:{branches:80},'./src/critical/':{branches}}}},null,2)+"\n";
const lexicalProbes = [
  { name: "nested multiline expect matcher weakening", prepare: ({put}) => put(sample, nested), mutate: ({put}) => put(sample, nested.replace(".toBe(2)", ".toBeTruthy()")), ok: false, diagnostic: sample },
  { name: "deleted negated matcher assertion", prepare: ({put}) => put(sample, notChain), mutate: ({put}) => put(sample, notChain.replace("expect(actual).not.toBe(3);", "// removed")), ok: false, diagnostic: sample },
  { name: "deleted direct meaningful assert call", prepare: ({put}) => put(sample, directAssert), mutate: ({put}) => put(sample, directAssert.replace("assert(actual === 2);", "// removed")), ok: false, diagnostic: sample },
  { name: "spaced direct constant assertion", mutate: ({put}) => put(sample, meaningful + "assert ( true );\n"), ok: false, diagnostic: sample },
  { name: "assertion text in string is not executable positive control", mutate: ({put}) => put(sample, meaningful + 'const documentation = "assert.ok(true)";\n'), ok: true },
  { name: "lower scoped configured Jest floor", prepare: ({put}) => put("package.json", scopedCoverage(90)), mutate: ({put}) => put("package.json", scopedCoverage(80)), ok: false, diagnostic: "package.json" },
  { name: "raised scoped configured Jest floor positive control", prepare: ({put}) => put("package.json", scopedCoverage(80)), mutate: ({put}) => put("package.json", scopedCoverage(90)), ok: true },
];
for (const delivery of [false, true]) {
  for (const probe of lexicalProbes) {
    test("F010 independent lexical " + (delivery ? "delivery" : "ordinary") + ": " + probe.name, t => {
      driftProbe(t, { ...probe, delivery });
    });
  }
}


/* Independent Qwen review witness: supported direct assertions with regex
 * following logical/unary operators, plus previously separate package/focus
 * witnesses. Preserve all earlier tests and expectations.
 */
const regexAnd = "const actual = ')';\nassert.ok(actual && /[)]/.test(actual));\n";
const regexNot = "const actual = 'a';\nassert.ok(!/[)]/.test(actual));\n";
const division = "const actual = 2;\nassert.equal(actual / 2, 1);\n";
const reviewProbes = [
  {name:"remove direct assertion containing logical-AND regex with closing delimiter",prepare:({put})=>put(sample,regexAnd),mutate:({put})=>put(sample,"const actual = ')';\n// removed assertion\n"),ok:false,diagnostic:sample},
  {name:"remove direct assertion containing unary-negated regex with closing delimiter",prepare:({put})=>put(sample,regexNot),mutate:({put})=>put(sample,"const actual = 'a';\n// removed assertion\n"),ok:false,diagnostic:sample},
  {name:"division expression whitespace-only positive control",prepare:({put})=>put(sample,division),mutate:({put})=>put(sample,division.replace("actual / 2","actual/2")),ok:true},
  {name:"full package.json deletion",mutate:({del})=>del("package.json"),ok:false,diagnostic:"package.json"},
  {name:"focused test",mutate:({put})=>put(sample,meaningful+"test"+".only('selected',()=>{});\n"),ok:false,diagnostic:sample},
];
for(const delivery of [false,true]) for(const probe of reviewProbes) {
  test("F010 independent reviewer witness "+(delivery?"delivery":"ordinary")+": "+probe.name,t=>driftProbe(t,{...probe,delivery}));
}


// Regression boundary: keywords can also be object property names.
const propertyIn = "const obj = {in: 2};\nassert.equal(obj.in / 2, 1);\n";
const propertyReturn = "const obj = {return: 2};\nassert.equal(obj.return / 2, 1);\n";
const regexOr = "const actual = '';\nassert.ok(actual || /[)]/.test(')'));\n";
const regexTernary = "const actual = ')';\nassert.ok(actual ? /[)]/.test(actual) : false);\n";
const boundaryProbes=[
  {name:"remove assertion with keyword-property division in",prepare:({put})=>put(sample,propertyIn),mutate:({put})=>put(sample,"const obj = {in: 2};\n"),ok:false,diagnostic:sample},
  {name:"remove assertion with keyword-property division return",prepare:({put})=>put(sample,propertyReturn),mutate:({put})=>put(sample,"const obj = {return: 2};\n"),ok:false,diagnostic:sample},
  {name:"property division whitespace-only positive",prepare:({put})=>put(sample,propertyIn),mutate:({put})=>put(sample,propertyIn.replace("obj.in / 2","obj.in/2")),ok:true},
  {name:"remove assertion with logical-OR regex",prepare:({put})=>put(sample,regexOr),mutate:({put})=>put(sample,"const actual = '';\n"),ok:false,diagnostic:sample},
  {name:"remove assertion with ternary regex",prepare:({put})=>put(sample,regexTernary),mutate:({put})=>put(sample,"const actual = ')';\n"),ok:false,diagnostic:sample},
];
for(const delivery of [false,true])for(const probe of boundaryProbes){
  test("F010 independent lexical boundary "+(delivery?"delivery":"ordinary")+": "+probe.name,t=>driftProbe(t,{...probe,delivery}));
}

// Independent GPT reviewer witnesses on the synchronized guard. Prior tests remain unchanged.
const reviewerRegex="const actual = ')';\nassert.ok(actual > /[)]/.test(actual));\n";
const moreReviewProbes=[
  {name:"new constant Jest truthiness",mutate:({put})=>put(sample,meaningful+"expect(true).toBeTruthy();\n"),ok:false,diagnostic:"Trivial assertion"},
  {name:"parenthesized direct constant assertion",mutate:({put})=>put(sample,meaningful+"assert((true));\n"),ok:false,diagnostic:"Trivial assertion"},
  {name:"new constant negated falsiness",mutate:({put})=>put(sample,meaningful+"expect(true).not.toBeFalsy();\n"),ok:false,diagnostic:"Trivial assertion"},
  {name:"removed assertion with comparison-start regex",prepare:({put})=>put(sample,reviewerRegex),mutate:({put})=>put(sample,"const actual = ')';\n"),ok:false,diagnostic:sample},
  {name:"valid dynamic truthiness positive control",mutate:({put})=>put(sample,meaningful+"expect(actual).toBeTruthy();\n"),ok:true},
  {name:"malformed direct assertion produces parse-error evidence",mutate:({put})=>put("src/malformed.test.js","assert.ok((true);\n"),ok:false,diagnostic:"parse-error"},
  {name:"missing threshold configuration is explicitly not configured",prepare:({put})=>put("package.json","{}\n"),mutate:({put})=>put("package.json",'{"name":"fixture"}\n'),ok:true,diagnostic:"not configured"},
  {name:"51-file bounded legitimate change",mutate:({put})=>{for(let i=0;i<51;i++)put("src/new-"+i+".test.js",meaningful);},ok:true,diagnostic:"changed files"},
];
for(const delivery of [false,true])for(const probe of moreReviewProbes){
  test("F010 fresh GPT witness "+(delivery?"delivery":"ordinary")+": "+probe.name,t=>driftProbe(t,{...probe,delivery}));
}


// Independent review may authorize only a recognized assertion correction.
// It cannot waive trivial assertions, parse errors, skips/focus, coverage floors,
// locked-test deletion, or any other existing guard.
test("current independent review permits a recognized assertion correction", t => {
  driftProbe(t, {
    independentReviewApproved: true,
    mutate: ({put}) => put(sample, meaningful.replace("assert.equal(actual, 2)", "assert.ok(actual)")),
    ok: true
  });
});

test("development policy permits a recognized assertion correction without independent approval", t => {
  driftProbe(t, {
    requireIndependentReview: false,
    mutate: ({put}) => put(sample, meaningful.replace("assert.equal(actual, 2)", "assert.ok(actual)")),
    ok: true,
    diagnostic: "independent evaluation remains launch debt"
  });
});

test("development policy still rejects trivial assertions", t => {
  driftProbe(t, {
    requireIndependentReview: false,
    mutate: ({put}) => put(sample, meaningful + "assert.ok(true);\n"),
    ok: false,
    diagnostic: "Trivial assertion"
  });
});

test("independent review does not permit a new trivial assertion", t => {
  driftProbe(t, {
    independentReviewApproved: true,
    mutate: ({put}) => put(sample, meaningful + "assert.ok(true);\n"),
    ok: false,
    diagnostic: "Trivial assertion"
  });
});

test("independent review does not permit skipped or focused tests", t => {
  driftProbe(t, {
    independentReviewApproved: true,
    mutate: ({put}) => put(sample, meaningful + "test" + ".skip('ignored', () => {});\n"),
    ok: false,
    diagnostic: "Test skipped or focused"
  });
});

test("independent review does not permit deletion of an assertion-bearing test", t => {
  driftProbe(t, {
    independentReviewApproved: true,
    mutate: ({del}) => del("src/pure.test.js"),
    ok: false,
    diagnostic: "src/pure.test.js"
  });
});

test("independent review does not permit malformed test syntax", t => {
  driftProbe(t, {
    independentReviewApproved: true,
    mutate: ({put}) => put("src/malformed.test.js", "assert.ok((true);\n"),
    ok: false,
    diagnostic: "parse-error"
  });
});

const reviewHead = "a".repeat(40);
const reviewCommit = (author, committer = author) => ({ author: { login: author }, committer: { login: committer } });
const review = (login, state, options = {}) => ({
  id: options.id || 1,
  commit_id: options.commitId || reviewHead,
  submitted_at: options.submittedAt || "2026-12-04T10:00:00Z",
  state,
  user: { login, type: options.type || "User" }
});

test("independent review accepts a current-head approval from a distinct reviewer", () => {
  const result = evaluateIndependentReview({
    reviews: [review("reviewer-one", "APPROVED")],
    commits: [reviewCommit("pr-author", "commit-author")],
    headSha: reviewHead,
    prAuthor: "pr-author"
  });
  assert.equal(result.approved, true);
  assert.equal(result.reviewer, "reviewer-one");
  assert.equal(result.commitSha, reviewHead);
});

test("independent review rejects an approval from the PR author", () => {
  const result = evaluateIndependentReview({
    reviews: [review("pr-author", "APPROVED")],
    commits: [],
    headSha: reviewHead,
    prAuthor: "pr-author"
  });
  assert.equal(result.approved, false);
});

test("independent review rejects an approval from a PR commit author or committer", () => {
  const result = evaluateIndependentReview({
    reviews: [review("commit-author", "APPROVED")],
    commits: [reviewCommit("pr-author", "commit-author")],
    headSha: reviewHead,
    prAuthor: "pr-author"
  });
  assert.equal(result.approved, false);
});

test("independent review rejects an approval on an outdated PR head", () => {
  const result = evaluateIndependentReview({
    reviews: [review("reviewer-one", "APPROVED", { commitId: "b".repeat(40) })],
    commits: [],
    headSha: reviewHead,
    prAuthor: "pr-author"
  });
  assert.equal(result.approved, false);
});

test("independent review rejects bot approvals", () => {
  const result = evaluateIndependentReview({
    reviews: [review("automation-bot", "APPROVED", { type: "Bot" })],
    commits: [],
    headSha: reviewHead,
    prAuthor: "pr-author"
  });
  assert.equal(result.approved, false);
});

test("a later changes-requested review supersedes the same reviewer's approval", () => {
  const result = evaluateIndependentReview({
    reviews: [
      review("reviewer-one", "APPROVED", { id: 1, submittedAt: "2026-12-04T10:00:00Z" }),
      review("reviewer-one", "CHANGES_REQUESTED", { id: 2, submittedAt: "2026-12-04T10:01:00Z" })
    ],
    commits: [],
    headSha: reviewHead,
    prAuthor: "pr-author"
  });
  assert.equal(result.approved, false);
  assert.match(result.reason, /CHANGES_REQUESTED/);
});

test("a later comment review supersedes an earlier approval until re-approved", () => {
  const result = evaluateIndependentReview({
    reviews: [
      review("reviewer-one", "APPROVED", { id: 1, submittedAt: "2026-12-04T10:00:00Z" }),
      review("reviewer-one", "COMMENTED", { id: 2, submittedAt: "2026-12-04T10:01:00Z" })
    ],
    commits: [],
    headSha: reviewHead,
    prAuthor: "pr-author"
  });
  assert.equal(result.approved, false);
});

test("an outstanding independent changes-requested review blocks another approval", () => {
  const result = evaluateIndependentReview({
    reviews: [
      review("reviewer-one", "APPROVED", { id: 1 }),
      review("reviewer-two", "CHANGES_REQUESTED", { id: 2, submittedAt: "2026-12-04T10:02:00Z" })
    ],
    commits: [],
    headSha: reviewHead,
    prAuthor: "pr-author"
  });
  assert.equal(result.approved, false);
  assert.match(result.reason, /CHANGES_REQUESTED/);
});

test("independent review fails closed for a missing or malformed PR head", () => {
  const result = evaluateIndependentReview({
    reviews: [review("reviewer-one", "APPROVED")],
    commits: [],
    headSha: "not-a-sha",
    prAuthor: "pr-author"
  });
  assert.equal(result.approved, false);
});
