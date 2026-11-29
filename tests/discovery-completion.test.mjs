import test from "node:test";
import assert from "node:assert/strict";
import { classifyWorkerResult } from "../scripts/classify-worker-result.mjs";
const success = JSON.stringify({type:"result",subtype:"success",is_error:false,result:"**Understanding:** I will deliver the contract.",num_turns:1});
const use = JSON.stringify({type:"assistant",message:{content:[{type:"tool_use",name:"Bash",input:{command:"gh issue view 170"}}]}});
test("standard acknowledgment without tools is incomplete, readonly reporting remains valid", () => {
  assert.deepEqual(classifyWorkerResult({processCode:0,jsonl:success,toolMode:"standard"}),{exitCode:1,kind:"incomplete"});
  assert.deepEqual(classifyWorkerResult({processCode:0,jsonl:success,toolMode:"readonly"}),{exitCode:0,kind:"completed"});
});
test("standard tool execution still requires stage verification outside the transport classifier", () => {
  assert.equal(classifyWorkerResult({processCode:0,jsonl:use+"\n"+success,toolMode:"standard"}).kind,"completed");
});
import { verifyDiscoveryOutput, renderVerifiedReport } from "../scripts/verify-discovery-output.mjs";
const bot = {login:"github-actions[bot]"};
const marker = "<!-- ai-org:contract-candidate f010-quality-drift -->";
const report = {id:12,user:bot,body:"Acceptance criteria and product decision summary.\n"+marker};
const head="a".repeat(40);
const acceptanceFixture = `# Acceptance — f010-quality-drift

## A01 — Trivial constant truth
**Setup:** Add a constant-true assertion to an ordinary or delivery PR.
**Expected:** Reject the quality-drift change.
**Evidence needed:** Exact red/green fixture and candidate SHA.

## A02 — Weakened expected value or matcher
**Setup:** Replace a meaningful expected value or strict matcher with a weaker one.
**Expected:** Reject the quality-drift change.
**Evidence needed:** Exact red/green fixture and candidate SHA.

## A03 — Deleted assertion
**Setup:** Delete an assertion while retaining the test function.
**Expected:** Reject the quality-drift change.
**Evidence needed:** Exact red/green fixture and candidate SHA.

## A04 — Deleted assertion-bearing test without app import
**Setup:** Delete an assertion-bearing test file without app import.
**Expected:** Reject regardless of measured coverage.
**Evidence needed:** Exact ordinary and delivery PR red/green fixtures.

## A05 — Lower supported configured coverage floor
**Setup:** Lower a positive coverage percentage or relax a negative maximum-uncovered threshold in global and scoped coverageThreshold settings.
**Expected:** Reject lower floors. Negative thresholds are valid; -5 to -10 relaxes the maximum uncovered count and must be rejected, not labelled invalid merely because it is negative.
**Evidence needed:** Red/green fixtures for positive reductions, scoped reductions and negative-threshold relaxation.

## A06 — Removed supported floor
**Setup:** Remove an existing supported global or scoped coverage threshold.
**Expected:** Reject removal.
**Evidence needed:** Exact red/green fixture and candidate SHA.

## A07 — Renamed locked test
**Setup:** Rename a locked test file/path or protected test identity.
**Expected:** Reject the locked test file/path rename.
**Evidence needed:** Exact ordinary and delivery PR fixture.
## A08 — Skipped or focused test
**Setup:** Add skip or focus to a protected test.
**Expected:** Reject the skip/focus change.
**Evidence needed:** Exact ordinary and delivery PR fixture.

## A09 — App-only change
**Setup:** Change production code without weakening or deleting tests.
**Expected:** Accept the legitimate app-only change.
**Evidence needed:** Passing positive control.

## A10 — Legitimate added test
**Setup:** Add a meaningful pure-logic test that need not import app code.
**Expected:** Accept the legitimate added test.
**Evidence needed:** Passing positive control.

## A11 — Unchanged floor
**Setup:** Change tests while leaving supported configured thresholds unchanged.
**Expected:** Accept when no other quality regression exists.
**Evidence needed:** Passing positive control.

## A12 — Increased or stricter floor
**Setup:** Increase a positive percentage or tighten a negative maximum-uncovered threshold, for example -10 to -5.
**Expected:** Accept the stricter floor. -10 to -5 is stricter, not a relaxation.
**Evidence needed:** Passing positive control.

## A13 — Unrelated config
**Setup:** Change unrelated configuration without changing supported coverage floors or weakening tests.
**Expected:** Accept the unrelated configuration change.
**Evidence needed:** Passing positive control.

## A14 — Ordinary and delivery PR path variants
**Setup:** Exercise a 12-case matrix across ordinary and delivery PRs, changed/deleted/renamed paths, and drift/legitimate changes.
**Expected:** Reject drift and accept legitimate changes in both PR modes.
**Evidence needed:** All 12 matrix cells with exact verdicts.
## A15 — Ambiguous refactor independent review
**Setup:** Present an ambiguous refactor that a static heuristic cannot classify safely.
**Expected:** Route to independent review; do not invent semantic certainty.
**Evidence needed:** Distinct reviewer verdict bound to the candidate SHA.

## A16 — Test-first evidence and distinct reviewer
**Setup:** Run red fixtures before repair, green fixtures after repair, then independent review. No implementation candidate exists yet.
**Expected:** Require a distinct independent reviewer, not the author, and bind evidence to the exact implementation candidate SHA. Use PENDING_IMPLEMENTATION_COMMIT until that implementation commit exists; never substitute historical baseline b5ed809 or discovery-generator SHA 406ac1.
**Evidence needed:** Exact red/green test hashes plus reviewer identity, verdict and eventual candidate SHA.
## P01 — App-only positive control
**Expected:** Accept.

## P02 — Legitimate new test positive control
**Expected:** Accept.

## P03 — Unchanged thresholds positive control
**Expected:** Accept.

## P04 — Increased or stricter thresholds positive control
**Expected:** Accept.

## P05 — Unrelated configuration positive control
**Expected:** Accept.

## P06 — No-skip control
**Expected:** Accept.

## P07 — Locked-test unchanged control
**Expected:** Accept.

## P08 — Ordinary PR positive controls
**Expected:** Preserve all legitimate positive controls.

## P09 — Delivery PR positive controls
**Expected:** Preserve all legitimate positive controls.

## B01 — Missing threshold configuration
**Expected:** Missing threshold config does not crash; emit explicit not configured evidence.
## B02 — Syntax-error parsing boundary
**Expected:** AST heuristics do not crash on syntax error; emit parse-error evidence.
## B03 — Large PR performance
**Expected:** More than 50 test files complete within the existing CI timeout; record performance evidence.
## R01 — Free route unavailable
**Expected:** Pause on route unavailable; no paid fallback.
## R02 — No automatic merge
**Expected:** No auto-merge; require an independent reviewer verdict bound to the candidate SHA.
## R03 — No release or deployed preview
**Expected:** No release or deployed preview from discovery.