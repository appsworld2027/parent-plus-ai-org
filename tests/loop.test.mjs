// Tests for scripts/loop.mjs pure logic (AI Org outer loop). Run: node --test tests/loop.test.mjs
import { test } from "node:test";
import { renderVerifiedReport, discoveryFeatureSlug } from "../scripts/verify-discovery-output.mjs";
import assert from "node:assert/strict";
import { parseCommand, isFounder, latestVerdict, verdictEvidence, hasIndependentApproval, failRounds, reviewerFailureRounds, parseReviewProgress, reviewRepairProgress, checksState, latestRequiredWorkflow, parseAcceptance, nextBacklogItem, slugOfBranch, demoPack, contractState, gateDecision, acceptanceFailureEvidence, gateRepairProgress, qaChainStep, gateStatusSince, buildIssueBody, fixIssueBody, discoveryIssueBody, MARK } from "../scripts/loop.mjs";

test("parseCommand reads the first non-empty line only", () => {
  assert.deepEqual(parseCommand("/approve"), { cmd: "approve", text: "" });
  assert.deepEqual(parseCommand("\n  /Changes: make the button bigger\nand blue"), { cmd: "changes", text: "make the button bigger\nand blue" });
  assert.equal(parseCommand("looks good /approve"), null);
  assert.equal(parseCommand("/approved"), null);
  assert.equal(parseCommand("/next").cmd, "next");
});
test("parseCommand drops quoted email replies", () => {
  assert.equal(parseCommand("/changes bigger text\n\nOn Mon, Ankit wrote:\n> old").text, "bigger text");
});
test("isFounder needs the founder list AND repo association", () => {
  assert.equal(isFounder("appsworld2027", "OWNER", ["appsworld2027"]), true);
  assert.equal(isFounder("AppsWorld2027", "OWNER", ["appsworld2027"]), true);
  assert.equal(isFounder("stranger", "NONE", ["appsworld2027"]), false);
  assert.equal(isFounder("appsworld2027", "NONE", ["appsworld2027"]), false);
  assert.equal(isFounder("github-actions[bot]", "NONE", ["appsworld2027"]), false);
});
const c = (at, body) => ({ created_at: at, body });
test("latestVerdict uses Rex's newest verdict after the head commit", () => {
  const cs = [c("2026-01-01T10:00Z", "[Rex — Code Reviewer] **Verdict: APPROVE**"), c("2026-01-02T10:00Z", "[Rex — Code Reviewer]\n\n**Verdict: CHANGES REQUESTED**"),
    c("2026-01-03T10:00Z", "[Quinn — QA] Verdict: PASS")];
  assert.equal(latestVerdict(cs, "Rex", "2026-01-01T00:00Z"), "changes");
  assert.equal(latestVerdict(cs, "Rex", "2026-01-02T12:00Z"), null);
  assert.equal(latestVerdict([...cs, c("2026-01-04T10:00Z", "[Rex — Code Reviewer] **Verdict: APPROVE — ready**")], "Rex", "2026-01-02T12:00Z"), "approve");
});
test("failRounds counts Quinn/Rex failures only", () => {
  assert.equal(failRounds([c("a", "[Quinn — QA] **Verdict: FAIL → ai:fix**"), c("b", "[Rex — R] Verdict: CHANGES NEEDED"), c("c", "[Dev] Verdict: FAIL"), c("d", "[Rex] Verdict: APPROVE")]), 2);
});
test("checksState: pending, fail, missing required, success", () => {
  const ok = { status: "completed", conclusion: "success" };
  assert.equal(checksState([{ name: "foundation", status: "in_progress" }]), "pending");
  assert.equal(checksState([{ name: "foundation", ...ok }, { name: "lab", status: "completed", conclusion: "failure" }]), "fail");
  assert.equal(checksState([{ name: "foundation", status: "completed", conclusion: "action_required" }]), "fail");
  assert.equal(checksState([{ name: "validate", ...ok }]), "missing");
  assert.equal(checksState([{ name: "foundation", ...ok }, { name: "x", status: "completed", conclusion: "skipped" }]), "success");
});
const ACC = `# Feature Contract: Coach "Needs you" list\n\n## Why this feature\nCoaches see who needs feedback.\nSecond line.\n\n## Acceptance criteria\n| ID | Given | When | Then | Proto |\n|---|---|---|---|---|\n| AC-01 | a coach | opens Today | a heading "Needs you" | x |\n| AC-02 | 1 child | opens Today | "1 child needs feedback" | y |\n`;
test("parseAcceptance extracts title, why and ACs", () => {
  const a = parseAcceptance(ACC);
  assert.equal(a.title, 'Coach "Needs you" list');
  assert.equal(a.why, "Coaches see who needs feedback. Second line.");
  assert.deepEqual(a.acs.map((x) => x.id), ["AC-01", "AC-02"]);
  assert.equal(a.acs[1].then, '"1 child needs feedback"');
});
test("nextBacklogItem takes the first unchecked, unused item", () => {
  const md = "# Backlog\n- [x] coach-needs-you — Needs you\n- [ ] fees-overdue — Fees overdue in Needs you — M2-41\n- [ ] parent-signals — Parent quick signals — M2-06\n";
  assert.deepEqual(nextBacklogItem(md), { slug: "fees-overdue", title: "Fees overdue in Needs you", ref: "M2-41" });
  assert.equal(nextBacklogItem(md, ["fees-overdue"]).slug, "parent-signals");
  assert.equal(nextBacklogItem(md, ["fees-overdue", "parent-signals"]), null);
});
test("slugOfBranch only accepts contract branches", () => {
  assert.equal(slugOfBranch("ai/contract-fees-overdue"), "fees-overdue");
  assert.equal(slugOfBranch("ai/build-x"), null);
});
test("demoPack is founder-readable and carries the marker, commands and AC table", () => {
  const d = demoPack({ pr: 36, ...parseAcceptance(ACC), preview: "https://p.vercel.app", founders: ["appsworld2027"] });
  assert.ok(d.startsWith(`<!-- ${MARK.demo} -->`));
  assert.match(d, /@appsworld2027/); assert.match(d, /https:\/\/p\.vercel\.app/);
  assert.match(d, /`\/approve`/); assert.match(d, /`\/changes/); assert.match(d, /\| AC-02 \|/);
  assert.match(d, /tell your AI assistant/); assert.doesNotMatch(d, /reply on this PR|notification email/);
  assert.ok(d.indexOf("https://p.vercel.app") < d.indexOf("| AC |"), "the Vercel link comes first");
});
const BOT={login:"github-actions[bot]",type:"Bot"};
const verifiedPair = (id, slug, head, at="2026-11-28T12:00:00Z", description="Contract summary") => {
  const candidate={id:id-1,body:description+"\n<!-- ai-org:contract-candidate "+slug+" -->",user:BOT,created_at:at};
  const ready={id,body:renderVerifiedReport({ok:true,slug,head,commentId:String(candidate.id)},[candidate]),user:BOT,created_at:at};
  return [candidate,ready];
};
test("contractState: ready only when verified workflow evidence is newer than the founder's last /changes", () => {
  const F = ["appsworld2027"], who = { login: "appsworld2027" };
  const head="a".repeat(40), changedHead="b".repeat(40);
  const first=verifiedPair(2,"fees",head,"2026-11-22T19:00:00Z");
  const next=verifiedPair(5,"fees",changedHead,"2026-11-23T03:49:00Z");
  const changes = (at, u = who, a = "OWNER") => ({ id:3,created_at: at, body: "/changes fix it", user: u, author_association: a });
  assert.deepEqual(contractState([], F, "fees"), { slug: null, ready: false,head:null });
  assert.deepEqual(contractState(first, F, "fees"), { slug: "fees", ready: true,head });
  assert.equal(contractState([...first, changes("2026-11-23T03:47:00Z")], F, "fees").ready, false);
  assert.equal(contractState([...first, changes("2026-11-23T03:47:00Z"), ...next], F,"fees").ready, true);
  assert.equal(contractState([...first, changes("2026-11-23T03:47:00Z", { login: "stranger" }, "NONE")], F,"fees").ready, true, "non-founders cannot reopen a contract");
  assert.equal(contractState([...first, changes("2026-11-23T03:47:00Z"), ...verifiedPair(5,"fees",head,"2026-11-23T03:49:00Z")], F,"fees").ready,false,"replayed head cannot reset a revision");
});
test("issue bodies route to the right agent and keep the hard rules", () => {
  const b = buildIssueBody({ pr: 41, branch: "ai/contract-x", slug: "x" });
  assert.match(b, /^<!-- ai-org:build-for 41 -->\nOwner: Dev/); assert.match(b, /NEVER add, edit, delete/); assert.match(b, /base `ai\/contract-x`/);
  const f = fixIssueBody({ pr: 41, branch: "ai/contract-x", slug: "x", text: "bigger", author: "appsworld2027", n: 1 });
  assert.match(f, /Owner: Dev/); assert.match(f, /bigger/); assert.match(f, /NEVER touch `e2e\/acceptance\/`/);
  const d = discoveryIssueBody({ slug: "x", title: "Thing", ref: "M2-1" });
  assert.match(d, /^Owner: Maya/); assert.match(d, /ai-org:contract-candidate x/); assert.match(d, /ai:founder-decision/);
  assert.match(d, /NEVER commit to `main`/);
});
test("gateDecision: build only on a green acceptance gate; retry twice, then block", () => {
  assert.equal(gateDecision([]), "wait");
  assert.equal(gateDecision([{ context: "acceptance-gate", state: "pending" }]), "wait");
  assert.equal(gateDecision([{ context: "ci", state: "failure" }, { context: "acceptance-gate", state: "success" }]), "build");
  assert.equal(gateDecision([{ context: "acceptance-gate", state: "failure" }], 0), "retry");
  assert.equal(gateDecision([{ context: "acceptance-gate", state: "failure" }], 2), "block");
});
test("v3 QA chain: challenger, one fix round, CPTO sign-off, then build", () => {
  const raci = { responsible: "quinn-qa@author", reviewer: "quinn-qa@challenger", accountable: "arjun-cpto" };
  assert.equal(qaChainStep({ raci: null }), "build");
  assert.equal(qaChainStep({ raci }), "challenge");
  assert.equal(qaChainStep({ raci, verdicts: { challenger: "changes" } }), "fix");
  assert.equal(qaChainStep({ raci, verdicts: { challenger: "changes" }, fixRounds: 1 }), "signoff");
  assert.equal(qaChainStep({ raci, verdicts: { challenger: "approve" } }), "signoff");
  assert.equal(qaChainStep({ raci, verdicts: { challenger: "approve", signoff: "approve" } }), "build");
  assert.equal(qaChainStep({ raci, verdicts: { challenger: "approve", signoff: "changes" }, fixRounds: 0 }), "fix");
  assert.equal(qaChainStep({ raci, verdicts: { challenger: "changes", signoff: "changes" }, fixRounds: 1 }), "fix");
  assert.equal(qaChainStep({ raci, verdicts: { challenger: "approve", signoff: "changes" }, fixRounds: 2 }), "block");
});
test("gate status follows only same-feature handover changes", () => {
  const pass = [{ context: "acceptance-gate", state: "success" }];
  const prefix = "docs/contracts/course/handoffs/";
  const lookup = sha => sha === "graded" ? pass : [];
  const commits = ["latest", "handover", "graded"];
  assert.deepEqual(gateStatusSince(commits, lookup, () => [prefix + "review.md"], prefix), pass);
  for (const changed of ["src/page.ts", "package.json", "docs/contracts/course/ACCEPTANCE.md",
    "e2e/acceptance/course.spec.ts", "docs/contracts/other/handoffs/review.md"]) {
    assert.deepEqual(gateStatusSince(commits, lookup, before =>
      before === "handover" ? [prefix + "review.md"] : [changed], prefix), [], changed);
  }
  assert.deepEqual(gateStatusSince(commits, () => pass, () => { throw Error("unneeded"); }, prefix), pass);
});
test("latestVerdict tells the challenger apart from the author", () => {
  const cs = [{ created_at: "2026-11-25T01:00:00Z", body: "[Quinn — QA Specialist, challenger]\nVerdict: CHANGES" },
    { created_at: "2026-11-25T02:00:00Z", body: "[Quinn — QA Specialist]\nVerdict: PASS" }];
  assert.equal(latestVerdict(cs, "Quinn — QA Specialist, challenger", ""), "changes");
});

test("protected release review requires an authorized independent GitHub review of the current head", () => {
  const options = { head: "current", authorLogin: "Builder", reviewerIds: [12, 14] };
  const approval = { id: 1, user: { id: 12, login: "Reviewer", type: "User" }, state: "APPROVED", commit_id: "current" };
  assert.equal(hasIndependentApproval([approval], options), true);
  assert.equal(hasIndependentApproval([{ ...approval, commit_id: "old" }], options), false);
  assert.equal(hasIndependentApproval([{ ...approval, user: { ...approval.user, login: "builder" } }], options), false);
  assert.equal(hasIndependentApproval([{ ...approval, user: { ...approval.user, type: "Bot" } }], options), false);
  assert.equal(hasIndependentApproval([approval], { ...options, reviewerIds: [] }), false);
  assert.equal(hasIndependentApproval([approval, { ...approval, id: 2, state: "DISMISSED" }], options), false);
  assert.equal(hasIndependentApproval([approval, { ...approval, id: 2, user: { id: 14, login: "Other", type: "User" }, state: "CHANGES_REQUESTED" }], options), false);
});

test("an unrelated GitHub App cannot supply a required Actions result", () => {
  const run = { name: "foundation", status: "completed", conclusion: "success" };
  assert.equal(checksState([{ ...run, app: "external-app" }], ["foundation"], "github-actions"), "missing");
  assert.equal(checksState([{ ...run, app: "github-actions" }], ["foundation"], "github-actions"), "success");
});

test("required CI selects only the latest run of the configured workflow for the exact branch and commit", () => {
  const expected = { id: 10, head_sha: "head", head_branch: "feature", path: ".github/workflows/checks.yml" };
  const latest = { ...expected, id: 11, status: "in_progress" };
  const otherRuns = [
    { ...expected, id: 20, path: ".github/workflows/unrelated.yml" },
    { ...expected, id: 21, head_sha: "previous" },
    { ...expected, id: 22, head_branch: "another-feature" },
    { ...expected, id: 23, path: ".github/workflows/other/checks.yml" },
  ];
  assert.equal(latestRequiredWorkflow(otherRuns, "checks.yml", "feature", "head"), undefined);
  assert.equal(latestRequiredWorkflow([latest, ...otherRuns, expected], "checks.yml", "feature", "head"), latest);
});

test("configured AI verdict evidence requires the assigned account and reviewed commit", () => {
  const sha = "a".repeat(40);
  const policy = { rex: 12, challenger: 13, signoff: 14 };
  const review = { user: { id: 12, login: "authorized-reviewer", type: "User" }, body: `[Rex] Verdict: APPROVE\n<!-- ai-org:reviewed-commit ${sha} -->` };
  assert.deepEqual(verdictEvidence([review], policy, "rex", sha), [review]);
  assert.deepEqual(verdictEvidence([{ ...review, user: { id: 13, login: "unassigned-user", type: "User" } }], policy, "rex", sha), [], "a comment claiming to be Rex cannot impersonate the assigned account");
  assert.deepEqual(verdictEvidence([{ ...review, user: { id: 12, login: "authorized-reviewer[bot]", type: "Bot" } }], policy, "rex", sha), [], "a GitHub App bot cannot impersonate an assigned human account");
  assert.deepEqual(verdictEvidence([review], policy, "rex", "b".repeat(40)), []);
  assert.deepEqual(verdictEvidence([{ ...review, body: `[Rex] Verdict: APPROVE\n<!-- ai-org:reviewed-commit ${"b".repeat(40)} -->` }], policy, "rex", sha), [], "stale evidence for another commit cannot pass");
  assert.deepEqual(verdictEvidence([review], { ...policy, challenger: 12 }, "rex", sha), []);
  assert.deepEqual(verdictEvidence([review], policy, "rex", sha, [12]), []);
  assert.deepEqual(verdictEvidence([review], {}, "rex", sha), []);
});

test("unauthorized human account cannot satisfy the independent PR approval allowlist", () => {
  const options = { head: "current", authorLogin: "Builder", reviewerIds: [12, 14] };
  const unauthorized = { id: 1, user: { id: 99, login: "unlisted-reviewer", type: "User" }, state: "APPROVED", commit_id: "current" };
  assert.equal(hasIndependentApproval([unauthorized], options), false);
});

import { selectDeliveryItems, scopesConflict, verifyScopedChanges } from "../scripts/delivery-lanes.mjs";

test("delivery lanes allow disjoint declared scopes and cap at two", () => {
  const scoped = path => ({ files:[path], migrations:[], apis:[], rules:[], dependsOn:[] });
  const items = ["alpha","beta","gamma"].map(slug => ({slug}));
  const scopes = {alpha:scoped("src/alpha"), beta:scoped("src/beta"), gamma:scoped("src/gamma")};
  assert.deepEqual(selectDeliveryItems({items,scopes,maxLanes:2}).map(x=>x.slug),["alpha","beta"]);
  assert.deepEqual(selectDeliveryItems({items,scopes,maxLanes:2,active:[{title:"Discovery: Alpha [alpha]"}]}).map(x=>x.slug),["beta"]);
  assert.deepEqual(selectDeliveryItems({items,scopes,maxLanes:2,active:[{title:"Discovery: Alpha [alpha]"},{baseRefName:"ai/contract-alpha"}]}).map(x=>x.slug),["beta"]);
});
test("delivery lanes serialize missing, conflicting, or unknown scope and unmet dependencies", () => {
  const scoped = path => ({ files:[path], migrations:[], apis:[], rules:[], dependsOn:[] });
  const items = [{slug:"alpha"},{slug:"beta"}];
  const active = [{headRefName:"ai/contract-alpha"}];
  const scopes = {alpha:scoped("src/shared"), beta:scoped("src/shared/child")};
  assert.deepEqual(selectDeliveryItems({items,scopes,active,maxLanes:2}),[]);
  assert.deepEqual(selectDeliveryItems({items,active,maxLanes:2}),[]);
  assert.deepEqual(selectDeliveryItems({items,maxLanes:2}),[items[0]]);
  assert.deepEqual(selectDeliveryItems({items,scopes,active:[{title:"unidentified task"}],maxLanes:2}),[]);
  scopes.beta = {...scoped("src/beta"),dependsOn:["alpha"]};
  assert.deepEqual(selectDeliveryItems({items:[items[1]],scopes,maxLanes:2}),[]);
  assert.deepEqual(selectDeliveryItems({items:[items[1]],scopes,maxLanes:2,completed:["alpha"]}),[items[1]]);
  assert.deepEqual(selectDeliveryItems({items:[items[1]],scopes:{beta:scoped("../src")},maxLanes:2}),[]);
});
test("delivery lanes detect shared API, migration, and product-rule scopes", () => {
  const a = {files:["src/a"], migrations:[], apis:[], rules:[], dependsOn:[]};
  for (const key of ["migrations","apis","rules"]) {
    const b = {...a,files:["src/b"],[key]:["shared"]};
    assert.equal(scopesConflict({...a,[key]:["shared"]},b),true);
  }
});


test("scope gate checks actual inventory, exact head/base and both rename sides", () => {
  const scope = {files:["src/alpha"],migrations:[],apis:[],rules:[],dependsOn:[]};
  const meta = {head:{sha:"head-a"},base:{ref:"ai/contract-alpha",sha:"base-a"},changed_files:1};
  const check = (files, before=meta, after=meta) => verifyScopedChanges(scope, files, before, after, "head-a", "ai/contract-alpha");
  assert.deepEqual(check([{filename:"src/alpha/file.js",status:"modified"}]),{ok:true});
  assert.deepEqual(check([{filename:"src/alpha-other/file.js",status:"added"}]).outside,["src/alpha-other/file.js"]);
  assert.deepEqual(check([{filename:"src/alpha/moved.js",previous_filename:"src/beta/old.js",status:"renamed"}]).outside,["src/beta/old.js"]);
  assert.equal(check([{filename:"src/alpha/moved.js",status:"renamed"}]).ok,false);
  assert.equal(check([]).ok,false);
  const duplicate = [{filename:"src/alpha/file.js",status:"added"},{filename:"src/alpha/file.js",status:"modified"}];
  assert.equal(check(duplicate,{...meta,changed_files:2},{...meta,changed_files:2}).ok,false);
  assert.equal(verifyScopedChanges(scope, [], meta, meta, undefined, "ai/contract-alpha").ok,false);
  assert.equal(check([{filename:"src/alpha/file.js",status:"modified"}],meta,{...meta,head:{sha:"new-head"}}).ok,false);
  assert.equal(check([{filename:"src/alpha/file.js",status:"modified"}],meta,{...meta,base:{...meta.base,sha:"new-base"}}).ok,false);
  assert.equal(check([{filename:"src/alpha/../beta/file.js",status:"modified"}]).ok,false);
});

test("founder synchronization reconciles the current decision cycle", async () => {
  const { founderDecisionState } = await import("../scripts/loop.mjs");
  const found = ["Alice", "Bob"];
  const entry = (id, login, body, association = "MEMBER") => ({
    id, body, user: { login }, author_association: association,
    created_at: `2026-11-28T12:00:${String(id).padStart(2, "0")}Z`
  });
  const ready = verifiedPair(3,"demo","a".repeat(40),"2026-11-28T12:00:03Z");
  const a = entry(4, "Alice", "/approve");
  const b = entry(5, "Bob", "/changes: revise plan");
  const state = (list) => founderDecisionState(list, found, "contract","demo");
  assert.equal(state([...ready, a]).conflict, false);
  assert.equal(state([...ready, a, b]).conflict, true);
  assert.deepEqual(state([b, ...ready, a]).directions.map(d => d.id), [4, 5]);
  assert.equal(state([...ready, a, entry(5, "Bob", "/approve")]).conflict, false);
  assert.equal(state([...ready, a, entry(5, "Bob", "/stop")]).conflict, true);
  assert.equal(state([...ready, a, entry(5, "Bob", "/changes", "NONE")]).conflict, false);
  assert.equal(state([entry(1, "Bob", "/changes"), ...ready, a]).conflict, false);
  assert.equal(state([...ready, a, b, entry(6, "alice", "/changes: revise plan")]).conflict, false);
  assert.deepEqual(state([...ready, a, b, entry(6, "alice", "/changes: revise plan")]).directions.map(d => d.id), [5, 6]);
  assert.equal(state([...ready, entry(4, "Alice", "/changes: one"), entry(5, "Bob", "/changes: two")]).conflict, true);
  assert.equal(state([...ready, a, b, ...verifiedPair(7,"demo","b".repeat(40),"2026-11-28T12:00:07Z"), entry(8, "Alice", "/approve")]).conflict, false);
  assert.equal(founderDecisionState([entry(1, "Bob", "/changes"), {...entry(2, "github-actions[bot]", "<!-- ai-org:demo-pack -->"),user:BOT}, a], found, "demo").conflict, false);
});

test("founder conflict blocks the actual controller command before transitions", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const { execFileSync } = await import("node:child_process");
  const root = mkdtempSync(join(tmpdir(), "founder-sync-"));
  const controller = fileURLToPath(new URL("../scripts/loop.mjs", import.meta.url));
  const entry = (id, login, body) => ({
    id, body, user: { login }, author_association: "MEMBER",
    issue_url: "https://api.github.com/repos/test/fixture/issues/101",
    created_at: `2026-11-28T12:00:${String(id).padStart(2,"0")}Z`
  });
  try {
    mkdirSync(join(root, ".ai-org"));
    writeFileSync(join(root, ".ai-org/manifest.json"), JSON.stringify({ governance: { founders: ["alice", "bob"] } }));
    writeFileSync(join(root, "gh"), `#!/usr/bin/env node
const f = JSON.parse(process.env.FOUNDER_FIXTURE);
const a = process.argv.slice(2);
if (a[0] === "api" && a[1] === "--paginate") console.log(f.history.map(x => JSON.stringify(x)).join("\\n"));
else if (a[0] === "api" && a[1].includes("issues/comments/")) console.log(JSON.stringify(f.current));
else if (a[0] === "api" && a[1].endsWith("issues/101")) console.log(JSON.stringify(f.isPR ? {labels:[{name:"ai:founder-test"}],pull_request:{}} : {labels:[{name:f.label||"ai:founder-decision"}],title:"Discovery: demo [demo]",body:"Feature slug: demo"}));
else if (a[0] === "api" && a[1].endsWith("git/ref/heads/ai/contract-demo")) console.log(JSON.stringify({ref:"refs/heads/ai/contract-demo",object:{type:"commit",sha:f.head||"a".repeat(40)}}));
else if (a[0] === "api" && a[1].includes("issues/101/comments?")) console.log(JSON.stringify(f.history));
else { console.error("unexpected GitHub operation", a); process.exit(3); }
`, { mode: 0o755 });
    const ready = verifiedPair(3,"demo","a".repeat(40),"2026-11-28T12:00:03Z");
    const a = entry(4, "alice", "/approve");
    const b = entry(5, "bob", "/changes: revise plan");
    const execute = (current, history, isPR = false, extra = {}) => execFileSync(process.execPath, [controller, "command", "--repo", "test/fixture", "--dry-run"], {
      cwd: root, encoding: "utf8", env: { PATH: `${root}:${process.env.PATH}`, COMMENT_ID: String(current.id), FOUNDER_FIXTURE: JSON.stringify({ current, history, isPR, ...extra }) }
    });
    const conflict = execute(a, [...ready, a, b]);
    assert.match(conflict, /Founder directions differ/);
    assert.doesNotMatch(conflict, /labels|dispatch|wake|merge/);
    const seen = execute(b, [...ready, a, b, entry(6,"bot","<!-- ai-org:founder-conflict 4,5 -->")]);
    assert.match(seen, /founder conflict already recorded/);
    const aligned = entry(6, "bob", "/approve");
    assert.match(execute(b, [...ready, a, b, aligned]), /obsolete founder direction/);
    const approved = execute(aligned, [...ready, a, b, aligned]);
    assert.match(approved, /labels \+\[ai:tests\]/);
    assert.doesNotMatch(approved, /Founder directions differ/);
    assert.match(execute(aligned,[...ready,a,b,aligned],false,{head:"b".repeat(40)}),/approval held; current verified contract evidence unavailable/);
    assert.doesNotMatch(execute(aligned,[...ready,a,b,aligned],false,{label:"ai:discovery"}),/labels \+\[ai:tests\]/,"accepted revisions cannot reuse stale readiness");
    const spoof={...entry(3,"random-user",ready[1].body),user:{login:"random-user",type:"User"}};
    assert.doesNotMatch(execute(a,[ready[0],spoof,a]),/labels \+\[ai:tests\]/);
    assert.match(execute(a,[...ready,a,b,{...entry(6,"random-user","<!-- ai-org:contract-ready demo -->"),user:{login:"random-user",type:"User"}}]),/Founder directions differ/);
    const demo = {...entry(3, "github-actions[bot]", "<!-- ai-org:demo-pack -->"),user:BOT};
    const releaseConflict = execute(a, [demo, a, b], true);
    assert.match(releaseConflict, /Founder directions differ/);
    assert.doesNotMatch(releaseConflict, /labels|dispatch|wake|merge/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("quoted candidate markers and arbitrary user ready markers never unlock contracts", () => {
  const candidate = {id:10,body:"Do not emit ai-org:contract-ready wrong-feature.\n<!-- ai-org:contract-candidate test-feature -->",user:{login:"github-actions[bot]",type:"Bot"},created_at:"2026-11-29T10:00:00Z"};
  const spoof = {id:11,body:"<!-- ai-org:contract-ready test-feature -->",user:{login:"random-user",type:"User"},created_at:"2026-11-29T10:01:00Z"};
  assert.equal(contractState([candidate], [], "test-feature").ready,false);
  assert.equal(contractState([candidate,spoof], [], "test-feature").ready,false);
});
test("discovery assignment explicitly binds the feature slug and delegates publication",()=>{
  const b=discoveryIssueBody({slug:"test-feature",title:"Test feature"});
  assert.match(b,/^Feature slug: test-feature$/m);
  assert.match(b,/<!-- ai-org:contract-candidate test-feature -->/);
  assert.doesNotMatch(b,/<!-- ai-org:contract-ready /);
  assert.match(b,/workflow verifies/);
});
test("untrusted markers cannot clear a founder conflict",async()=>{
  const {founderDecisionState}=await import("../scripts/loop.mjs");
  const f=["alice","bob"];
  const c=(id,login,body)=>({id,user:{login,type:"User"},author_association:"MEMBER",body,created_at:"2026-11-29T10:00:00Z"});
  assert.equal(founderDecisionState([c(1,"alice","/approve"),c(2,"bob","/changes revise"),c(3,"random","<!-- ai-org:contract-ready test-feature -->")],f,"contract","test-feature").conflict,true);
  assert.equal(founderDecisionState([c(1,"alice","/approve"),c(2,"bob","/changes revise"),c(3,"random","<!-- ai-org:demo-pack -->")],f,"demo").conflict,true);
});

test("legacy workflow-produced ready reports still work only with matching assignment and candidate evidence",()=>{
  const head="a".repeat(40);
  const [candidate,ready]=verifiedPair(2,"test-feature",head);
  assert.equal(contractState([candidate,ready],[],"test-feature").ready,true);
  assert.equal(contractState([ready],[],"test-feature").ready,false);
  assert.equal(contractState([candidate,ready],[],"wrong-feature").ready,false);
  assert.equal(contractState([candidate,{...ready,body:ready.body+"\nmore content"}],[],"test-feature").ready,false);
  assert.equal(contractState([{...candidate,body:"altered\n<!-- ai-org:contract-candidate test-feature -->"},ready],[],"test-feature").ready,false);
  assert.equal(discoveryFeatureSlug({body:"Feature slug: demo"}),"demo");
  assert.equal(discoveryFeatureSlug({body:"Feature slug: demo\nFeature slug: wrong"}),"");
  assert.equal(discoveryFeatureSlug({body:"Stage: discovery — backlog item `demo` (M2)",title:"Discovery: Demo [demo]"}),"demo");
  assert.equal(discoveryFeatureSlug({body:"Stage: discovery — backlog item `demo`",title:"Discovery: Demo [wrong]"}),"");
});

 test("acceptance repairs extend only on exact trusted strict failure reduction",()=>{
 const a="a".repeat(40), b="b".repeat(40), bot={login:"github-actions[bot]",type:"Bot"};
 const report=(sha,verdicts,user=bot)=>({user,body:[`<!-- ai-org:gate ${sha} -->`,`### Acceptance-test gate: FAIL — ${verdicts.filter(v=>v==="✅").length}/3 tests red (or guarded) for the right reason, 3 ACs in the contract`,...verdicts.map((v,i)=>`| AC-0${i+1} | failed | ${v} | evidence |`)].join("\n")});
 const attempt={user:bot,body:`<!-- ai-org:gate-fail ${a} -->`};
 const old=report(a,["❌","❌","❌"]), improved=report(b,["✅","❌","❌"]);
 const history=[old,attempt,improved];
 assert.equal(gateRepairProgress(history,b,()=>true),true);
 assert.equal(gateDecision([{context:"acceptance-gate",state:"failure"}],20,2,true),"retry");
 assert.equal(gateDecision([{context:"acceptance-gate",state:"failure"}],20,2,false),"block");
 assert.equal(gateRepairProgress(history,b,()=>false),false);
 assert.equal(gateRepairProgress([old,attempt,report(b,["❌","❌","❌"])],b,()=>true),false);
 assert.equal(gateRepairProgress([old,attempt,report(b,["✅","❌","❌"],{login:"fake",type:"User"})],b,()=>true),false);
 assert.equal(acceptanceFailureEvidence([improved,improved],b),null);
 assert.equal(acceptanceFailureEvidence([{...improved,body:improved.body.replace("| AC-03 | failed | ❌ | evidence |","")}],b),null);
 assert.equal(gateDecision([{context:"acceptance-gate",state:"pending"}],20,2,true),"wait");
 });


test("review repair continuation requires exact reviewer identity, immutable contract/tests and strict finding reduction",()=>{
 const a="a".repeat(40),b="b".repeat(40),contract="c".repeat(64),tree="d".repeat(40);
 const reviewer={id:12,login:"rex-reviewer",type:"User"};
 const make=(head,ids,overrides={})=>({
  user:reviewer,id:head===a?1:2,created_at:head===a?"2026-12-01T10:00:00Z":"2026-12-02T10:00:00Z",
  body:[
   "[Rex — Code Reviewer] Verdict: CHANGES",
   "## Open finding register",
   ...ids.map(id=>"- "+id+": material issue with exact source evidence"),
   "<!-- ai-org:reviewed-commit "+head+" -->",
   "<!-- ai-org:review-progress:v1 "+JSON.stringify({schema:"ai-org-review-progress/v1",head,contractSha256:contract,acceptanceTreeSha:tree,openFindingIds:ids,...overrides})+" -->"
  ].join("\n")
 });
 const before=make(a,["R-001","R-002","R-003"]),after=make(b,["R-001","R-003"]);
 const opts={policy:{rex:12},role:"rex",head:b,contractSha256:contract,acceptanceTreeSha:tree,changedBetween:(x,y)=>x===a&&y===b};
 assert.deepEqual(parseReviewProgress(after),{head:b,contractSha256:contract,acceptanceTreeSha:tree,openFindingIds:["R-001","R-003"]});
 const progress=reviewRepairProgress([before,after],opts);
 assert.equal(progress.ok,true);assert.deepEqual(progress.resolved,["R-002"]);assert.match(progress.receiptDigest,/^[a-f0-9]{64}$/);
 assert.equal(reviewerFailureRounds([before,after],{rex:12}),2);
 const approvedSameHead={...after,created_at:"2026-12-02T11:00:00Z",body:"[Rex — Code Reviewer] Verdict: APPROVE\n<!-- ai-org:reviewed-commit "+b+" -->"};
 assert.equal(reviewerFailureRounds([before,after,approvedSameHead],{rex:12}),1);
 assert.equal(parseReviewProgress({...after,body:after.body.replace("- R-003:", "- R-009:")}),null);
 assert.equal(reviewRepairProgress([before,after],{...opts,acceptanceTreeSha:"e".repeat(40)}).ok,false);
 assert.equal(reviewRepairProgress([before,after],{...opts,changedBetween:()=>false}).ok,false);
 assert.equal(reviewRepairProgress([before,make(b,["R-001","R-002","R-003"])],opts).ok,false);
 assert.equal(reviewRepairProgress([before,make(b,["R-001","R-004"])],opts).ok,false);
 assert.equal(reviewRepairProgress([before,make(b,["R-001","R-003"],{contractSha256:"e".repeat(64)})],opts).ok,false);
 assert.equal(reviewRepairProgress([before,make(b,["R-001","R-003"],{head:a})],opts).ok,false);
 assert.equal(reviewRepairProgress([before,make(b,["R-001","R-003"],{openFindingIds:["R-001","R-001"]})],opts).ok,false);
 assert.equal(reviewRepairProgress([before,{...after,user:{id:99,login:"spoof",type:"User"}}],opts).ok,false);
 assert.equal(reviewRepairProgress([before,{...after,body:after.body.replace("<!-- ai-org:reviewed-commit "+b+" -->","")}],opts).ok,false);
 assert.equal(reviewRepairProgress([before,after,after],opts).ok,false);
});

test("review worker requires exact verdict, current receipt digest and safe linked claim recovery",async()=>{
 const {workerReviewRepairAdmission,reviewReceiptPair}=await import("../scripts/loop.mjs");
 const a="a".repeat(40),b="b".repeat(40),base="c".repeat(40),reviewer={id:12,type:"User",login:"rex"};
 const make=(head,ids,id)=>({id,user:reviewer,created_at:"2026-12-0"+id+"T00:00:00Z",body:["[Rex] Verdict: CHANGES","## Open finding register",...ids.map(x=>"- "+x+": evidence"),`<!-- ai-org:reviewed-commit ${head} -->`,`<!-- ai-org:review-progress:v1 ${JSON.stringify({schema:"ai-org-review-progress/v1",head,contractSha256:"d".repeat(64),acceptanceTreeSha:"e".repeat(40),openFindingIds:ids})} -->`].join("\n")});
 const first=make(a,["R-001","R-002"],1),second=make(b,["R-001"],2),opts={head:b,base,authorId:99,maxFixRounds:2,policy:{rex:12}};
 const bot={login:"github-actions[bot]",type:"Bot"};
 const digest=reviewReceiptPair([first,second],opts.policy,b).digest;
 const admission={user:bot,body:`<!-- ai-org:review-progress-admitted ${b} ${base} ${digest} -->`};
 assert.equal(workerReviewRepairAdmission([first],opts),false);
 assert.equal(workerReviewRepairAdmission([first,second],opts),false);
 assert.equal(workerReviewRepairAdmission([first,second,admission],opts),true);
 assert.equal(workerReviewRepairAdmission([first,second,admission],{...opts,base:a}),false);
 assert.equal(workerReviewRepairAdmission([first,second,admission,admission],opts),false);
 const later={...second,id:3,created_at:"2026-12-03T00:00:00Z",body:`[Rex] Verdict: CHANGES\n<!-- ai-org:reviewed-commit ${b} -->`};
 assert.equal(workerReviewRepairAdmission([first,second,admission,later],opts),false);
 const claim={user:bot,body:`<!-- ai-org:review-progress-claimed ${b} ${base} 123 1 -->`};
 assert.equal(workerReviewRepairAdmission([first,second,admission,claim],opts),false);
 const safe={...opts,getRun:()=>({id:123,run_attempt:1,status:"completed",conclusion:"cancelled"})};
 assert.equal(workerReviewRepairAdmission([first,second,admission,claim],safe),true);
 assert.equal(workerReviewRepairAdmission([first,second,admission,claim,{user:bot,body:"<!-- ai-org:runtime:v1 state=executing stage=ai:fix run=123 attempt=1 mode=standard -->"}],safe),false);
 assert.equal(workerReviewRepairAdmission([{user:bot,body:`<!-- ai-org:controller-fix ${b} ${base} -->`}],opts),true);
});

test("review repair claim precedes worker attempt and is restricted to a routed run",async()=>{
 const {readFileSync}=await import("node:fs");
 const workflow=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
 assert.ok(workflow.indexOf("Claim admitted review repair exactly once")<workflow.indexOf("Record task attempt"));
 assert.ok(workflow.includes("steps.router.outputs.action == 'run' && steps.review_repair_admission.outputs.claim_head != ''"));
});

test("worker gates review repair before routing and before any model execution", async()=>{
 const {readFileSync}=await import("node:fs");
 const workflow=readFileSync(new URL("../.github/workflows/agent-worker.yml",import.meta.url),"utf8");
 assert.ok(workflow.indexOf("Verify review-repair admission before routing")<workflow.indexOf("Verify worker execution boundary before routing"));
 assert.ok(workflow.indexOf("Verify worker execution boundary before routing")<workflow.indexOf("      - name: Route"));
 assert.ok(workflow.includes("steps.review_repair_admission.outputs.admitted"));
});

test("reviewer-only QA chain cannot advance after outstanding changes", () => {
  const raci = { responsible: "quinn-qa@author", reviewer: "quinn-qa@challenger" };
  assert.equal(qaChainStep({raci, verdicts:{challenger:"changes"}, fixRounds:1}), "block");
  assert.equal(qaChainStep({raci, verdicts:{challenger:"approve"}, fixRounds:1}), "build");
});
test("acceptance gate evidence remains recoverable after more than 30 handover-only revisions", () => {
  const pass = [{context:"acceptance-gate",state:"success"}], prefix = "docs/product/course/handoffs/";
  const commits = Array.from({length:42},(_,i)=>"head-"+i).concat("graded");
  assert.deepEqual(gateStatusSince(commits, sha=>sha==="graded"?pass:[],()=>[prefix+"99-review.md"],prefix),pass);
  assert.deepEqual(gateStatusSince(commits, sha=>sha==="graded"?pass:[], before=>before==="head-35"?["src/changed.js"]:[prefix+"99-review.md"],prefix),[]);
});
